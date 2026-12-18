// Run before the first push, and after editing notes, tests or settings files:
//
//   node scripts/leak-check.mjs [--allow sources/job-boards.json,...]
//
// Everything tracked in a public repository is public, not only the page. This looks inside every
// file that git would publish (tracked, or new and not ignored), without regard to case, for:
//   - the house number and street of every lead, and of every record the collector left out
//     (.cache/leads.raw.json and the samples in .cache/stats.json, when they are there)
//   - every company and person on a lead (contacts[].org, contacts[].name), every company in the
//     companies list, and every business title with its label taken off
//   - key, token or password values from .env
// Exit 1 when it finds one. --allow skips files that must name an employer, such as a list of
// job boards. It prints what it found, so run it on your own machine, never in a public job log.
import { readFileSync, existsSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

process.chdir(fileURLToPath(new URL('../', import.meta.url)));
const i = process.argv.indexOf('--allow');
const ALLOW = new Set(i > 0 ? (process.argv[i + 1] || '').split(',') : []);
const fail = (m) => { console.error(m); process.exit(2); };
const read = (f) => { try { return JSON.parse(readFileSync(f, 'utf8')); } catch { return null; } };

if (!existsSync('data/leads.json')) fail('data/leads.json is missing: run the collector first, so there are names to look for.');
const data = read('data/leads.json') || fail('data/leads.json cannot be read.');
const { leads = [], meta = {}, contractors = [] } = data;
if (meta.sample) fail('data/leads.json is sample data: check against a real pull.');

// Public places that code and notes may name on purpose: they are nobody's home or business lead.
// The airport and the resort are named in the classifier, because work there is left out.
// 400 World Way is the airport's own address.
const PUBLIC = new Set(['los angeles international airport', 'disneyland resort', 'downtown disney', '400 world way']);

// ------------------------------------------------------------ names
// "The Example Group, LLC (EG)" is looked for as "example group", which is how notes write it.
const short = (s) => String(s || '').replace(/\(.*?\)/g, '').replace(/[,\s]+(Inc|LLC|LLP|LP|Ltd|Corp|Corporation|Incorporated|Company|Co)\b\.?.*$/i, '').replace(/^The /i, '').trim();
// A role is not a name. Contacts named by role ("Office Manager", "The New Homeowner") repeat across leads.
const tally = {}; for (const l of leads) for (const c of l.contacts || []) if (c.name) tally[c.name] = (tally[c.name] || 0) + 1;
const people = Object.keys(tally).filter((n) => tally[n] < 3 && /^\p{Lu}\S* .*\p{Lu}/u.test(n) && !/manager|owner|office|resources|resident|contractor|homeowner|household/i.test(n));
// "Restaurant build-out, 12 Example Blvd": the label goes, and what is left is an address or a name.
const unlabel = (t) => String(t || '').replace(/^[^,]*\b(build-out|application|permit|license|sold|then)\b[^,]*,\s*/i, '');
const titles = leads.filter((l) => l.kind !== 'home' && !/^\d/.test(unlabel(l.title))).map((l) => short(unlabel(l.title)));
const orgs = [...leads.flatMap((l) => (l.contacts || []).map((c) => c.org)), ...contractors.map((c) => c.company)].map(short);
const names = [...new Set([...titles, ...orgs, ...people].map((n) => String(n || '').trim().toLowerCase()))].filter((n) => n.length > 5 && /[ \d&-]|.{9}/.test(n) && !PUBLIC.has(n));

// ------------------------------------------------------------ addresses
// "1600 N Example Rd, Unit 4" -> "1600 n example rd" and "1600 example rd". A line is checked by
// taking every number in it with the words after it, so a street in capitals or with its
// direction at the end ("1600 EXAMPLE RD N") is found too.
const words = (s) => String(s || '').toLowerCase().replace(/[^a-z0-9'# -]/g, ' ').replace(/'/g, '').split(/\s+/).filter(Boolean);
const DIR = new Set(['n', 's', 'e', 'w', 'ne', 'nw', 'se', 'sw']);
const streets = new Set();
const addStreet = (a) => {
  const line = String(a || '').split(',')[0].replace(/\s+(unit|ste|suite|apt|#)\s*\S+$/i, ''), w = words(line);
  if (w.length < 2 || !/^\d{1,6}[a-z]?$/.test(w[0])) return;
  const s = w.join(' '); if (PUBLIC.has(s)) return;
  streets.add(s); const plain = w.filter((x, k) => !(k > 0 && DIR.has(x))); if (plain.length >= 2) streets.add(plain.join(' '));
};
for (const l of leads) { addStreet(l.address); for (const c of l.contacts || []) addStreet(c.address); }
for (const c of contractors) addStreet(c.address);
const raw = read('.cache/leads.raw.json'); if (raw) { for (const r of raw.leads || []) { addStreet(r.address); for (const c of r.contacts || []) addStreet(c.address); } for (const p of Object.values(raw.parcels || {})) addStreet(p && p.address); }
const stats = read('.cache/stats.json'); if (stats) for (const s of stats.samples || []) addStreet(s.address);
function streetIn(line) {
  const w = words(line);
  for (let k = 0; k < w.length; k++) {
    if (!/^\d{1,6}[a-z]?$/.test(w[k])) continue;
    let s = w[k];
    for (let j = k + 1; j < Math.min(w.length, k + 8); j++) { s += ` ${w[j]}`; if (streets.has(s)) return s; }
  }
  return null;
}

const secrets = existsSync('.env') ? readFileSync('.env', 'utf8').split(/\r?\n/).map((l) => /^\s*[A-Z][A-Z0-9_]*\s*=\s*["']?([^"'#\s]{8,})/.exec(l)).filter(Boolean).map((m) => m[1]) : [];

let files;
try { files = execFileSync('git', ['ls-files', '--cached', '--others', '--exclude-standard', '-z'], { encoding: 'utf8' }).split('\0').filter(Boolean); }
catch { fail('This needs git, to know which files are ignored. Run "git init" here first.'); }

let found = 0;
for (const f of files) {
  if (/\.(png|jpe?g|gif|webp|ico|woff2?|enc|pdf)$/i.test(f) || !existsSync(f)) continue;
  const text = readFileSync(f, 'utf8'), low = text.toLowerCase(), lines = text.split('\n');
  for (let n = 0; n < lines.length; n++) if (secrets.some((s) => lines[n].includes(s))) { found++; console.log(`${f}:${n + 1}  a value from .env`); }
  if (ALLOW.has(f)) continue;
  // Names: a quick look at the whole file first, then the line numbers of what is there.
  for (const name of names) if (low.includes(name)) lines.forEach((l, n) => { if (l.toLowerCase().includes(name)) { found++; console.log(`${f}:${n + 1}  ${name}`); } });
  lines.forEach((l, n) => { const s = streetIn(l); if (s) { found++; console.log(`${f}:${n + 1}  address ${s}`); } });
}
console.log(`leak-check: ${files.length} files, ${names.length} names, ${streets.size} addresses, ${found} found${ALLOW.size ? `, ${ALLOW.size} files allowed to name an employer` : ''}`);
process.exit(found ? 1 : 0);
