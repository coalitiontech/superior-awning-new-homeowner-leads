// From records to one lead per address.
//
//   assemble(records, { parcels, asOf, catalog })  ->  { leads, dropped, held, contractors, stats }
//
// Records come from adapters.mjs: sales, permits and business filings. Homes are grouped by
// parcel number (or by address where there is none), businesses by address and name. A permit
// and a sale on one parcel are one lead. KEEP gives the reason a record or lead is left out;
// every reason is counted and shown on the Sources tab.
//
// What a sale date may be used for: a permit issued on or after it was pulled by the new owner
// or their contractor. Nothing here says who bought the home.
import { hash, norm } from './lib.mjs';
import { readPermit, LABEL, BOILER, fireOf } from './permits.mjs';
import { companyBy, fixCase } from './privacy.mjs';
import { addressKey, houseNo, countyOf, cityName, noBuildingKind } from './address.mjs';
import { score, services } from './rules.mjs';

export const CEILING = 5000; // leads on the page. Past it the lowest-scoring sale-only leads are held back.
const LA = 'Los Angeles County', OC = 'Orange County', SALE_DAYS = 60, NEW_OWNER = 365;
const diff = (a, b) => Math.round((Date.parse(b) - Date.parse(a)) / 864e5);
export const addDays = (d, n) => new Date(Date.parse(d) + n * 864e5).toISOString().slice(0, 10);
const firstOf = (d, back) => { const x = new Date(`${d.slice(0, 7)}-01T00:00:00Z`); x.setUTCMonth(x.getUTCMonth() - back); return x.toISOString().slice(0, 10); };
// The first day a source's records count from.
export const windowFrom = (s, asOf) => (s.months ? firstOf(asOf, s.months - 1) : addDays(asOf, -(s.days || 30)));
export const inWindow = (r, s, asOf) => r.date >= windowFrom(s, asOf) && r.date <= asOf;

// ============================================================ KEEP reasons, in the order they are tried
export const DROP_TEXT = {
  outside_window: 'Outside the date window.',
  outside_area: 'Outside Los Angeles and Orange counties, or a contractor based outside the city that listed it.',
  no_address: 'No street address on the record, so there is nowhere to send a letter.',
  person_name: "The only name on the record is a private person's. It is not stored and the record is not used.",
  government: 'A city, county, school district or other public body. They buy through bids, not from a letter.',
  own_job: 'Superior Awning is the contractor on the permit.',
  competitor: 'Another awning, patio cover or shade company is on the record: the job is taken, or the business is a rival.',
  not_home: 'The parcel is a store, office, warehouse, farm or other non-residential use.',
  vacant: "Vacant land: no building on the Assessor's record.",
  no_house: 'A home parcel with no building value on the roll, or a building under 400 sq ft. Usually a lot where the house is gone.',
  shared_building: 'A condo or other unit in a shared building. The owner cannot add an awning or patio cover alone.',
  apartments: 'An apartment building with five or more units.',
  multifamily_work: 'A permit for work on an apartment building.',
  rental_units: 'Two to four homes on one lot, or a house being turned into them, with no outdoor project.',
  fire_rebuild: 'A home or building being rebuilt or repaired after a fire. Left out at every stage, out of respect for the people in it.',
  demolition: 'Demolition only, or a home being torn down.',
  site_work: 'Grading, retaining walls, fences or shoring only.',
  temporary: 'Temporary structures for an event.',
  sign_only: 'A sign permit with nothing else in it.',
  taken_down: 'The house is being taken down to a short piece of wall and rebuilt. Nobody lives there to open a letter. It returns when the work is signed off.',
  cover_built: 'A patio cover, awning or canopy that is already built: signed off, or standing and waiting for its paperwork. The job went to someone else.',
  pool_removed: 'A pool being filled in or removed.',
  early_build: 'A new house or ADU that has only just been permitted. It returns when the work is signed off.',
  builder_stock: 'A new home a builder is still finishing or selling. It returns as a sale.',
  supplemental: 'A paperwork change to an older permit.',
  old_case: 'A case opened or last revised years ago, with only routine activity now.',
  plan_early: 'Plans filed for work with no new pool, deck, patio, cover or outdoor dining in it. It returns when the permit is issued.',
  weak_permit: 'Roof, solar, wiring, plumbing, same-size windows, a garage, an ADU still being built, or indoor work, on a home with no sale in the 12 months before.',
  resort_work: 'Inside the Disneyland Resort. The resort and its large tenants buy through their own purchasing departments.',
  office_work: 'Commercial work with no restaurant, shop front or outdoor space in it.',
  no_street_front: 'A place with no outside front of its own: inside an airport, a mall, a hospital or a basement, or on an upper floor.',
  chain: 'One company filing for four or more of its locations at once. Its head office buys for all of them.',
  off_sale: 'A license to sell sealed bottles, or to make or wholesale drinks: no seating.',
  not_a_place: 'A caterer, event or tasting permit with no fixed premises.',
  home_business: 'A business registered at a home.',
  not_storefront_type: 'A kind of business with no shop front or seating: consultants, contractors, drivers, online sellers, landlords.',
  shared_address: 'Four or more new registrations at one address: a mail drop or a suite of one-person businesses.',
  duplicate: 'The same record listed twice.',
};

const PUBLIC_BODY = /\b(city of|county of|state of|school district|unified|community college|university of|housing authority|department of|public works)\b/i;
const CLIENT_NAME = /superior\s+awning/i;
// Trade words of a rival. No list of real company names is kept in tracked code.
const RIVAL = /\b(awnings?|canop(y|ies)|patios?|shades?|sun ?rooms?|pergolas?|alumawood|louvers?|louvered|enclosures?|screen rooms?)\b/i;
const taken = (org) => (!org ? null : CLIENT_NAME.test(org) ? 'own_job' : RIVAL.test(org) ? 'competitor' : null);

