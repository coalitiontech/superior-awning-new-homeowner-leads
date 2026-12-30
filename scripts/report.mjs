// The tuning printout (LEAD-MODEL.md section 15), from the last pull. No fetching.
//
//   node scripts/report.mjs            writes .cache/pull-report.txt (git-ignored) and prints one count line
//
// It holds property addresses and business names for the person who tunes the scoring, so it
// goes to the ignored .cache folder and is never printed to a log. No household name is in the
// data it reads. The picks are fixed by a hash, so two runs on one pull show the same rows.
import { readFile, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { hash } from './lib.mjs';
import { companyBy } from './privacy.mjs';
process.chdir(fileURLToPath(new URL('../', import.meta.url)));
const read = async (p) => JSON.parse(await readFile(p, 'utf8'));
const d = await read('data/leads.json'), raw = await read('.cache/leads.raw.json'), st = await read('.cache/stats.json');
const out = [], p = (...a) => out.push(a.join(' ')), h = (n, t) => p(`\n${'='.repeat(90)}\n${n}. ${t}\n`);
const pick = (a, n, salt, key = (x) => x.id || JSON.stringify(x)) => [...a].sort((x, y) => hash(salt + key(x)) - hash(salt + key(y))).slice(0, n);
const count = (a, f) => { const o = {}; for (const x of a) for (const k of [f(x)].flat()) o[k] = (o[k] || 0) + 1; return Object.entries(o).sort((x, y) => y[1] - x[1]); };
const table = (rows) => rows.forEach(([k, n]) => p(`  ${String(n).padStart(6)}  ${k}`));
const spread = (ls) => ['A', 'B', 'C', 'D'].map((g) => { const n = ls.filter((l) => l.grade === g).length; return `${g} ${String(n).padStart(4)} (${String(Math.round((100 * n) / (ls.length || 1))).padStart(2)}%)`; }).join('  ');
const show = (l) => {
  p(`[${l.grade} ${l.score}] ${l.type} | ${l.title}, ${l.city} ${l.zip} | ${l.source} ${l.date} (${l.f.dateKind})${l.f.saleDate ? ` | sale ${l.f.saleDate}` : ''}${l.f.valuation ? ` | $${l.f.valuation}` : ''} | ${l.f.propType || l.f.segment || ''} ${l.f.useCode || ''}${l.f.pool ? ' pool' : ''}`);
  p(`     ${l.why.map((w) => `${w.id} ${w.pts > 0 ? '+' : ''}${w.pts}`).join(', ')}`);
  for (const x of l.f.permits || []) p(`     - ${x.date} ${x.source} ${x.stage} [${(x.tags || []).join(',')}] t${x.tier || 0}${x.beforeSale ? ' BEFORE SALE' : ''}: ${x.desc || ''}`);
};
const L = d.leads, A = L.filter((l) => l.grade === 'A');

p(`Pull report, scan date ${d.meta.asOf}. ${L.length} leads, ${raw.leads.length} records read. No private person's name is in this file's sources.`);
h(1, 'Grade spread'); p(`  all            ${String(L.length).padStart(5)}  ${spread(L)}`);
for (const [g] of count(L, (l) => l.f.group)) { const ls = L.filter((l) => l.f.group === g); p(`  ${g.padEnd(14)} ${String(ls.length).padStart(5)}  ${spread(ls)}`); }
p(''); for (const s of d.sources) { const ls = L.filter((l) => l.source === s.key); p(`  ${s.key.padEnd(16)} ${String(ls.length).padStart(5)}  ${spread(ls)}  (on ${s.onLeads} leads in all)`); }
h(2, 'Records to read'); p('Top 10 A\n'); L.slice(0, 10).forEach(show);
p('\nRandom 10 A\n'); pick(A, 10, 'a').forEach(show); p('\nRandom 10 D\n'); pick(L.filter((l) => l.grade === 'D'), 10, 'd').forEach(show);
p('\nRandom 20 left out\n'); for (const x of pick(st.samples, 20, 'x', (y) => y.source + y.date + y.text + y.why + y.city)) p(`  ${x.why} | ${x.source} ${x.date} | ${x.city || ''} | ${x.text || '(no description)'}`);
h(3, 'Left out, by reason and source'); for (const x of d.meta.dropped) p(`  ${String(x.n).padStart(5)}  ${x.why.padEnd(20)} ${Object.entries(x.by).map(([k, n]) => `${k} ${n}`).join(', ')}`);
h(4, 'Sales'); const sales = raw.leads.filter((l) => l.source === 'la_sales'), hl = L.filter((l) => l.kind === 'home');
p('By use code'); table(count(sales, (l) => `${l.f.parcel.useCode} ${l.f.parcel.useType}`).slice(0, 45)); p('Kept homes by property type'); table(count(hl, (l) => l.f.propType)); p(`Kept sale-only leads with a pool: ${L.filter((l) => l.f.group === 'sold' && l.f.pool).length} of ${L.filter((l) => l.f.group === 'sold').length}`);
const age = (x) => Math.round((Date.parse(d.meta.asOf) - Date.parse(x)) / 864e5); p('Sale age in 5-day steps'); table(count(sales, (l) => { const a = Math.floor(age(l.date) / 5) * 5; return `${String(a).padStart(2, '0')} to ${a + 4} days`; }).sort((a, b) => a[0].localeCompare(b[0])));
h(5, 'Permits'); for (const [s, o] of Object.entries(st.stats.permits)) { p(`${s} (for whom | stage | result)`); table(Object.entries(o).sort((a, b) => b[1] - a[1]).slice(0, 26)); }
const permits = L.flatMap((l) => (l.f.permits || []).map((x) => ({ ...x, id: x.source + x.id, kind: l.kind, shade: l.f.shadeJob })));
p('\nTags on kept permits, by source'); table(count(permits, (x) => (x.tags && x.tags.length ? x.tags : ['(none)']).map((t) => `${x.source} ${t}`)).slice(0, 70));
for (const [t, f] of [['outdoor_room', (x) => (x.tags || []).includes('outdoor_room')], ['covered_in_scope', (x) => (x.tags || []).includes('covered_in_scope')], ['shade job', (x) => x.label === 'Patio cover, pergola or carport'], ['openings', (x) => (x.tags || []).includes('openings')]]) { const all = permits.filter(f); p(`\n${t}: ${all.length}; 30 at random`); for (const x of pick(all, 30, t)) p(`  ${x.source} $${x.valuation || 0}: ${x.desc}`); }
const early = st.samples.filter((x) => x.why === 'early_build'); p(`\nearly_build: ${early.length}; 30 at random`); for (const x of pick(early, 30, 'e', (y) => y.source + y.text + y.date)) p(`  ${x.source}: ${x.text}`);
h(6, 'Days from sale to permit'); const step = (n) => (n == null ? 'no sale date or before it' : n <= 182 ? '0 to 182' : n <= 365 ? '183 to 365' : n <= 730 ? '366 to 730' : 'over 730'); table(count(hl.filter((l) => l.f.group !== 'sold'), (l) => `${l.source.padEnd(16)} ${step(l.f.daysSaleToPermit ?? (l.f.saleDate === l.date ? 0 : null))}`).sort((a, b) => a[0].localeCompare(b[0])));
h(7, 'Liquor licenses'); for (const k of ['types', 'actions', 'names']) { p(k); table(Object.entries((st.stats.abc || {})[k] || {}).sort((a, b) => b[1] - a[1])); }
h(8, 'Businesses'); p('Kept, by segment'); table(count(L.filter((l) => l.kind === 'business'), (l) => `${l.source} ${l.f.segment}`)); for (const [s, o] of Object.entries(st.stats.naics)) { p(`${s}, all rows by code or license words`); table(Object.entries(o).sort((a, b) => b[1] - a[1]).slice(0, 40)); }
p('\n20 kept rows from la_newbiz'); for (const l of pick(L.filter((x) => x.source === 'la_newbiz'), 20, 'n')) p(`  [${l.grade} ${l.score}] ${l.f.segment} | ${l.title} | ${l.address}, ${l.city} ${l.zip} | ${l.f.naicsLabel}`);
h(9, 'Company test: shown by legal form, trade word or digit; hidden'); for (const [s, o] of Object.entries(st.stats.names)) p(`  ${s}: ${Object.entries(o).map(([k, n]) => `${k} ${n}`).join(', ')}`); for (const s of ['la_newbiz', 'long_beach_biz', 'abc']) p(`  ${s}, shown names that pass the company test again: ${raw.leads.filter((l) => l.source === s && l.title && companyBy(l.title, { shop: true }).name).length} of ${raw.leads.filter((l) => l.source === s && l.title).length} (the rest are trade names)`);
h(10, 'Companies to call'); const C = d.contractors; p(`  ${C.length} companies, ${C.filter((c) => c.phone).length} with a phone, ${C.filter((c) => c.license).length} with a license number, ${C.filter((c) => c.ids.length > 1).length} on more than one lead`); table(count(C, (c) => c.role));
h(11, 'Top 10: what work happens there, and does the record show it'); L.slice(0, 10).forEach((l, i) => p(`  ${i + 1}. ${l.type}. ${((l.f.permits || []).find((x) => !x.beforeSale) || {}).desc || 'No permit: the sale date and the pool code on the roll are the record.'}`));
h(12, 'Source status'); for (const r of (d.meta.health || {}).sources || raw.report || []) p(`  ${r.key.padEnd(16)} ${r.status.padEnd(9)} ${String(r.records).padStart(5)} records, ${String(r.leads).padStart(5)} leads, ${r.calls} calls. ${r.detail}`);
await writeFile('.cache/pull-report.txt', `${out.join('\n')}\n`);
console.log(`.cache/pull-report.txt: ${out.length} lines, ${L.length} leads`);
