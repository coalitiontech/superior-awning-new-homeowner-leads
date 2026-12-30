// Build data/leads.json: homes that changed hands, homes with outdoor projects, and new
// restaurants and shops in Los Angeles and Orange counties, scored and matched to services.
//
//   node scripts/collect.mjs                        fetch every source as of today in Los Angeles, then score
//   node scripts/collect.mjs --rescore              re-score the last pull, no fetching
//   --as-of <yyyy-mm-dd>                            as of another day (tests and checks only)
//   --fixed <yyyy-mm-dd>                            a fixed data set that ends on this day: the page shows its dates
//                                                   and says nothing about scans or refreshes. A re-score keeps it.
//   --without placentia[,pasadena]                  leave sources out: not fetched, not read, not in the output.
//                                                   Without la_sales, no parcel is looked up either.
//   --out <file>                                    write somewhere other than data/leads.json
//
// Where the parts are: source-info.mjs (what the page says about each source), adapters.mjs
// (how each is read), privacy.mjs (names, notes and phones), permits.mjs (what a permit is),
// model.mjs (records to leads, and what is left out), rules.mjs (points, grades, services).
//
// Each run saves the mapped records to .cache/leads.raw.json with the parcel facts they need,
// so word lists, KEEP reasons and points can be changed and tried with --rescore.
//
// Unattended runs: each source gets a status every scan. A source over a long rate limit is
// skipped until it clears; one that is down, limited, refuses, or suddenly answers with far
// fewer records falls back to its last good pull (.cache/last-good/). One that stops part way
// is filled from it. Status goes to meta.health (the Sources tab) and .cache/health.json.
// Exit codes: 0 fine or handled, 4 published but a person should look, 2 nothing to publish.
// Logs print counts and statuses only, never a name or an address.
import { readFile, writeFile, mkdir, appendFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { arg, NOW, dur, trouble } from './lib.mjs';
import { ADAPTERS, lookupParcels } from './adapters.mjs';
import { CLIENT, CHECKED as NOT_USED, NOTES } from './source-info.mjs';
import { readPermit } from './permits.mjs';
import { assemble, tidy, windowFrom, inWindow, DROP_TEXT, CEILING } from './model.mjs';
import { RULES, GRADES, GRADE_ACTION, GROUP_WHY } from './rules.mjs';

// API keys live in .env next to package.json (git-ignored). None is needed; SOCRATA_APP_TOKEN is used when set.
try { process.loadEnvFile(fileURLToPath(new URL('../.env', import.meta.url))); } catch { /* no .env */ }
process.chdir(fileURLToPath(new URL('../', import.meta.url))); // so the script runs from any folder

const RESCORE = process.argv.includes('--rescore'), RAW = arg('--from', '.cache/leads.raw.json');
const WITHOUT = arg('--without', '').split(',').map((s) => s.trim()).filter(Boolean);
const raw = RESCORE ? JSON.parse(await readFile(RAW, 'utf8')) : null;
// The scan date is today where the client is. With UTC, an evening scan is dated tomorrow.
const TIMEZONE = 'America/Los_Angeles';
const FIXED = raw ? raw.fixed || '' : arg('--fixed', '');
const AS_OF = raw ? raw.asOf : FIXED || arg('--as-of', new Date().toLocaleDateString('en-CA', { timeZone: TIMEZONE }));
const DAYS = 30; // the permit window; each source carries its own
const STUCK = 4; // scans in a row before a source or a lookup that keeps failing asks for a person
const SOME = +(process.env.LEADGEN_SOME || 5); // this many records in the last pull make an empty answer suspect (tests lower it)
const PARCEL_DAYS = 7; // the parcel layer is loaded weekly

// ============================================================ SOURCES
const SOURCES = [
  // A fixed period cannot hold a permit dated only by a month that began before it, so only the last month counts.
  ...ADAPTERS.map((s) => (FIXED && s.months ? { ...s, months: 1 } : s)),
];
// Sources looked at and not used, with the reason. Shown on the Sources tab.
const CHECKED = NOT_USED;

const readJSON = (p, d) => readFile(p, 'utf8').then(JSON.parse, () => d);
const at = (t) => (t ? new Date(t).toISOString() : null);
const utc = (t) => at(t).slice(0, 16).replace('T', ' ') + ' UTC';
const unknown = WITHOUT.filter((k) => !SOURCES.some((s) => s.key === k));
if (unknown.length) { console.error(`--without: no source called ${unknown.join(', ')}. Sources: ${SOURCES.map((s) => s.key).join(', ')}`); process.exit(1); }
const LIVE = SOURCES.filter((s) => !WITHOUT.includes(s.key));

// ============================================================ 1. fetch and map every source, or load the last pull
// Trouble with one source never stops the others.
const H = await readJSON('.cache/health.json', { sources: {}, runs: [] });
let records = [], report = [], parcels = {}; const outside = {}, repeats = {}; // both counted per source and shown with what was left out
if (raw) {
  records = raw.leads.filter((r) => LIVE.some((s) => s.key === r.source)); report = (raw.report || []).filter((r) => LIVE.some((s) => s.key === r.key));
  parcels = WITHOUT.includes('la_sales') ? {} : raw.parcels || {}; Object.assign(outside, raw.outside); Object.assign(repeats, raw.repeats);
} else {
  await mkdir('.cache/last-good', { recursive: true });
  const runs = [];
  for (const s of LIVE) {
    const prev = (H.sources[s.key] ||= { failStreak: 0 });
    const st = { calls: 0, waited: 0, notes: [], deferred: new Map() }; // a source's fetch sets calls, waited, partial, notes, retryAt
    const run = { s, prev, st, t0: Date.now(), w: { AS_OF, FIXED, FROM: windowFrom(s, AS_OF), DAYS: s.days || DAYS, status: st } };
    await pull(run); run.ms = Date.now() - run.t0; runs.push(run);
  }
  await parcelStep(runs);
  for (const r of runs) settle(r);
  const used = new Set(records.map((r) => r.f && r.f.ain).filter(Boolean));
  parcels = Object.fromEntries(Object.entries(parcels).filter(([a]) => used.has(a)));
  await writeFile('.cache/leads.raw.json', JSON.stringify({ asOf: AS_OF, ...(FIXED ? { fixed: FIXED } : {}), report, outside, repeats, parcels, leads: records }));
}

// One source: fetch, map, and fall back on its last good pull when anything goes wrong.
async function pull(run) {
  const { s, prev, st, w } = run, file = `.cache/last-good/${s.key}.json`; let rows = null, err = null, fresh = null;
  if (prev.retryAt && prev.retryAt > NOW()) err = trouble('paused', `Rate limit from an earlier scan clears at ${utc(prev.retryAt)}`, { retryAt: prev.retryAt });
  else try { rows = await s.fetch(w); } catch (e) { err = e.kind ? e : trouble('down', 'The answer was not in the expected form'); if (!e.kind) console.log(`${s.key}: ${e.name} at ${(String(e.stack).match(/([\w.-]+\.mjs:\d+)/) || [])[1]}`); }
  if (rows) {
    fresh = []; const seen = new Set(); let odd = 0;
    for (const r of rows) {
      let l; try { l = s.map(r); } catch { odd++; continue; } // one malformed row never costs the rest
      if (!l || !l.date) continue;
      if (seen.has(l.id)) { repeats[s.key] = (repeats[s.key] || 0) + 1; continue; } // a repeated row is a duplicate, and is counted as one
      seen.add(l.id); fresh.push(Object.assign(l, { kind: l.kind || s.kind, source: s.key, contacts: l.contacts || [], f: l.f || {}, links: l.links || [] }));
    }
    if (odd) st.notes.push(`${odd} ${odd === 1 ? 'row' : 'rows'} could not be read.`);
    if (rows.length && odd > rows.length / 2) { err = trouble('down', 'Most rows could not be read; the fields may have changed'); fresh = null; }
    // An API that answers with nothing at all is trouble, not "no news", for a core source.
    else if (!fresh.length && s.core && !s.manual) { err = trouble('down', `${s.name} answered with no records at all`); fresh = null; }
  }
  const lg = s.manual ? null : await readJSON(file, null), here = (a) => (a || []).filter((l) => inWindow(l, s, AS_OF)), before = here(lg && lg.leads);
  // A source that had plenty and now has almost none, or had some and now has none at all, is
  // mid-load or broken: keep what was there. It ages out of the window by itself.
  const count = fresh ? here(fresh).length : 0;
  if (fresh && !st.partial && !s.manual && ((before.length >= 40 && count < before.length * 0.2) || (before.length >= SOME && !count))) { err = trouble('down', 'It answered with far fewer records than the last good pull, which still covers these dates'); fresh = null; }
  if (fresh && st.partial && before.length) { const have = new Set(fresh.map((l) => l.id)), fill = before.filter((l) => !have.has(l.id)); fresh.push(...fill); run.restored = fill.length; }
  run.dataFrom = at(NOW()); run.err = err;
  if (fresh && !s.manual) await writeFile(file, JSON.stringify({ at: run.dataFrom, ...(st.partial ? { partial: true } : {}), leads: fresh }));
  if (!fresh && !s.manual) { run.fallback = true; run.dataFrom = lg ? lg.at : null; fresh = before; run.restored = before.length; }
  run.use = here(fresh); outside[s.key] = (fresh || []).length - run.use.length; records.push(...run.use);
  const last = run.use.reduce((a, l) => (l.date > a ? l.date : a), '');
  if (!err && s.fresh && !s.manual) {
    const old = last ? Math.round((Date.parse(AS_OF) - Date.parse(last)) / 864e5) : null;
    if (old === null) st.delayed = 'It answered, with no records in the window.';
    else if (old > s.fresh) st.delayed = `The newest record is ${old} days old, so the publisher may be behind.`;
  }
}

// Facts about the parcels named on permits: what stands there and when it last sold. A permit
// whose parcel cannot be looked up goes on with its own type fields, and the next scan asks again.
async function parcelStep(runs) {
  const run = runs.find((r) => r.s.key === 'la_sales'); if (!run) return;
  const { st } = run, cache = await readJSON('.cache/parcels.json', {}), sold = new Set(run.use.map((r) => r.f.ain)), now = NOW();
  const want = [...new Set(records.filter((r) => r.kind === 'permit' && r.f.ain && !sold.has(r.f.ain) && readPermit(r.source, r.f).sub === 'home').map((r) => r.f.ain))];
  const ask = want.filter((a) => !cache[a] || now - cache[a].t > PARCEL_DAYS * 864e5); let got = {}, err = null;
  const hold = (H.lookups ||= {}).parcels;
  if (ask.length) {
    if (hold > now) err = trouble('cap', `the rate limit clears at ${utc(hold)}`, { retryAt: hold });
    else if (run.err) err = trouble(run.err.kind, 'the Assessor layer did not answer for the sales either', { retryAt: run.err.retryAt });
    else try { got = await lookupParcels(st, ask); } catch (e) { if (!e.kind) throw e; err = e; got = e.got || {}; }
  }
  H.lookups.parcels = (err && err.retryAt) || null;
  for (const [a, p] of Object.entries(got)) cache[a] = { t: now, p };
  const open = err ? ask.filter((a) => !(a in got)) : [], bare = open.filter((a) => !cache[a]).length;
  if (open.length) {
    st.partial = true; st.deferred.set('parcels', 'parcel lookups');
    st.notes.push(`${open.length} of ${want.length} parcels named on permits were not looked up this scan: ${err.message}.${open.length > bare ? ` ${open.length - bare} use the answer from an earlier scan.` : ''}${bare ? ` ${bare} go on with what the permit itself says until the next scan.` : ''}`);
  }
  parcels = Object.fromEntries(want.filter((a) => cache[a] && cache[a].p).map((a) => [a, cache[a].p]));
  await writeFile('.cache/parcels.json', JSON.stringify(Object.fromEntries(Object.entries(cache).filter(([a, v]) => now - v.t < 21 * 864e5 || want.includes(a)))));
  console.log(`parcels: ${want.length} named on permits, ${ask.length} asked for, ${Object.keys(got).length} answered, ${Object.keys(parcels).length} known, ${open.length} left for the next scan`);
}

// The status shown on the Sources tab and kept in health.json.
function settle({ s, prev, st, err, use, dataFrom, fallback, restored, ms }) {
  const stale = fallback ? (dataFrom ? ` Showing records from the pull of ${utc(dataFrom)}.` : ' No earlier pull to fall back on.') : '';
  const more = err && st.notes.length ? ` ${st.notes.join(' ')}` : ''; let status, label, detail;
  if (s.manual) { status = 'manual'; label = 'Manual file'; detail = use.length ? '' : 'No file loaded yet.'; }
  else if (err && err.kind === 'paused') { status = 'paused'; label = 'Waiting for rate limit'; detail = `Skipped this scan so the limit can reset; the next scan after ${utc(err.retryAt)} tries again.${stale}${more}`; }
  else if (err && err.kind === 'cap') { status = 'capped'; label = 'Rate limit reached'; detail = `${err.message}. Calls pause until ${utc(err.retryAt)}.${stale}${more}`; }
  else if (err && err.kind === 'auth') { status = 'auth'; label = err.keyless ? 'Request refused' : 'Key refused'; detail = `${err.message}. ${err.keyless ? 'Check whether the publisher changed its rules for automated reading.' : 'Replace the key in .env and in the repository secrets.'}${stale}${more}`; }
  else if (err) { status = 'down'; label = 'Not responding'; detail = `${err.message}. Tries again next scan.${stale}${more}`; }
  else if (st.partial) { status = 'partial'; label = 'Connected, some lookups deferred'; detail = st.notes.join(' '); }
  else if (st.delayed) { status = 'delayed'; label = 'Connected, may be delayed'; detail = [st.delayed, ...st.notes].join(' '); }
  else { status = 'ok'; label = 'Connected'; detail = [st.waited ? `Waited ${dur(st.waited)} for the server.` : '', ...st.notes].filter(Boolean).join(' '); }
  // A step inside a working source can fail for days unseen. Count each one over the scans.
  const F = (H.deferred ||= {}), stuck = [];
  for (const id of Object.keys(F)) if (id.startsWith(`${s.key}:`) && !st.deferred.has(id.slice(s.key.length + 1))) delete F[id];
  for (const [k, what] of st.deferred) { const f = (F[`${s.key}:${k}`] = { n: ((F[`${s.key}:${k}`] || {}).n || 0) + 1, what }); if (f.n >= STUCK) stuck.push(f); }
  if (stuck.length) { if (status === 'partial') label = 'Connected, lookups keep failing'; detail = [detail, ...stuck.map((f) => `The ${f.what} have been put off in ${f.n} scans in a row.`)].filter(Boolean).join(' '); }
  prev.lastAttempt = at(NOW());
  if (['ok', 'partial', 'delayed'].includes(status)) { prev.lastOk = at(NOW()); prev.failStreak = 0; }
  else if (!['paused', 'manual'].includes(status)) prev.failStreak = (prev.failStreak || 0) + 1;
  prev.retryAt = (err && err.retryAt) || st.retryAt || null;
  const attention = status === 'auth' || prev.failStreak >= STUCK || stuck.length > 0 || (!s.manual && fallback && (!use.length || !dataFrom || (NOW() - Date.parse(dataFrom)) / 864e5 > 3));
  report.push({ key: s.key, name: s.name, core: !!s.core, status, label, detail, calls: st.calls, waited: Math.round(st.waited / 1000), records: use.length, lastOk: prev.lastOk || null, lastAttempt: prev.lastAttempt, retryAt: at(prev.retryAt), dataFrom: s.manual ? null : dataFrom, failStreak: prev.failStreak || 0, attention: !!attention, leads: 0 });
  console.log(`${s.key}: ${status}${detail ? ' (' + detail + ')' : ''}, ${use.length} records in the window${restored === undefined ? '' : `, ${restored} from the saved pull`}, ${st.calls} calls, ${dur(ms)}`);
}

// ============================================================ 2. combine, leave out, score, match
const services = await readJSON('sources/services.json', []); if (!services.length) console.log('no sources/services.json: service matching off');
tidy(records, parcels); // this code's rules, also for a saved pull
const { leads, dropped, samples, held, contractors, stats } = assemble(records, { parcels, asOf: AS_OF, catalog: services, ceiling: +arg('--ceiling', CEILING) });
for (const [why, counts] of [['outside_window', outside], ['duplicate', repeats]]) for (const [k, n] of Object.entries(counts)) if (n && LIVE.some((s) => s.key === k)) { const d = (dropped[why] ||= { n: 0, by: {} }); d.n += n; d.by[k] = (d.by[k] || 0) + n; }
const onLeads = (k) => leads.filter((l) => (l.f.sources || [l.source]).includes(k)).length, main = (k) => leads.filter((l) => l.source === k).length;
for (const r of report) r.leads = onLeads(r.key);
// Scan rows on the page come from scheduled scans only: a scan on a laptop or a re-score writes none.
const RECORD = !RESCORE && (process.env.GITHUB_ACTIONS === 'true' || process.env.LEADGEN_RECORD_RUN === '1');
if (RECORD) H.runs = [{ at: at(NOW()), s: Object.fromEntries(report.map((r) => [r.key, r.status])), leads: leads.length }, ...(H.runs || [])].slice(0, 14);
const ORDER = Object.keys(DROP_TEXT), errors = Object.fromEntries(report.filter((r) => !['ok', 'partial', 'delayed', 'manual'].includes(r.status)).map((r) => [r.key, r.label]));
// The dates a fixed page shows. The county posts sales weeks late, so homes sold have their own: from the
// first day looked at to the newest sale posted.
const soldDates = leads.filter((l) => l.f.group === 'sold').map((l) => l.date).sort();
const PERIOD = FIXED ? { from: windowFrom({ days: DAYS }, AS_OF), to: AS_OF, soldFrom: soldDates.length ? windowFrom(LIVE.find((s) => s.key === 'la_sales') || { days: 60 }, AS_OF) : null, soldTo: soldDates[soldDates.length - 1] || null } : null;
const day = (d) => new Date(`${d}T12:00:00Z`).toLocaleDateString('en-US', { timeZone: 'UTC', month: 'short', day: 'numeric' }), monthOf = (d) => new Date(`${d}T12:00:00Z`).toLocaleDateString('en-US', { timeZone: 'UTC', month: 'long' });
const windowText = (s) => (FIXED ? (s.months ? `Month of issue only: ${monthOf(AS_OF)}` : s.key === 'la_sales' && soldDates.length ? `${day(PERIOD.soldFrom)} to ${day(PERIOD.soldTo)}` : `${day(windowFrom(s, AS_OF))} to ${day(AS_OF)}`)
  : s.months ? `Month of issue only: ${s.months === 2 ? 'this month and last' : `the last ${s.months} months`}` : `Last ${s.days || DAYS} days`);
const dropText = (why) => { const text = DROP_TEXT[why] || why; return FIXED ? text.replace(/ It returns [^.]*\./, '') : text; }; // nothing returns to a fixed page
const matched = {}; for (const l of leads) for (const s of l.f.services || []) matched[s.id] = (matched[s.id] || 0) + 1;

const out = {
  meta: {
    ...CLIENT, timezone: TIMEZONE, asOf: AS_OF, from: windowFrom({ days: DAYS }, AS_OF), days: DAYS, saleDays: (LIVE.find((s) => s.key === 'la_sales') || {}).days || null, built: new Date().toISOString(), notes: NOTES,
    ...(WITHOUT.length ? { without: WITHOUT } : {}), ...(held ? { heldBack: held } : {}),
    ...(PERIOD ? { fixed: PERIOD } : {}),
    health: report.length && !FIXED ? { at: RESCORE ? (H.runs[0] || {}).at || null : at(NOW()), schedule: CLIENT.schedule || '', sources: report, runs: RESCORE ? [] : H.runs } : null,
    dropped: Object.entries(dropped).sort((a, b) => ORDER.indexOf(a[0]) - ORDER.indexOf(b[0])).map(([why, d]) => ({ why, n: d.n, text: dropText(why), by: d.by })),
  },
  leads, contractors,
  services: services.map((s) => ({ ...s, n: matched[s.id] || 0 })),
  sources: LIVE.map(({ fetch, map, fresh, months, ...s }) => ({ ...s, window: windowText({ ...s, months }), ...(months ? { months } : {}), count: main(s.key), onLeads: onLeads(s.key), error: errors[s.key] || undefined })),
  checked: CHECKED,
  rules: RULES.map(([id, group, label, pts]) => ({ id, group, label, pts, n: leads.filter((l) => l.why.some((w) => w.id === id)).length })),
  groups: GROUP_WHY,
  grades: GRADES.map(([g, min]) => ({ g, min, action: GRADE_ACTION[g] })),
};
await mkdir('data', { recursive: true });
await writeFile(arg('--out', 'data/leads.json'), JSON.stringify(out));
if (!RESCORE) await writeFile('.cache/health.json', JSON.stringify(H));
await mkdir('.cache', { recursive: true });
await writeFile('.cache/stats.json', JSON.stringify({ asOf: AS_OF, stats, dropped, samples: samples.map(({ why, source, rec }) => ({ why, source, title: rec.title || '', address: rec.address || '', date: rec.date, city: rec.city, gate: rec.c && rec.c.gate, sub: rec.c && rec.c.sub, tags: rec.c && rec.c.tags, text: (rec.f && rec.f.text || '').slice(0, 300) })) }));

// ============================================================ 3. report: counts and statuses only
const spread = (ls) => ['A', 'B', 'C', 'D'].map((g) => { const n = ls.filter((l) => l.grade === g).length; return `${g} ${n} (${Math.round((100 * n) / (ls.length || 1))}%)`; }).join('  ');
console.log(`dropped: ${JSON.stringify(Object.fromEntries(Object.entries(dropped).map(([k, v]) => [k, v.n])))}${held ? `, held back ${held}` : ''}`);
for (const g of [...new Set(leads.map((l) => l.f.group))]) { const ls = leads.filter((l) => l.f.group === g); console.log(`  ${g}: ${ls.length}  ${spread(ls)}`); }
console.log(`leads: ${leads.length}  ${spread(leads)}${WITHOUT.length ? `  (without ${WITHOUT.join(', ')})` : ''}, ${contractors.length} companies`);

// Status table for the GitHub Actions run page: logs of a public repo are public.
if (process.env.GITHUB_STEP_SUMMARY && report.length) {
  const md = report.map((r) => `| ${r.name} | ${r.label} | ${r.leads} | ${r.calls} | ${(r.detail || '').replace(/\|/g, '/')} |`).join('\n');
  await appendFile(process.env.GITHUB_STEP_SUMMARY, `### Source status\n\n| Source | Status | Leads | API calls | Detail |\n|---|---|---|---|---|\n${md}\n\n${leads.length} leads in the page.\n`);
}
const cores = report.filter((r) => r.core);
if ((cores.length ? cores : report).every((r) => !r.leads)) { console.log('::error::No leads from the core sources and no earlier pull to fall back on: nothing to publish.'); process.exitCode = 2; }
else if (report.some((r) => r.attention)) { for (const r of report.filter((x) => x.attention)) console.log(`::error::${r.name}: ${r.label}. ${r.detail}`); process.exitCode = 4; }
else for (const r of report.filter((x) => !['ok', 'manual'].includes(x.status))) console.log(`::warning::${r.name}: ${r.label}. ${r.detail}`);