// ============================================================ homes: what the Assessor's record allows
// { type } or { drop }. fresh: a home whose new building has just been signed off, so a roll
// that still shows a bare lot is simply behind.
export function homeType(p, { permit = false, fresh = false } = {}) {
  const u = (p.useCode || '').toUpperCase(), two = u.slice(0, 2), c3 = u[2] || '', c4 = u[3] || '';
  if (p.useType && p.useType !== 'Residential') return permit ? { type: 'unconfirmed' } : { drop: 'not_home' };
  if (!fresh && two !== '07' && (c4 === 'V' || (!p.sqft && !p.imp))) return { drop: 'vacant' };
  if (!fresh && two === '01' && ((p.sqft && !p.imp) || (p.sqft > 0 && p.sqft < 400))) return { drop: 'no_house' };
  if (c3 === 'H' || /[CEFGH]/.test(c4) || p.condo || (two === '01' && p.unit)) return { drop: 'shared_building' };
  if (two === '05') return { drop: 'apartments' };
  if (two === '07') return { type: 'mobile' };
  if (/^0[234]$/.test(two)) return { type: 'plex' };
  if (two === '01' && c3 === '0' && '0134'.includes(c4)) return { type: 'house' };
  if (two === '01' && c3 === '0' && c4 === 'D') return { type: 'townhome' };
  return { type: 'unconfirmed' };
}
const hasPool = (p) => /^01.[13]$/.test(p.useCode || ''); // other letters and digits show nothing
// The exemption describes whoever owned the home on January 1 of the roll year.
const ownerLivesThere = (p) => !!(p.exempt && p.sale && p.roll && p.sale < `${p.roll}-01-01`);
// Where no parcel was found, the source's own type field decides.
function statedType(r) {
  const x = r.f.types || {};
  if (['la_permits', 'la_cofo', 'la_submitted'].includes(r.source)) return /^Dwelling - Single/.test(x.use_desc) ? 'house' : /Duplex/.test(x.use_desc || '') ? 'plex' : 'unknown';
  if (r.source === 'anaheim_permits') return 'house';
  if (r.source === 'santa_monica') return +x.number_of_units === 1 ? 'house' : +x.number_of_units > 1 ? 'plex' : 'unknown';
  if (r.source === 'pasadena') return x.case === 'BLDSFR' ? 'house' : 'unknown';
  return 'unknown';
}

// ============================================================ companies on permits
const ROLES = [ // [words, role, worth calling as a partner]
  [/\b(pools?|spas?)\b/i, 'Pool builder', true], [/\b(landscap\w*|hardscap\w*)\b/i, 'Landscaping contractor', true], [/\b(windows?|doors?|glass)\b/i, 'Window and door installer', true],
  [/\b(constructions?|builders?|building|remodel\w*|designs?|develop\w*|contract\w*|renovations?|restoration|improvements?|homes)\b/i, 'General contractor', true],
  [/\broof\w*\b/i, 'Roofing contractor', false], [/\b(solar|energy)\b/i, 'Solar installer', false], [/\b(plumbing|electric\w*|air|heating|mechanical|hvac|drains?)\b/i, 'Trade contractor', false], [/\bsign(s|age)?\b/i, 'Sign company', false],
];
export function roleOf(org) {
  let best = null;
  for (const [re, role, partner] of ROLES) { const m = re.exec(org); if (m && (!best || m.index < best.at)) best = { at: m.index, role, partner }; }
  return best ? { role: best.role, partner: best.partner } : { role: 'Company on the permit', partner: false };
}
// "Example Pools, Inc." and "EXAMPLE POOLS INC" are one company.
export const orgKey = (s) => norm(String(s || '').replace(/&/g, ' and ').replace(/\b(the|inc|incorporated|llc|l\.l\.c|corp|corporation|co|company|lp|llp|ltd|pc|apc|dba|and)\b\.?/gi, ' '));

// ============================================================ small helpers
const cut = (s, n) => { if (s.length <= n) return s; const c = s.slice(0, n - 1), i = c.lastIndexOf(' '); return `${c.slice(0, i > n * 0.6 ? i : n - 1).replace(/[\s,;:.-]+$/, '')}…`; };
// Several cities write in capitals. Those texts are shown in sentence case, with codes,
// abbreviations and the cities' own marks, such as (E) for existing, left as they are.
const KEEP_UP = new Set('sfd sfr adu jadu mep lamc gc gcs nfpa hvac pv ess ev bbq esr icc ladbs dbs boe pbc urm ti ac gfci led icf cmu wui hoa usa la lax us tv sb hcai abc ada cbc crc lafd laufd uv ii iii iv vi vii llc'.split(' '));
export function calm(text) {
  const letters = text.replace(/[^a-z]/gi, ''); if (letters.length < 5 || letters.replace(/[a-z]/g, '').length < letters.length * 0.6) return text;
  let start = true;
  return text.split(/(\s+)/).map((w) => {
    if (!w.trim()) return w;
    const core = w.replace(/^[^a-z0-9]+|[^a-z0-9]+$/gi, ''), low = core.toLowerCase(), code = /\d/.test(core) && !/^\d+(st|nd|rd|th|sf|sq|sqft|x|ft|in|car|story|stories)$/i.test(core) && !/^[\d.,'"-]*[x'"]/i.test(core) && /[a-z]/i.test(core);
    let out = KEEP_UP.has(low.replace(/'?s$/, '')) || KEEP_UP.has(low) || code || /^\([ENPX]\)/i.test(w) ? w : w.toLowerCase();
    if (start && /[a-z]/.test(out)) out = out.replace(/[a-z]/, (c) => c.toUpperCase());
    start = /[.!?:]["')]*$/.test(w) && !/^(sq|ft|no|approx|st|per|ext|int|exist|ex|std|engr|att|det|max|min)\.$/i.test(w); return out;
  }).join('');
}
// What the page shows: the city's standard sentences come out when something is left without them.
export function pageText(text) {
  text = String(text || '').replace(/^\W*e-?plans?\W*/i, '').replace(/re-?roof with class a or b roof covering[^.]{0,60}?per sq\. ?ft\.?/gi, 'Re-roof');
  let s = text; for (const b of BOILER) s = s.replace(b, ' ');
  s = s.replace(/\s+/g, ' ').replace(/^[\s.,;:-]+/, '').trim();
  return cut(calm(s.length < 12 ? text.trim() : s), 240);
}
const id36 = (key) => hash(key).toString(36) + hash([...key].reverse().join('')).toString(36);
const uniq = (a) => [...new Set(a)];
// What the page calls a permit in a sentence: "addition sign-off", "new pool or spa permit".
const permitName = (x) => { const what = String(x.c.label || '').replace(/ (signed off|permit)$/i, '').split(' ').map((w) => (/^[A-Z]{2,}$/.test(w) ? w : w.toLowerCase())).join(' ').replace(/^other$/, 'other work') || 'other work'; return `${what} ${x.f.stage === 'done' ? 'sign-off' : x.f.stage === 'plan' ? 'plans' : 'permit'}`; };
// A mailing address needs a ZIP code; LA sign-offs give the contractor's street and city only.
export const mailable = (a) => /^(\d+[A-Z]?\s+[^,]+|p\.?\s*o\.?\s*box\s+\w+)(,[^,]+)*?,\s*[A-Za-z][A-Za-z .'-]*(,\s*[A-Z]{2})?\s+\d{5}(-\d{4})?$/i.test(String(a || '').trim());
const STAGE = { plan: 0, issued: 1, done: 2 };
const newest = (a, b) => b.date.localeCompare(a.date);
const full = (a, city, zip) => [a, [city, `CA ${zip || ''}`.trim()].filter(Boolean).join(', ')].filter(Boolean).join(', ');
// Nothing small may stand between the removing word and the house: "demo detached garage at SFD" is not a house.
const TEAR_DOWN = /\b(demo\w*|remov\w*|raze\w*)\b(?:(?!garage|pool|shed|carport|patio|partial|portion|interior|\badu\b|deck|fence|porch|non-?struct|roof|wall)[^.;]){0,60}\b(sf[dr]\b|single[- ]family|dwelling|house\b|residence|duplex)/i;

// ============================================================ assemble
// What this code's rules say about a record that may have been saved by an older version, so a
// re-score of a saved pull gives the same page as a new pull: the fire test, one name per city,
// legal forms in their usual case, and no unit that is only the house number again.
export function tidy(records, parcels = {}) {
  for (const p of Object.values(parcels)) if (p && p.city) p.city = cityName(p.city);
  for (const r of records) {
    if (r.kind === 'permit') r.f.fire = fireOf(r.f);
    if (r.city) r.city = cityName(r.city);
    if (r.source === 'pasadena' && r.address) r.address = noBuildingKind(r.address);
    if (r.f.parcel && r.f.parcel.city) r.f.parcel.city = cityName(r.f.parcel.city);
    if (r.f.unit && r.f.unit === houseNo(r.address)) delete r.f.unit;
    if (r.kind === 'business' && r.title) r.title = fixCase(r.title);
    for (const c of r.contacts || []) if (c.org) c.org = fixCase(c.org);
  }
  return records;
}
export function assemble(records, { parcels = {}, asOf, catalog = [], ceiling = CEILING }) {
  const dropped = {}, samples = [], drop = (why, r, rec = r) => { const d = (dropped[why] ||= { n: 0, by: {} }); d.n++; d.by[r.source] = (d.by[r.source] || 0) + 1; samples.push({ why, source: r.source, rec }); };
  const stats = { permits: {}, abc: {}, naics: {}, names: {} }, bump = (o, k) => { o[k] = (o[k] || 0) + 1; };
  const P = { ...parcels }; for (const r of records) if (r.f.parcel) P[r.f.ain] = r.f.parcel;
  const atAddress = new Map(Object.values(P).filter((p) => p && p.ain && p.zip).map((p) => [addressKey(p.address, p.zip), p.ain]));
  const cat = Object.fromEntries(catalog.map((s) => [s.id, s]));

  // 1. Permits: fold the same job seen twice, then read each one.
  const groups = new Map(), shops = [];
  for (const r of sameJob(records.filter((x) => x.kind === 'permit'), drop)) {
    const parcel = P[r.f.ain] || null, c = readPermit(r.source, r.f, parcel), x = { ...r, c, parcel };
    if (r.f.nameBy) bump((stats.names[r.source] ||= {}), r.f.nameBy);
    const org = (r.contacts[0] || {}).org, why = !houseNo(r.address || (parcel || {}).address) ? 'no_address' : taken(org) || c.drop || extra(x, asOf);
    bump((stats.permits[r.source] ||= {}), `${c.sub}|${r.f.stage}|${why || (c.shadeJob ? 'shade job' : `tier ${c.tier}`)}`);
    if (c.sub === 'com') { const w = why || (ownArm(x) ? 'chain' : null); if (w) drop(w, r, x); else shops.push(fromPermit(x)); continue; }
    if (why) drop(why, r, x);
    const key = homeKey(r, atAddress), g = groups.get(key) || { key, parcel, permits: [], gone: [], sales: [] };
    (why ? g.gone : g.permits).push(Object.assign(x, { why })); g.parcel ||= parcel; groups.set(key, g);
  }
  for (const r of records.filter((x) => x.kind === 'sale')) {
    const key = `ain:${r.f.ain}`, g = groups.get(key) || { key, parcel: r.f.parcel, permits: [], gone: [], sales: [] };
    if (g.sales.length) { drop('duplicate', r); continue; }
    g.sales.push(r); g.parcel = r.f.parcel; groups.set(key, g);
  }

  // 2. One lead per home.
  const leads = [];
  for (const g of groups.values()) {
    if (!g.permits.length && !g.sales.length) continue;
    const l = homeLead(g, asOf); if (l.why) drop(l.why, l.rec, l.rec); else leads.push(l.lead);
  }
  // 3. One lead per business.
  for (const l of businesses(records.filter((r) => r.kind === 'business'), shops, { asOf, drop, stats, bump, malls: mallsIn(records) })) leads.push(l);

  // 4. Score, match, and hold back the weakest sales when the page would be too long.
  for (const l of leads) { l.age = diff(l.date, asOf); score(l); if (catalog.length) services(l, cat); }
  leads.sort((a, b) => b.score - a.score || newest(a, b) || (a.id < b.id ? -1 : 1));
  const doors = new Set();
  for (let i = 0; i < leads.length; i++) { const l = leads[i]; if (l.kind !== 'home') continue; const k = addressKey(l.address, l.zip); if (doors.has(k)) { drop('duplicate', l); leads.splice(i--, 1); } doors.add(k); }
  const over = Math.max(0, leads.length - ceiling), held = new Set(over ? leads.filter((l) => l.f.group === 'sold').slice(-over).map((l) => l.id) : []);
  const out = leads.filter((l) => !held.has(l.id));
  // Every address is published as the source gives it; mailable says whether it is complete enough to post a letter to.
  for (const l of out) for (const c of l.contacts) if (c.address) c.mailable = mailable(c.address);
  return { leads: out, dropped, samples, held: held.size, contractors: contractors(out), stats };
}

// The same job in two files: plans filed then issued, or issued then signed off.
function sameJob(permits, drop) {
  const by = new Map();
  for (const r of permits) {
    const family = /^la_/.test(r.source) ? 'la' : r.source, k = `${family}|${r.source === 'placentia' ? r.id : r.f.pid}`, have = by.get(k);
    if (!have) { by.set(k, { ...r, seen: [r.source] }); continue; }
    const [lo, hi] = STAGE[r.f.stage] > STAGE[have.f.stage] || (r.f.stage === have.f.stage && r.date > have.date) ? [have, r] : [r, have];
    const more = lo.f.text.length >= hi.f.text.length ? lo : hi; // certificates cut the text short
    by.set(k, { ...hi, seen: uniq([...(have.seen || []), r.source]), contacts: hi.contacts.length ? hi.contacts : lo.contacts, lat: hi.lat ?? lo.lat, lon: hi.lon ?? lo.lon,
      f: { ...hi.f, text: more.f.text, types: { ...hi.f.types, ...(lo.f.types.use_desc ? { use_desc: lo.f.types.use_desc } : {}) }, fire: hi.f.fire || lo.f.fire, valuation: Math.max(hi.f.valuation, lo.f.valuation), ain: hi.f.ain || lo.f.ain, ...(hi.f.stage === 'done' ? { issued: hi.f.issued || (lo.f.stage === 'issued' ? lo.date : '') } : {}) } });
    drop('duplicate', r);
  }
  return [...by.values()];
}
// A cover named in the permit, as the whole job or as part of it; and one in plans nobody has been hired for.
const ownCover = (x) => x.c.shadeJob || x.c.tags.some((t) => ['covered_in_scope', 'trellis_in_scope'].includes(t));
const coverInPlan = (x) => x.f.stage === 'plan' && ownCover(x) && !x.c.tags.includes('legalize');
// When a job was opened: its issue date, or the last day of the year in a Los Angeles permit number.
const openedOn = (x) => { const id = String(x.f.pid), y = 2000 + +id.slice(0, 2); return x.f.issued || (/^la_/.test(x.source) && /^\d{5}-/.test(id) ? y + '-12-31' : ''); };
const yearsOpen = (x) => (x.f.stage !== 'issued' && openedOn(x) ? diff(openedOn(x), x.date) / 365.25 : 0);
// Reasons that depend on the source rather than on the words.
function extra(x, asOf) {
  // A house can take that long to build: a new home stays unless the roll shows it was lived in years ago.
  const built = (x.parcel || {}).year || 0, standing = built && built <= +asOf.slice(0, 4) - 3 && built >= +openedOn(x).slice(0, 4) - 1;
  if (x.c.sub !== 'com' && yearsOpen(x) >= 4.5 && !(x.c.tags.includes('newhome') && !standing)) return 'old_case'; // a business opens on its certificate, however old the permit
  const old = [...x.f.text.matchAll(/(effective ?date ?)?\b\d{1,2}\/\d{1,2}\/(20\d\d)\b/gi)].some((m) => !m[1] && +m[2] < +asOf.slice(0, 4) - 2); if (old) return 'old_case';
  if (x.source === 'pasadena') { const y = +(/(\d{4})-/.exec(x.f.pid) || [])[1] || 0; if (y && y < +asOf.slice(0, 4) - 1) return 'old_case'; }
  if (x.source === 'la_submitted' && x.f.stage === 'plan' && !(x.c.tier === 1 || x.c.tags.includes('outdoor_dining') || coverInPlan(x))) return ownCover(x) && x.c.tags.includes('legalize') ? 'cover_built' : 'plan_early';
  return null;
}
// A permit with no parcel number joins the parcel at the same address when there is one.
const homeKey = (r, at) => { const k = addressKey(r.address, r.zip); return r.f.ain ? `ain:${r.f.ain}` : at.has(k) ? `ain:${at.get(k)}` : `addr:${k}`; };

// ============================================================ one home
function homeLead(g, asOf) {
  const p = g.parcel, sale = p && p.sale && p.sale <= asOf ? p.sale : '', recent = !!sale && sale >= addDays(asOf, -SALE_DAYS);
  // A permit from before the sale was the seller's. A month with no day cannot be placed on
  // either side of a sale in that month, so nothing is claimed from it.
  const side = (x) => {
    if (!sale) return 'own';
    if (x.f.dateKind === 'month') return x.date >= sale ? 'own' : x.date.slice(0, 7) === sale.slice(0, 7) ? 'unsure' : 'before';
    if (x.date < sale) return 'before';
    if (x.f.issued && x.f.issued < sale) return 'late'; // issued to the seller, finished since
    if (x.source === 'la_cofo' && !x.f.issued) { const y = 2000 + +String(x.f.pid).slice(0, 2); if (y < +sale.slice(0, 4)) return 'late'; }
    return 'own';
  };
  for (const x of [...g.permits, ...g.gone]) x.side = side(x);
  const own = g.permits.filter((x) => x.side === 'own'), late = g.permits.filter((x) => x.side === 'late');
  const pool = own.length ? own : recent ? [] : late;
  const core = pool.filter((x) => x.c.tier < 3), coverOnly = (core.length ? core : pool).every((x) => x.c.shadeJob);
  const level = (x) => (x.c.shadeJob && !coverOnly ? 2.5 : x.c.tier), rank = (a, b) => level(a) - level(b) || newest(a, b); // the date and the label come from the same permit: the best kind, then the newest
  const tri = [...pool].sort(rank)[0] || null, src = tri || g.sales[0] || g.permits[0], rec = { ...src, group: g.key };
  const no = (why) => ({ why, rec });
  const gap = tri && sale && (tri.side === 'own' || (tri.side === 'late' && tri.c.tier < 3)) ? Math.max(0, diff(sale, tri.date)) : null;
  const every = [...g.permits, ...g.gone], units = every.some((x) => x.c.units);
  const tags = uniq([...pool.flatMap((x) => x.c.tags), ...(pool.some((x) => x.c.shadeJob) && !coverOnly ? [pool.filter((x) => x.c.shadeJob).every((x) => x.c.openCover) ? 'trellis_in_scope' : 'covered_in_scope'] : []), ...(pool.length && every.some((x) => !x.why && x.side === 'late' && x.c.tags.includes('newhome') && x.f.stage === 'done') ? ['newhome'] : [])]), tier = pool.length ? Math.min(...pool.map((x) => x.c.tier)) : 0, stage = pool.map((x) => x.f.stage).sort((a, b) => STAGE[b] - STAGE[a])[0] || '';
  const address = homeAddress(g, p, tri), zip = address.zip, county = (src.f.county) || countyOf(zip);

  if (!county) return no('outside_area');
  if (!houseNo(address.street)) return no('no_address');
  // Something else on the same parcel that settles it: a rival's or the client's own job, a
  // wildfire rebuild, the house being torn down, or a whole new house going up.
  const gone = g.gone.filter((x) => x.side !== 'before' || ['fire_rebuild', 'own_job'].includes(x.why));
  for (const why of ['own_job', 'competitor', 'fire_rebuild']) if (gone.some((x) => x.why === why)) return no(why);
  if (gone.some((x) => x.why === 'demolition' && TEAR_DOWN.test(x.f.text))) return no('demolition');
  if (every.some((x) => x.c.takenDown && x.f.stage !== 'done')) return no('taken_down');
  if (gone.some((x) => x.why === 'early_build' && (x.c.tags.includes('newhome') || x.c.units))) return no('early_build');
  const type = p ? homeType(p, { permit: !!tri, fresh: stage === 'done' && tags.includes('newhome') }) : { type: statedType(src) };
  if (type.drop) return no(type.drop);
  if (units) type.type = 'plex';
  else if (stage === 'done' && tags.includes('newhome') && ['unconfirmed', 'unknown'].includes(type.type)) type.type = 'house'; // the roll still shows the empty lot; the city has signed off a single-family home
  if (!tri && !recent) return no('weak_permit');
  const outside = tri && tier < 3 && (tags.some((x) => ['pool', 'outdoor_room', 'outdoor_kitchen', 'cover_removed'].includes(x)) || coverOnly);
  if (type.type === 'plex' && !(units ? outside : tri && tier < 3)) return no('rental_units');
  const group = !tri ? 'sold' : gap !== null && gap <= NEW_OWNER ? 'owner_project' : 'project';
  if (tri && tier === 3 && group !== 'owner_project') return no(tags.includes('cover_built') ? 'cover_built' : 'weak_permit');

  const shown = g.permits.sort(newest), used = tri ? pool : [];
  const openAir = used.filter((x) => x.c.tier < 3 && !x.c.shadeJob && x.c.tags.some((y) => ['pool', 'outdoor_room', 'outdoor_kitchen', 'cover_removed'].includes(y)));
  const slow = (x) => yearsOpen(x) >= 1.5 && (x.c.tags.includes('pool') ? !p || hasPool(p) : !x.c.tags.some((y) => ['addition', 'adu', 'major'].includes(y)));
  const oldJob = openAir.length > 0 && openAir.every(slow) && !tags.includes('newhome');
  // The only new open space is the deck or balcony of an ADU that is still being built.
  const aduDeck = openAir.length > 0 && openAir.every((x) => x.f.stage !== 'done' && x.c.tags.includes('adu') && !x.c.tags.some((y) => ['pool', 'outdoor_kitchen', 'cover_removed'].includes(y)));
  const ownerBuilder = used.some((x) => x.f.ownerBuilder), shadeJob = used.length > 0 && coverOnly;
  const mailName = type.type === 'plex' ? 'The Property Owner' : group === 'sold' ? 'The New Homeowner' : 'The Homeowner';
  const where = full(address.street, address.city, zip);
  const companies = new Map();
  // A company's phone, licence and address can sit on any of its permits at this property, used or only listed.
  const seenOn = (k, f) => (shown.flatMap((x) => x.contacts).find((c) => orgKey(c.org) === k && c[f]) || {})[f];
  for (const x of used) if (!x.f.ownerBuilder) for (const c of x.contacts) { const k = orgKey(c.org), h = companies.get(k); companies.set(k, { ...roleOf(c.org), ...((x.c.shadeJob || (h && h.partner === false)) ? { partner: false } : {}), org: c.org, ...clean({ phone: c.phone || (h || {}).phone || seenOn(k, 'phone'), license: c.license || (h || {}).license || seenOn(k, 'license'), licenseUrl: c.licenseUrl || (h || {}).licenseUrl || seenOn(k, 'licenseUrl'), address: c.address || (h || {}).address || seenOn(k, 'address'), on: uniq([...((h || {}).on || '').split(' and ').filter(Boolean), permitName(x)]).join(' and ') }), mailName: 'Owner or Project Manager' }); }
  const ownerBuilderOn = uniq(used.filter((x) => x.f.ownerBuilder).map(permitName)).join(' and ');
  const cautions = [];
  if (sale && (group === 'sold' || group === 'owner_project')) cautions.push('sale_only_date', 'no_price'); // a sale years ago is not part of the story
  if (shadeJob) cautions.push('own_check');
  if (tri && tri.f.dateKind === 'month') cautions.push('month_only');
  if (tri && tri.f.dateKind === 'activity') cautions.push('activity_date');
  if (county === OC) cautions.push('oc_no_sale');
  if (type.type === 'unconfirmed') cautions.push('type_unconfirmed');
  if (shown.some((x) => x.side === 'before' || (x.side === 'late' && (group === 'sold' || used.includes(x))))) cautions.push('before_sale');
  if (ownerBuilder) cautions.push('owner_builder');
  const openCover = shadeJob && used.filter((x) => x.c.shadeJob).every((x) => x.c.openCover), rebuild = used.some((x) => x.c.rebuild);
  const coverHere = !shadeJob && every.some((x) => (x.c.tags.includes('covered_in_scope') || (x.c.shadeJob && !x.c.openCover)) && (x.f.stage === 'done' || (x.f.stage === 'issued' && !x.f.ownerBuilder) || x.c.tags.includes('legalize'))); // the seller's cover counts too
  // A supplemental adds the cover to a permit that already has its builder, so it is not an open plan (rules.mjs agrees).
  const coverPlan = !coverHere && !tags.includes('supplemental') && (shadeJob ? stage === 'plan' : used.some(coverInPlan));
  if (coverHere || (shadeJob && !openCover && stage !== 'plan' && !ownerBuilder)) cautions.push('cover_in');
  if (rebuild) cautions.push('empty_house');
  if (units) cautions.push('investor');
  if (oldJob) cautions.push('old_job');
  if (tags.includes('newhome') && stage === 'done' && gap > 182 && gap <= 1096) cautions.push('maybe_builder');
  const label = tri ? tri.c.label : '';
  return { lead: {
    id: `H${id36(g.key)}`, kind: 'home', type: !tri ? 'Home sold' : group === 'owner_project' ? `Sold, then ${label[0].toLowerCase()}${label.slice(1)}`.replace('then aDU', 'then ADU') : label,
    source: tri ? tri.source : 'la_sales', date: tri ? tri.date : sale, title: address.street, address: address.street, city: address.city, zip, region: 'CA',
    lat: (p && p.lat) ?? src.lat ?? null, lon: (p && p.lon) ?? src.lon ?? null,
    contacts: [{ role: 'The household at this address', mailName, address: where }, ...companies.values()],
    f: clean({
      group, audience: 'residential', win: tri ? 30 : SALE_DAYS, dateKind: tri ? tri.f.dateKind : 'sale', county,
      sources: uniq([...shown.flatMap((x) => x.seen || [x.source]), ...(sale && diff(sale, asOf) <= 2 * 365 ? ['la_sales'] : [])]),
      saleDate: sale, daysSaleToPermit: gap, saleAge: sale ? diff(sale, asOf) : null, openCover, coverHere, coverPlan, rebuild, units, oldJob, openedYear: oldJob ? Math.min(...openAir.map((x) => +openedOn(x).slice(0, 4))) : null, aduDeck,
      permits: shown.map((x) => clean({ source: x.source, id: x.f.pid, date: x.date, dateKind: x.f.dateKind, stage: x.f.stage, label: x.c.label, tags: x.c.tags, tier: x.c.tier, valuation: x.f.valuation, desc: pageText(x.f.text), beforeSale: x.side === 'before' || (x.side === 'late' && group === 'sold'), sellerJob: x.side === 'late' && group !== 'sold' && used.includes(x) })),
      tags, tier: tier || null, stage, valuation: Math.max(0, ...used.map((x) => x.f.valuation)), shadeJob, ownerBuilder, ownerBuilderOn,
      propType: type.type, sqft: p && p.sqft, yearBuilt: p && p.year, beds: p && p.beds, baths: p && p.baths, pool: !every.some((x) => x.c.poolGone) && ((!!(p && hasPool(p)) && !(tags.includes('newhome') && !every.some((x) => x.c.takenDown))) || tags.includes('poolwork') || (!tags.includes('pool') && used.some((x) => x.c.hasPool))), ownerOcc: !!(p && ownerLivesThere(p)), ain: p ? p.ain : src.f.ain, useCode: p && p.useCode,
      cautions,
    }),
    links: p || src.f.ain ? [{ label: 'Parcel record at the Assessor', url: `https://portal.assessor.lacounty.gov/parceldetail/${p ? p.ain : src.f.ain}` }] : [],
  } };
}
// Empty values are left out, so the page's file stays small.
function clean(o) { return Object.fromEntries(Object.entries(o).filter(([, v]) => v !== '' && v !== null && v !== undefined && v !== false && !(Array.isArray(v) && !v.length) && !(v === 0))); }
// The parcel's own address when a permit agrees with its house number, else the permit's: on a
// lot with two houses the letter goes to the one with the work.
function homeAddress(g, p, tri) {
  const a = p && houseNo(p.address) ? { street: p.address, city: p.city, zip: p.zip } : null;
  if (!tri) return a || { street: '', city: '', zip: '' };
  const mine = { street: tri.address, city: (p && p.city) || tri.city, zip: tri.zip || (p && p.zip) || '' };
  if (!houseNo(tri.address)) return a || mine;
  return a && houseNo(a.street) === houseNo(tri.address) && a.zip ? { ...a, city: a.city || mine.city } : mine;
}

// ============================================================ businesses
const NAICS = [[/^311811/, 'dining'], [/^7225/, 'dining'], [/^(7224|3121)/, 'bar'], [/^(7211|71394)/, 'hotel'], [/^(6244|6111)/, 'care'], [/^(44|45|8121)/, 'store']], NO_FRONT = /^(7223|4541|4542|4543|454)/;
const WORDS = [[/booth|mobile|truck|cart\b|cater|vending|internet|seasonal|instructor|rental|contractor|wholesale|office|repair/i, null], [/restaurant|ready to eat|\bfoods?\b|caf[eé]|coffee|bakery/i, 'dining'], [/\bbars?\b|tavern|brewery|cocktail/i, 'bar'], [/hotel|\bmotel|fitness|\bgym\b|health club/i, 'hotel'], [/child ?care|day ?care|\bschool|preschool/i, 'care'], [/retail|salon|barber|beauty|nails?\b|manicure|market|store|shop\b/i, 'store']];
const segmentOf = (r) => (r.f.abcType && ['dining', 'bar'].includes(r.f.abcSegment) && HOTEL_NAME.test(r.title || '') ? 'hotel' : r.f.abcType ? r.f.abcSegment || 'other' : r.f.words ? (WORDS.find(([re]) => re.test(r.f.words)) || [])[1] || null : NO_FRONT.test(r.f.naics || '') ? null : (NAICS.find(([re]) => re.test(r.f.naics || '')) || [])[1] || null);
const RESORT = /\bdisney(land)?\b/i, RESORT_AT = /\bdisneyland (dr|drive)\b|\bmagic way\b/i; // Disney Way is a public street with its own mall
const OTHER_TRADE = /\b(plumb\w*|electric(al)?|roofing|construction|trucking|landscap\w*|janitorial|painting|handyman|hvac|towing|property management|realty|real estate)\b/i; // the name says what the code does not
const HOTEL_NAME = /\b(hotel|motel|suites|marriott|hilton|hyatt|sheraton|westin|(residence|garden|hampton|holiday|comfort|days) inn)\b/i;
const UPSTAIRS = /^(?:ste|suite|unit|#|rm|room|fl|floor)?\s*#?\s*(?:[2-9]\d{2}|[1-9]\d{3})[a-z]?$/i; // suite 200 and up
const REG = ['la_newbiz', 'long_beach_biz'];
const familyOf = (r) => (r.kind === 'permit' ? 'permit' : r.source === 'abc' ? 'abc' : 'registration');
const EVENT = { abc_new: [5, 'New liquor license'], buildout: [4, LABEL.buildout], abc_owner: [3, 'Liquor license changing hands'], bizopen: [2, 'New business location'], shade: [1, LABEL.shade], abc_other: [0, 'Other license filing'] };
const PLACE = { dining: 'Restaurant', bar: 'Bar', hotel: 'Hotel', care: 'Child care', store: 'Shop' };
const nameWords = (s) => String(s || '').toLowerCase().replace(/['’]/g, '').replace(/\b(the|inc|llc|corp|corporation|co|company|lp|llp|ltd|and|of|dba)\b/g, ' ').split(/[^a-z0-9]+/).filter(Boolean);
export function sameName(a, b) { const x = nameWords(a), y = nameWords(b); if (!x.length || !y.length) return false; if (x.join('') === y.join('')) return true; const n = x.filter((w) => y.includes(w)).length; return n / Math.min(x.length, y.length) >= 0.5 && n / Math.max(x.length, y.length) >= 0.34; }

// An address without its direction or unit: "6600 TOPANGA CANYON|91303".
const spotOf = (r) => { const [line, zip = ''] = addressKey(r.address, r.zip).split('|'), w = line.split(' '); if (/^(N|S|E|W|NE|NW|SE|SW)$/.test(w[1])) w.splice(1, 1); return `${w.slice(0, 3).join(' ')}|${zip}`; };
const MALL = /\bfood court\b|\bwestfield\b|(?<!strip |mini ?-?|outdoor )\bmall\b/i, mallsIn = (records) => new Set(records.filter((r) => MALL.test((r.f || {}).text || '') || /^fc ?-?\d+$/i.test((r.f || {}).unit || '')).map(spotOf));
const namesOf = (r) => [r.title, ...(r.contacts || []).map((c) => c.org)].filter(Boolean);
// A chain's own construction arm building one of its shops ("Example Lobby Construction" on an
// "Example Lobby" build-out): its head office buys, so it is a chain record, not a local lead.
const ARM = /\b(constructions?|builders?|building|development|developers?|contracting|contractors?|general|services?|company|co|inc|llc|corp|corporation|ltd|group|the|of|and|management|enterprises?|design|build|remodel\w*|interiors?|improvements?|tenant|california|southern|so|cal|usa|america|national|pro|homes?)\b/gi;
export function ownArm(x) {
  if (x.c.sub !== 'com') return false;
  return x.contacts.some((c) => { if (roleOf(c.org).role !== 'General contractor') return false; const core = String(c.org).replace(/[^A-Za-z ]/g, ' ').replace(ARM, ' ').trim().split(/\s+/).filter((w) => w.length > 2); return core.length > 0 && new RegExp(`\\b${core.join('\\W+')}\\b`, 'i').test(x.f.text || ''); });
}
const fromPermit = (x) => ({ ...x, address: x.address, segment: x.c.segment, event: x.c.shadeJob ? 'shade' : 'buildout', front: x.c.front || x.c.tags.includes('outdoor_dining') });
// A business record on its own. Returns a KEEP reason or null.
function keepBiz(r, segment, crowd) {
  if (r.f.outside || !r.f.county) return 'outside_area';
  if (!houseNo(r.address)) return 'no_address';
  if (r.source !== 'abc' && !r.title) return 'person_name';
  if (REG.includes(r.source) && segment === 'store' && r.f.tradeName && !r.contacts.length && /^[^\d\s]+ [^\d\s]+$/.test(r.title) && !companyBy(r.title, { shop: true }).by) return 'person_name';
  const names = [r.title, ...r.contacts.map((c) => c.org)].filter(Boolean);
  if (names.some((n) => PUBLIC_BODY.test(n))) return 'government';
  if (names.some((n) => CLIENT_NAME.test(n))) return 'own_job';
  if (!['dining', 'bar', 'hotel', 'care'].includes(segment) && names.some((n) => RIVAL.test(n))) return 'competitor';
  if (segment === 'off_sale' || segment === 'not_a_place') return segment;
  if (r.f.home) return 'home_business';
  if (!segment || (REG.includes(r.source) && names.some((n) => OTHER_TRADE.test(n)))) return 'not_storefront_type';
  if (RESORT_AT.test(r.address) || names.some((n) => RESORT.test(n))) return 'resort_work';
  return crowd >= 4 ? 'shared_address' : null;
}
function businesses(records, permits, { asOf, drop, stats, bump, malls = new Set() }) {
  // "Trade Name (Someone's Name)": the part in brackets goes unless it is a business word.
  for (const r of records) if (REG.includes(r.source)) r.title = String(r.title || '').replace(/\s*\(([^()]*)\)\s*$/, (m, x) => (companyBy(x, { shop: true }).by ? m : ''));
  const crowd = {}, at = (r) => addressKey(r.address, r.zip, r.f.unit), open = [...permits], seen = new Set();
  for (const r of records) if (REG.includes(r.source)) bump(crowd, at(r));
  for (const r of records) {
    const segment = segmentOf(r), why = seen.has(`${r.source}|${r.id}`) ? 'duplicate' : keepBiz(r, segment, REG.includes(r.source) ? crowd[at(r)] : 0); seen.add(`${r.source}|${r.id}`);
    if (r.source === 'abc') { bump((stats.abc.types ||= {}), `${r.f.abcType} ${r.f.licenseLabel || '(not in the list)'}`); bump((stats.abc.actions ||= {}), r.f.action || '(none)'); bump((stats.abc.names ||= {}), r.f.tradeName ? 'trade name shown' : r.title ? 'company name shown' : r.f.dba ? 'trade name held back' : 'no name to show'); } else { bump((stats.names[r.source] ||= {}), r.f.tradeName ? 'trade name' : r.title ? 'company' : 'hidden'); bump((stats.naics[r.source] ||= {}), r.f.naics ? r.f.naics.slice(0, 4) : r.f.words || '(none)'); }
    if (why) drop(why, r); else open.push({ ...r, segment, event: r.source === 'abc' ? { new: 'abc_new', owner_change: 'abc_owner', other: 'abc_other' }[r.f.actionKind] : 'bizopen' });
  }
  // One company filing for many of its locations at once.
  // Any filing, not only liquor licenses; a builder on many permits is not a chain, so permits are not counted.
  const filed = {}; for (const r of open) if (r.kind !== 'permit') for (const n of new Set([r.title, ...r.contacts.map((c) => c.org)].filter(Boolean).map(orgKey))) (filed[n] ||= new Set()).add(at(r));
  for (let i = open.length - 1; i >= 0; i--) { const r = open[i]; if (r.kind !== 'permit' && [r.title, ...r.contacts.map((c) => c.org)].filter(Boolean).some((n) => filed[orgKey(n)].size >= 4)) { drop('chain', r); open.splice(i, 1); } }
  for (let i = open.length - 1; i >= 0; i--) { const r = open[i]; if (malls.has(spotOf(r)) && !/outdoor|\bpatio/i.test((r.f || {}).text || '')) { drop('no_street_front', r); open.splice(i, 1); } }
  // Group by house number and street name; a missing direction or unit does not keep two apart.
  const place = new Map();
  for (const r of open) { const [line, zip = '', unit = ''] = at(r).split('|'), w = line.split(' '), dir = /^(N|S|E|W|NE|NW|SE|SW)$/.test(w[1]) ? w.splice(1, 1)[0] : ''; const k = `${w.slice(0, 3).join(' ')}|${zip}`; if (!place.has(k)) place.set(k, []); place.get(k).push(Object.assign(r, { dir, u: unit })); }
  const fit = (a, b) => !a || !b || a === b, out = [], keys = new Set();
  for (const list of place.values()) {
    const sets = [];
    for (const r of list.sort((a, b) => (b.title ? 1 : 0) - (a.title ? 1 : 0))) {
      // One place: the same name, or the same kind of business, or the same company on both permits, or a hotel and the bar or restaurant inside it.
      const s = sets.find((set) => set.every((o) => fit(o.dir, r.dir) && fit(o.u, r.u)) && set.some((o) => (o.title && r.title ? namesOf(o).some((a) => namesOf(r).some((b) => sameName(a, b))) : o.segment === r.segment || (o.kind === 'permit' && o.segment === 'store') || sameBuilder(o, r) || inHotel(o, r))));
      if (s) s.push(r); else sets.push([r]);
    }
    for (const s of sets) { const l = businessLead(s, at, asOf); if (keys.has(l.key)) l.key += `#${norm(l.lead.title)}`; if (keys.has(l.key)) { drop('duplicate', s[0]); continue; } keys.add(l.key); l.lead.id = `B${id36(l.key)}`; out.push(l.lead); }
  }
  return out;
}
const orgsOn = (r) => (r.kind === 'permit' ? r.contacts.map((c) => orgKey(c.org)).filter(Boolean) : []);
const sameBuilder = (a, b) => orgsOn(a).some((k) => orgsOn(b).includes(k));
const inHotel = (a, b) => a.kind === 'permit' && b.kind === 'permit' && [a.segment, b.segment].includes('hotel') && [a.segment, b.segment].some((x) => ['bar', 'dining', 'hotel'].includes(x));
function businessLead(set, at) {
  const best = [...set].sort((a, b) => EVENT[b.event][0] - EVENT[a.event][0] || newest(a, b))[0], base = [...set].sort((a, b) => (b.f.unit ? 1 : 0) - (a.f.unit ? 1 : 0) || (b.zip ? 1 : 0) - (a.zip ? 1 : 0))[0];
  const abc = set.find((r) => r.source === 'abc' && r.event === best.event) || set.find((r) => r.source === 'abc'), reg = set.find((r) => REG.includes(r.source));
  const trade = (set.find((r) => r.source === 'abc' && r.f.tradeName) || set.find((r) => r.f.tradeName) || set.find((r) => r.title) || {}).title || '';
  const segment = (abc && abc.segment !== 'other' && abc.segment) || (reg && reg.segment) || best.segment || 'other';
  const permits = set.filter((r) => r.kind === 'permit').sort(newest), unit = base.f.unit, street1 = `${base.address}${unit ? `, Unit ${unit}` : ''}`, zip = base.zip, city = base.city;
  const families = uniq(set.map(familyOf)), shadeJob = best.event === 'shade', stage = permits[0] ? permits[0].f.stage : '';
  const coverHere = !shadeJob && permits.some((x) => x.c.tags.includes('covered_in_scope') && x.f.stage !== 'plan');
  const what = abc ? /^On-Sale/.test(abc.f.licenseLabel || '') ? 'On-sale license application' : 'Liquor license application' : shadeJob ? 'Awning or canopy permit' : `${PLACE[segment] || 'Business'} build-out`;
  const contacts = [{ role: 'Business at this address', ...(trade ? { org: trade } : {}), mailName: 'Owner or Manager', address: full(street1, city, zip) }], known = new Set();
  for (const r of set) for (const c of r.contacts) {
    const k = `${c.role}|${orgKey(c.org)}`; if (known.has(k)) continue; known.add(k);
    contacts.push(r.kind === 'permit' ? { ...roleOf(c.org), ...(r.c.shadeJob ? { partner: false } : {}), org: c.org, ...clean({ phone: c.phone, license: c.license, licenseUrl: c.licenseUrl, address: c.address, on: permitName(r) }), mailName: 'Owner or Project Manager' } : clean(c));
  }
  return { key: `biz:${at(base)}`, lead: {
    kind: 'business', type: EVENT[best.event][1], source: best.source, date: best.date, title: trade || `${what}, ${base.address}`, address: street1, city, zip, region: 'CA', lat: set.map((r) => r.lat).find((x) => x != null) ?? null, lon: set.map((r) => r.lon).find((x) => x != null) ?? null, contacts,
    f: clean({
      group: ['dining', 'bar'].includes(segment) ? 'dining' : 'business', audience: 'commercial', win: 30, dateKind: best.f.dateKind, county: base.f.county, sources: uniq(set.flatMap((r) => r.seen || [r.source])), event: best.event, segment, named: !!trade,
      front: set.some((r) => r.front), twoRecords: families.length > 1, stage, shadeJob, openCover: shadeJob && permits.every((x) => x.c.openCover), coverHere, ownerBuilder: shadeJob && permits.some((x) => x.f.ownerBuilder), tags: uniq(permits.flatMap((x) => x.c.tags)), upstairs: UPSTAIRS.test(String(unit || '').trim()), valuation: Math.max(0, ...permits.map((x) => x.f.valuation)), tier: permits.length ? 2 : null,
      permits: permits.map((x) => clean({ source: x.source, id: x.f.pid, date: x.date, dateKind: x.f.dateKind, stage: x.f.stage, label: x.c.label, tags: x.c.tags, tier: 2, valuation: x.f.valuation, desc: pageText(x.f.text) })),
      abcType: abc && abc.f.abcType, licenseLabel: abc && abc.f.licenseLabel, actionKind: abc && abc.f.actionKind, naics: reg && reg.f.naics, naicsLabel: reg && reg.f.naicsLabel,
      cautions: [...(shadeJob ? ['own_check'] : []), ...(coverHere || (shadeJob && stage !== 'plan' && !permits.every((x) => x.c.openCover)) ? ['cover_in'] : []), ...(best.f.dateKind === 'month' ? ['month_only'] : []), ...(best.f.dateKind === 'activity' ? ['activity_date'] : [])],
    }),
    links: set.flatMap((r) => r.links || []),
  } };
}

// ============================================================ the contractors list
// One entry per company on kept leads, so a builder with five jobs gets one call.
export function contractors(leads) {
  const all = [], byName = new Map(), byLic = new Map();
  for (const l of leads) for (const c of l.contacts) {
    if (!c.partner) continue;
    const k = orgKey(c.org); let e = byName.get(k) || (c.license && byLic.get(c.license));
    if (!e) { e = { company: c.org, role: c.role, phone: '', license: '', licenseUrl: '', address: '', ids: [] }; all.push(e); }
    byName.set(k, e); if (c.license) byLic.set(c.license, e);
    for (const f of ['phone', 'license', 'licenseUrl', 'address']) e[f] ||= c[f] || '';
    e.mailable = mailable(e.address);
    if (!e.ids.includes(l.id)) e.ids.push(l.id);
  }
  return all.map((e) => ({ ...e, n: e.ids.length })).sort((a, b) => b.n - a.n || a.company.localeCompare(b.company));
}
