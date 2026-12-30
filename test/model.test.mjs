// The parts that decide what a record means: the permit words, the privacy rules, joining
// records on one property, and the text that reaches the page. Every name is invented.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { classify, fireWords, fireOf } from '../scripts/permits.mjs';
import { company, companyBy, tradeName, scrub, phone, isPlaceholder, isOwnerBuilder, MARKERS } from '../scripts/privacy.mjs';
import { assemble, homeType, calm, pageText, DROP_TEXT, roleOf } from '../scripts/model.mjs';
import { RULES, GRADES } from '../scripts/rules.mjs';
import { abcRows, ABC_TYPES } from '../scripts/adapters.mjs';
import { parseCSV } from '../scripts/lib.mjs';
import { ROOT } from './mock-apis.mjs';

const read = (text, gate = 'alter', sub = 'home', stage = 'issued') => classify({ gate, text, sub, stage });
const AS_OF = '2026-12-16';

test('permit words: shade is read as a phrase, never as a loose word', () => {
  for (const t of ['Class A roof covering is required within Very High Fire Hazard Severity Zone.', 'Replace (4) awning windows', 'New awning sign at storefront', 'Automatic pool cover', 'Solar carport 8 kW']) assert.ok(!read(t).shadeJob, t);
  for (const t of ['New 12 x 20 attached patio cover', 'NEW DETACHED PERGOLA 200 SF', 'Install (3) aluminum awnings at rear', 'Addition of a patio cover']) { assert.ok(read(t).shadeJob, t); }
  const inside = read('Two story addition with new covered patio and remodel of kitchen', 'addition'); assert.ok(inside.tags.includes('covered_in_scope') && !inside.shadeJob);
});

// Canopies over pumps, pay stations and ambulance bays: the exclusion covers the canopy too.
test('permit words: canopies over pumps, pay stations and ambulance bays are not shade jobs', () => {
  for (const t of ['Repair gas station canopy', 'New canopy over fuel dispensers', 'New ambulance canopy']) assert.ok(!read(t, 'alter', 'com').shadeJob, t);
});

test('permit words: the standard sentences never make a deck or a pool', () => {
  assert.ok(!read('Application of an approved coating to an existing exterior balcony or deck of 100 sf.').tags.includes('outdoor_room'));
  assert.ok(!read('Repair framing (not including decks)').tags.includes('outdoor_room'));
  const bath = read('Bathroom remodel. For one-family dwellings with an existing swimming pool, the subject pool shall comply with the code.');
  assert.ok(!bath.tags.includes('pool') && bath.hasPool, 'the safety sentence means the home has a pool, not a pool job');
  assert.ok(read('New gunite pool and spa', 'pool').tags.includes('pool')); assert.ok(read('New 300 sf wood deck at rear').tags.includes('outdoor_room'));
  assert.equal(read('Demolish and backfill existing swimming pool', 'pool').drop, 'pool_removed');
  for (const t of ['Rebuild per EO 1', 'Like-for-like rebuild', 'WILDFIRE damage repair']) assert.equal(read(t).drop, 'fire_rebuild', t);
  assert.equal(read('Supplemental to 25016-10000-00001 to revise beam').drop, 'supplemental');
});

test('privacy: only companies are named', () => {
  for (const s of ['Fernwhistle Construction', 'GLIMMER POOLS INC', 'Pat Oakstead Dba Larkspur Roofing', 'Wexmoor Partners LLC', 'Quill &amp; Sons Landscaping']) assert.ok(company(s), s);
  for (const s of ['Pat Quillfeather', 'QUILLFEATHER, PAT', 'The Oakstead Family Trust', 'Marrowby Living Trust', 'Estate of Sam Tindlewick', 'Sam & Pat Hollowell', '', null, undefined]) assert.equal(company(s), null, String(s));
  assert.equal(company('PAT OAKSTEAD DBA LARKSPUR ROOFING'), 'Larkspur Roofing');
  assert.equal(tradeName('QUILLFEATHER PAT', 'Pat Quillfeather'), null, 'the owner\'s own name as a trade name'); assert.equal(tradeName('MARIA TINDLEWICK', ''), null);
  assert.equal(tradeName('THE VELVET FERN', 'Pat Quillfeather'), 'The Velvet Fern');
  assert.equal(phone('714-202-0123'), '(714) 202-0123'); for (const p of ['555-0100', '(714) 555-0100', '0000000000', '123', null]) assert.equal(phone(p), '');
});

test('privacy: placeholders are never a company, a contact or a title', () => {
  for (const s of ['Owner-Builder', 'OWNER BUILDER', 'O/B', 'Pending', 'DBA PENDING', 'N/A', 'n.a.', 'NA', 'TBD', 'Same', 'SAME AS ABOVE', 'Owner', 'None', 'Unknown', 'To be determined', '-', '']) { assert.ok(isPlaceholder(s), s); assert.equal(company(s, { shop: true }), null, s); assert.equal(tradeName(s, 'Wexmoor LLC'), null, s); }
  for (const s of ['Pending Co Ramen', 'Same Day Windows Inc', 'Owners Club Bar', 'Nana Cafe']) assert.ok(!isPlaceholder(s), s);
  assert.ok(isOwnerBuilder('Owner-Builder') && isOwnerBuilder('O/B') && !isOwnerBuilder('Owner Builder Supply Inc'));
});

test('privacy: names and notes leave a description, the work stays', () => {
  const PRIVATE = /quillfeather|oakstead|marrowby|tindlewick|hollowell|@|202/i;
  for (const [t, keep] of [
    ['NEW POOL. *E-MAILED PAT QUILLFEATHER*', /NEW POOL/], ['New deck at Hollowell residence', /New deck/], ['New patio cover. Contact: Pat Oakstead 714-202-0123', /New patio cover/],
    ['Addition 400 sf. Attn: Sam Marrowby', /Addition 400 sf/], ['Kitchen remodel; owner: Pat Tindlewick', /Kitchen remodel/], ['Window change-out, email pat@example.com', /Window change-out/],
    ['Change from owner-builder to contractor, Sam Oakstead. New 300 sf deck', /New 300 sf deck/], ['Pat Oakstead (B), Sam Marrowby (Z). New carport', /New carport/], ['New pool reviewed by Pat Quillfeather', /New pool/], ['Mr. Oakstead, new spa', /new spa/], ['New pool. PatEmailed on 12/4 to Sam Oakstead', /New pool/]]) {
    const s = scrub(t); assert.ok(!PRIVATE.test(s), `${t} -> ${s}`); assert.ok(!MARKERS.test(s), s); assert.match(s, keep);
  }
  for (const t of ['New single family residence with attached garage', 'Convert (E) garage to ADU (B) occupancy', 'New rear deck and stairs, 300 sf', 'At 204 Sample Dr new pool and spa']) assert.equal(scrub(t), t, 'plain work is left alone');
  for (const v of ['', null, undefined]) assert.equal(scrub(v), '');
});

test('page text: capitals are calmed, codes kept, the standard sentence shortened', () => {
  assert.equal(calm('NEW 300 SF DECK AT REAR OF SFD. ADD BBQ PER LADBS.'), 'New 300 sf deck at rear of SFD. Add BBQ per LADBS.');
  assert.equal(calm('New deck at rear'), 'New deck at rear');
  assert.ok(pageText('Re-roof with Class A or B roof covering material weighing less than 6 pounds per sq. ft. over existing solid sheathing 26 Squares.').startsWith('Re-roof over existing'));
  assert.ok(pageText(`New deck ${'and stairs '.repeat(60)}`).length <= 240); assert.equal(pageText(null), '');
});

test('the roll decides who can own an awning', () => {
  const home = { useType: 'Residential', sqft: 1500, imp: 1e5 };
  for (const [useCode, want] of [['0100', 'house'], ['0101', 'house'], ['0200', 'plex'], ['010D', 'townhome']]) assert.equal(homeType({ ...home, useCode }).type, want, useCode);
  for (const [p, why] of [[{ useCode: '010C' }, 'shared_building'], [{ useCode: '0500' }, 'apartments'], [{ useCode: '010V' }, 'vacant'], [{ useCode: '1100', useType: 'Commercial' }, 'not_home'], [{ useCode: '0100', imp: 0 }, 'no_house']]) assert.equal(homeType({ ...home, ...p }).drop, why);
});

// ------------------------------------------------------------ joining records on one property
const parcel = (sale) => ({ ain: '4000000001', address: '101 Example Ave', city: 'Los Angeles', zip: '90001', sale, useCode: '0100', useType: 'Residential', sqft: 1500, imp: 1e5, year: 1950, roll: 2026 });
const sale = (d) => ({ source: 'la_sales', id: 'S4000000001', kind: 'sale', date: d, title: '', address: '101 Example Ave', city: 'Los Angeles', zip: '90001', contacts: [], f: { dateKind: 'sale', ain: '4000000001', county: 'Los Angeles County', parcel: parcel(d) } });
const job = (d, text, x = {}) => ({ source: 'la_permits', id: x.id || '26016-1', kind: 'permit', date: d, title: '', address: '101 Example Ave', city: 'Los Angeles', zip: '90001', contacts: x.contacts || [], f: { pid: x.id || '26016-1', dateKind: 'issued', stage: 'issued', types: { permit_type: 'Bldg-Alter/Repair', permit_sub_type: '1 or 2 Family Dwelling', use_desc: 'Dwelling - Single Family' }, text, valuation: 20000, county: 'Los Angeles County', ain: x.ain === undefined ? '4000000001' : x.ain } });
const SERVICES = JSON.parse(readFileSync(join(ROOT, 'sources/services.json'), 'utf8'));
const all = (records) => assemble(records, { parcels: {}, asOf: AS_OF, catalog: SERVICES });

test('one home is one lead, whichever way its records arrive', () => {
  const deck = 'New 300 sf wood deck at rear';
  for (const records of [[sale('2026-11-01'), job('2026-12-01', deck)], [job('2026-12-01', deck), sale('2026-11-01')], [sale('2026-11-01'), job('2026-12-01', deck, { ain: '' })]]) {
    const { leads } = all(records); assert.equal(leads.length, 1); assert.equal(leads[0].f.group, 'owner_project'); assert.equal(leads[0].f.daysSaleToPermit, 30); assert.deepEqual([...leads[0].f.sources].sort(), ['la_permits', 'la_sales']);
  }
  const { leads } = all([sale('2026-12-10'), job('2026-12-01', deck)]); assert.deepEqual([leads.length, leads[0].f.group, leads[0].f.permits[0].beforeSale], [1, 'sold', true]);
});

test('repeats are counted, rivals and the client\'s own jobs are dropped', () => {
  const rows = [job('2026-12-01', 'New 300 sf wood deck'), job('2026-12-01', 'New 300 sf wood deck'), sale('2026-11-01'), sale('2026-11-01')];
  const r = all(rows); assert.equal(r.leads.length, 1); assert.deepEqual(r.dropped.duplicate, { n: 2, by: { la_permits: 1, la_sales: 1 } });
  for (const [org, why] of [['Sunny Awning Co', 'competitor'], ['Superior Awning Inc', 'own_job']]) { const x = all([job('2026-12-01', 'New attached patio cover 200 sf', { contacts: [{ org }] })]); assert.equal(x.leads.length, 0); assert.equal(x.dropped[why].n, 1); }
  assert.ok(roleOf('Glimmer Pools Inc').partner && !roleOf('Wexmoor Solar Inc').partner);
});

test('every lead explains itself, and nothing is said twice', () => {
  const ids = new Set(RULES.map((r) => r[0])), { leads } = all([sale('2026-11-01'), job('2026-12-01', 'New pool, 300 sf deck and (4) french doors')]);
  for (const l of leads) {
    assert.ok(l.why.length && l.why.every((w) => ids.has(w.id))); assert.equal(GRADES.find(([, min]) => l.score >= min)[0], l.grade);
    assert.ok(l.f.services.length); const said = l.f.services.map((s) => s.why).filter(Boolean); assert.equal(new Set(said).size, said.length, 'a service line is repeated');
    assert.ok(!('name' in l.contacts[0]), 'a home lead never carries a name');
  }
  for (const [k, v] of Object.entries(DROP_TEXT)) assert.ok(/^[A-Z].*\.$/.test(v), `${k} reads as a sentence`);
});

test('reading fetched text: empty and missing answers are handled, not thrown', () => {
  for (const v of ['', null, undefined]) { assert.equal(abcRows(v), null); assert.ok(Array.isArray(parseCSV(v))); }
  assert.equal(abcRows('<html>something else</html>'), null); assert.deepEqual(abcRows('There were no new applications taken on the selected report date.'), []);
  assert.ok(Object.keys(ABC_TYPES).length > 50); assert.match(ABC_TYPES['47'].label || ABC_TYPES['47'].name || '', /On-Sale General/i);
});

// ------------------------------------------------------------ section 18.16 follow-ups
test('fires: decided by the rule in this code, also for a saved pull, from words that hold no name', () => {
  const pulled = (raw, text) => ({ text, fireRead: 2, ...(fireWords(raw) ? { fireWords: fireWords(raw) } : {}) });
  assert.equal(fireOf(pulled('Kitchen remodel *WILDFIRE EO1 - PAT QUILLFEATHER*', 'Kitchen remodel')), true, 'a fire note the scrub removed still counts');
  assert.equal(fireOf(pulled('Replace (6) windows, like for like', 'Replace (6) windows, like for like')), false, '"like for like" alone is not a fire');
  assert.equal(fireOf(pulled('Rebuild SFD, like-for-like *Sam Oakstead*', 'Rebuild SFD, like-for-like')), true);
  assert.ok(!/quillfeather|oakstead|pat|remodel/i.test(fireWords('Kitchen remodel *WILDFIRE EO1 - PAT QUILLFEATHER*')), 'only fire words are kept');
  assert.equal(fireWords('New deck'), undefined);
  // Saved before fireWords: the visible text decides; a fire found only in a removed note stays one.
  assert.equal(fireOf({ text: 'Replace windows, like for like', fire: true }), false);
  assert.equal(fireOf({ text: 'Kitchen remodel', fire: true }), true);
  assert.equal(fireOf({ text: 'New deck', disaster: true, fireRead: 2 }), true);
});

test('privacy: an accented café is a shop name, so it passes', () => {
  for (const s of ['Café Larkspur', 'Le Petit Café', 'CAFÉ SAFFRON', 'Larkspur Cafés']) { assert.ok(companyBy(s, { shop: true }).by, s); assert.ok(tradeName(s, 'Pat Quillfeather'), s); }
  assert.equal(companyBy('Cafeteria Quillfeather').by, '', 'the shop words count only with shops in mind');
});

test('privacy: a name in brackets after a trade name never reaches the record', () => {
  assert.equal(tradeName('Larkspur Café (Pat Quillfeather)', 'Wexmoor LLC'), 'Larkspur Café');
  assert.equal(tradeName('THE VELVET FERN (PAT QUILLFEATHER)', ''), 'The Velvet Fern');
  assert.equal(company('Wexmoor Pools Inc (Sam Oakstead)'), 'Wexmoor Pools Inc');
  assert.equal(company('Saffron Tacos (Saffron Kitchen)', { shop: true }), 'Saffron Tacos (Saffron Kitchen)', 'a business word in brackets stays');
  assert.equal(tradeName('Maria Quillfeather (Larkspur)', ''), null, 'what is left is still tested as a name');
});

test('privacy: the name after a staff role goes, the role and the work stay', () => {
  const NAMES = /quillfeather|oakstead|marrowby|\bpat\b|\bsam\b/i;
  for (const [t, keep] of [['Case manager is Pat Quillfeather. New deck', /Case manager.*New deck/], ['case manager is Pat Oakstead.1,600 SF tenant improvement', /1,600 SF tenant improvement/],
    ['Plan checker: Sam Oakstead. Addition 400 sf', /Plan checker.*Addition 400 sf/], ['Plan check engineer Pat Marrowby, new pool', /new pool/], ['New deck, plan reviewer PAT OAKSTEAD', /New deck, plan reviewer/],
    ['Case Manager: QUILLFEATHER, PAT. Remodel', /Remodel/], ['A.T.T.N. Sam Oakstead. New pool', /New pool/], ['ATTN Pat Quillfeather; new spa', /new spa/], ['Attn. Sam Oakstead. Carport', /Carport/], ['Per inspector Pat Oakstead, new beam', /new beam/]]) {
    const s = scrub(t); assert.ok(!NAMES.test(s), `${t} -> ${s}`); assert.match(s, keep, `${t} -> ${s}`);
  }
  for (const t of ['PLAN CHECK FEES FOR REBUILD', 'Plan check only, see permit 26016-1', 'Plan Check Submission', 'Inspector requested structural detail', 'Plan check Addition of patio cover', 'Electrical plan check Application No: 1']) assert.equal(scrub(t), t, t);
});

// ------------------------------------------------------------ QA round
const permitAt = (d, text, o = {}) => { const r = job(d, text, { id: o.id, contacts: o.contacts }); Object.assign(r, { source: o.source || r.source }); Object.assign(r.f, { stage: o.stage || 'issued', dateKind: o.stage === 'done' ? 'signed_off' : o.stage === 'plan' ? 'plan' : 'issued', ...(o.ownerBuilder ? { ownerBuilder: true } : {}) }); if (o.type) r.f.types = { ...r.f.types, permit_type: o.type }; if (o.sub) r.f.types = { ...r.f.types, permit_sub_type: o.sub, use_desc: 'Retail' }; return r; };

test('names: LA, LAX, LLC and Inc in their usual case; La as a word or a place stays', async () => {
  const { proper } = await import('../scripts/privacy.mjs');
  for (const [a, b] of [['SAFFRON GREENS LA LLC', 'Saffron Greens LA LLC'], ['Larkspur La Llc', 'Larkspur LA LLC'], ['LAX PELLBROOK SERVICES', 'LAX Pellbrook Services'], ['Wexmoor Llc', 'Wexmoor LLC'], ['WEXMOOR INC', 'Wexmoor Inc'], ['La Builders Inc', 'LA Builders Inc'], ['Saffron Grill La', 'Saffron Grill LA'], ['Pellbrook III', 'Pellbrook III']]) assert.equal(proper(a), b, a);
  for (const n of ['La Habra', 'La Canada', 'La Mirada', 'La Puente', 'La Verne', 'La Crescenta', 'La Brea']) { assert.equal(proper(`${n.toUpperCase()} POOLS`), `${n} Pools`); assert.equal(proper(`${n} Grill`), `${n} Grill`); }
  assert.equal(proper('Pellbrook Fitness La Brea, Inc.'), 'Pellbrook Fitness La Brea, Inc.'); assert.equal(proper('La Fernwhistle Restaurant Llc'), 'La Fernwhistle Restaurant LLC');
});

test('cities: one name per city, whatever the Assessor shortened', async () => {
  const { place } = await import('../scripts/address.mjs');
  for (const [a, b] of [['RNCHO PALOS VRDS', 'Rancho Palos Verdes'], ['LA CANAD-FLNTRDG', 'La Canada Flintridge'], ['LA CANADA FLT', 'La Canada Flintridge'], ['PALOS VERDES EST', 'Palos Verdes Estates'], ['PLS VRDS PNSL', 'Palos Verdes Peninsula'], ['PALOS VERDES PNSLA', 'Palos Verdes Peninsula'], ['LAKE L A', 'Lake Los Angeles'], ['MANHATTAN BCH', 'Manhattan Beach'], ['HACIENDA HGTS', 'Hacienda Heights'], ['HACIENDA HTS', 'Hacienda Heights'], ['ROWLAND HGHTS', 'Rowland Heights'], ['W HOLLYWOOD', 'West Hollywood'], ['CERRITOS/CA', 'Cerritos'], ['WHITTIE', 'Whittier'], ['RLLNG HLS EST', 'Rolling Hills Estates'], ['ELIZABETH LK', 'Elizabeth Lake'], ['MT WATERMAN', 'Mount Waterman'], ['MALIBU CALIF', 'Malibu'], ['LOS ANGELES CA', 'Los Angeles'], ['LA HABRA', 'La Habra'], ['SOUTH PASADENA', 'South Pasadena'], ['Long Beach', 'Long Beach']]) assert.equal(place(a), b, a);
  // Every city in a saved pull, when there is one, comes out with no short form left in it.
  const raw = (() => { try { return JSON.parse(readFileSync(join(ROOT, '.cache/leads.raw.json'), 'utf8')); } catch { return null; } })();
  if (raw) { const { cityName } = await import('../scripts/address.mjs'); for (const c of new Set(raw.leads.map((l) => l.city).filter(Boolean))) assert.ok(!/\b(Hgts|Hts|Hghts|Bch|Vrds|Rncho|Pnsla?|Lk|Mt|Flt|Flntrdg|Est|Es|Rllng|Hls|L A)\b|\/|Calif$|^W /.test(cityName(c)), cityName(c)); }
});

test('sale cautions only where the sale is part of why it is a lead', () => {
  const recent = all([sale('2026-11-01'), job('2026-12-01', 'New 300 sf wood deck at rear')]).leads[0];
  const old = all([{ ...sale('2026-11-01'), date: '2019-03-01', f: { ...sale('2019-03-01').f } }, job('2026-12-01', 'New 300 sf wood deck at rear')]).leads.find((l) => l.f.group === 'project');
  assert.ok(recent.f.cautions.includes('no_price')); assert.ok(old, 'a sale years ago makes a project lead'); assert.ok(!(old.f.cautions || []).includes('no_price') && !(old.f.cautions || []).includes('sale_only_date'));
});

test('a supplemental that adds a cover: the points and the line agree that the job has a builder', () => {
  const r = permitAt('2026-12-03', 'Supplemental to 26010-20000-00001 to revise scope to new covered patio', { source: 'la_submitted', stage: 'plan', id: '26010-20000-00002' });
  const l = all([r]).leads[0]; assert.ok(l, 'kept'); assert.equal(l.f.coverState, 'taken'); assert.ok(!l.f.coverPlan); assert.ok(l.why.some((w) => w.id === 'e_shade') && !l.why.some((w) => w.id === 'e_shade_plan'));
  const open = all([permitAt('2026-12-03', 'New attached patio cover 200 sf', { source: 'la_submitted', stage: 'plan', id: '26010-20000-00003' })]).leads[0]; assert.equal(open.f.coverState, 'plan'); assert.ok(open.f.coverPlan);
});

test('owner as builder on one permit, a company on another: each says which permit', () => {
  const l = all([permitAt('2026-12-01', 'Addition of 400 sf family room', { stage: 'done', ownerBuilder: true, id: '26016-1' }), permitAt('2026-12-05', 'New swimming pool and spa', { type: 'Swimming-Pool/Spa', id: '26047-2', contacts: [{ org: 'Glimmer Pools Inc', license: '123456', address: '1 Contractor Way, Van Nuys, CA' }] })]).leads[0];
  assert.equal(l.f.ownerBuilderOn, 'addition sign-off'); const c = l.contacts.find((x) => x.org); assert.equal(c.on, 'new pool or spa permit');
  assert.equal(c.address, '1 Contractor Way, Van Nuys, CA'); assert.equal(c.mailable, false, 'a street and city with no ZIP is no mailing address');
});

test('a chain\'s own construction arm on its own shop is a chain record', () => {
  const shop = (org, text) => permitAt('2026-12-05', text, { sub: 'Commercial', id: `26016-${org.length}`, contacts: [{ org }] });
  const r = all([shop('Larkspur Lobby Construction', 'Tenant improvement for Larkspur Lobby retail store, new storefront')]); assert.equal(r.leads.length, 0); assert.equal(r.dropped.chain.n, 1);
  assert.equal(all([shop('Wexmoor Construction Inc', 'Tenant improvement for Larkspur Lobby retail store, new storefront')]).leads.length, 1, 'a local builder on someone else\'s shop stays');
});

test('a unit that is only the house number again is no unit', async () => {
  const { splitUnit } = await import('../scripts/address.mjs'); const { tidy } = await import('../scripts/model.mjs');
  assert.deepEqual(splitUnit('11920 W Example Blvd 11920'), { street: '11920 W Example Blvd', unit: '' }); assert.deepEqual(splitUnit('11920 W Example Blvd 210'), { street: '11920 W Example Blvd', unit: '210' });
  const [r] = tidy([{ kind: 'business', address: '11920 W Example Blvd', city: 'W HOLLYWOOD', contacts: [{ org: 'Wexmoor Llc' }], title: 'Saffron Grill La', f: { unit: '11920' } }]);
  assert.deepEqual([r.f.unit, r.city, r.contacts[0].org, r.title], [undefined, 'West Hollywood', 'Wexmoor LLC', 'Saffron Grill LA']);
});

test('scoring labels say what they count', () => {
  const label = (id) => RULES.find((r) => r[0] === id)[2];
  assert.match(label('c_co'), /reason to write/); assert.match(label('c_phone'), /builder, pool or landscaping company/);
});

test('addresses: published as given, with a flag for whether a letter can be posted to them', async () => {
  const { mailable } = await import('../scripts/model.mjs'); const { noBuildingKind } = await import('../scripts/address.mjs');
  const l = all([permitAt('2026-12-05', 'New swimming pool and spa', { type: 'Swimming-Pool/Spa', stage: 'done', id: '26047-9', contacts: [{ org: 'Glimmer Pools Inc', license: '123456', address: '1 Contractor Way, Van Nuys, CA' }] })]);
  const c = l.leads[0].contacts.find((x) => x.org); assert.equal(c.address, '1 Contractor Way, Van Nuys, CA', 'an LA sign-off contractor keeps its address'); assert.equal(c.mailable, false, 'no ZIP, so not a mailing address');
  assert.equal(l.contractors[0].address, '1 Contractor Way, Van Nuys, CA'); assert.equal(l.contractors[0].mailable, false);
  assert.equal(l.leads[0].contacts[0].mailable, true, 'the home address is complete');
  for (const a of ['101 Example Ave, Los Angeles, CA 90001', '2 Mail St, Torrance 90504', '445 Pine Dr, Unit N100, Beverly Hills, CA 90210', 'PO Box 12, Anaheim, CA 92805']) assert.ok(mailable(a), a);
  for (const a of ['1 Contractor Way, Van Nuys, CA', '12 Main St', 'Van Nuys, CA 91406', '']) assert.ok(!mailable(a), a);
  for (const [a, b] of [['3570 E Example Blvd Office Building', '3570 E Example Blvd'], ['120 W Pine St Commercial Buildingcar Dealership', '120 W Pine St'], ['99 N Oak Ave Senior Residence', '99 N Oak Ave'], ['45 Building Way', '45 Building Way'], ['12 E School St', '12 E School St']]) assert.equal(noBuildingKind(a), b, a);
});

// ------------------------------------------------------------ final review
test('pool work on a pool that is there is not a new pool', () => {
  for (const t of ['Remodel (E) pool and spa to reduce size to 18 x 17', 'Remodel and reshape the (E) pool', 'Spa remodel. Relocate spa within pool shell and revise pool edge', 'Repair of (E) pool: new coping, retile, new ladder. NO change in pool size', 'ADD A 7 x 7 SPA TO (E) POOL']) { const c = read(t, 'pool'); assert.ok(c.tags.includes('poolwork') && !c.tags.includes('pool'), `${t}: ${c.tags}`); }
  for (const t of ['New swimming pool and spa', 'New 16 x 32 pool. Revise pool dimensions per plan']) assert.ok(read(t, 'pool').tags.includes('pool'), t);
});

test('a deck or patio being torn out is not a new one; fire features say so', async () => {
  const { LABEL } = await import('../scripts/permits.mjs');
  assert.ok(!read('Interior remodel (1,658 SF). Demolition of existing 220 SF laundry area and 257 SF patio.').tags.includes('outdoor_room'));
  assert.ok(!read('Remove 300 sf wood deck at rear').tags.includes('outdoor_room'));
  for (const t of ['(N) 300 sf deck. Demolish (E) 252 sf patio.', 'Remove existing 200 sf deck and build new 300 sf deck', 'New 300 sf wood deck at rear']) assert.ok(read(t).tags.includes('outdoor_room'), t);
  assert.ok(read('New outdoor fireplace and fire pit').tags.includes('outdoor_kitchen')); assert.equal(LABEL.outdoor_kitchen, 'Outdoor kitchen or fire feature');
});

test('a café that pours wine is dining, a bar is a bar', async () => {
  const { readPermit } = await import('../scripts/permits.mjs');
  const seg = (text) => readPermit('la_permits', { types: { permit_type: 'Bldg-Alter/Repair', permit_sub_type: 'Commercial', use_desc: '' }, text, stage: 'issued' }).segment;
  assert.equal(seg('Change of use from retail to coffee shop. Interior renovation for new coffee, wine and beer cafe'), 'dining');
  assert.equal(seg('Interior remodel of existing cocktail bar with new outdoor patio'), 'bar'); assert.equal(seg('New wine bar with patio seating'), 'bar');
});

test('one hotel is one lead: its bar and its decks, built by one company, come together', () => {
  const at = (id, text) => permitAt('2026-12-05', text, { sub: 'Commercial', id, contacts: [{ org: 'Wexmoor Construction Inc' }] });
  const r = all([at('BLD-1', 'Tenant improvement: renovate hotel exterior lanai and sun decks with new deck coating'), at('BLD-2', 'Tenant improvement: remodel existing lobby area, bar and restaurant')]);
  const biz = r.leads.filter((l) => l.kind === 'business'); assert.equal(biz.length, 1, JSON.stringify(r.dropped)); assert.equal(biz[0].f.permits.length, 2);
});

test('a company keeps the address it gave on any of its permits at the home', () => {
  const co = 'Wexmoor Pools Inc', box = 'P O Box 5501, Sampleton, CA 90000';
  // The address is only on a permit from before the sale: listed on the lead, not used for it.
  const r = all([sale('2026-11-15'), job('2026-12-01', 'New swimming pool and spa', { id: 'P-1', contacts: [{ org: co }] }), job('2026-11-02', 'Pool equipment and pool heater', { id: 'P-2', contacts: [{ org: co, address: box }] })]);
  assert.ok(r.leads[0].f.permits.some((p) => p.id === 'P-2'), 'the earlier permit is listed');
  const c = r.leads[0].contacts.find((x) => x.org === co); assert.ok(c, JSON.stringify(r.leads[0].contacts)); assert.equal(c.address, box); assert.equal(c.mailable, true);
});

test('a month-only permit is timed from the 1st of its month, never worse than a dated one of that age', async () => {
  const { RULES } = await import('../scripts/rules.mjs');
  const pts = (age) => RULES.filter(([id]) => /^t_m/.test(id)).filter((r) => r[4]({ kind: 'home', f: { group: 'project', dateKind: 'month', tags: ['pool'], tier: 1 }, age })).map((r) => r[3]);
  const day = (age) => RULES.filter(([id]) => /^t_p/.test(id)).filter((r) => r[4]({ kind: 'home', f: { group: 'project', dateKind: 'issued', tags: ['pool'], tier: 1 }, age })).map((r) => r[3]);
  for (const age of [3, 10, 17, 29, 45]) { const m = pts(age); assert.equal(m.length, 1, `age ${age}: ${m}`); if (age <= 30) assert.ok(m[0] >= Math.min(...day(age)) - 4 && m[0] <= Math.max(...day(14)), `age ${age}`); }
  assert.ok(pts(17)[0] > pts(45)[0]);
});

// The client asked for liquor licenses and restaurants to weigh the most among businesses.
test('businesses: liquor licenses first, then restaurants and bars, ahead of every other kind', () => {
  const lead = (segment, event, tags = []) => ({ kind: 'business', age: 5, address: '1 Example St', zip: '90001', contacts: [], f: { group: 'business', dateKind: 'issued', segment, event, tags, tier: 1 } });
  const pts = (l, g) => RULES.filter((r) => r[1] === g && r[4](l)).reduce((a, r) => a + r[3], 0), total = (l) => RULES.filter((r) => r[4](l)).reduce((a, r) => a + r[3], 0);
  const fresh = pts(lead('dining', 'abc_new'), 'Event'), passing = pts(lead('dining', 'abc_owner'), 'Event'), eat = pts(lead('dining', 'buildout', ['new_place']), 'Event');
  const others = ['store', 'care', 'hotel'].flatMap((s) => [lead(s, 'buildout', ['new_place']), lead(s, 'bizopen')]);
  assert.ok(fresh > eat && eat > passing, 'a new license leads, then a restaurant being fitted out, then a license changing hands');
  for (const o of others) { assert.ok(pts(o, 'Event') < passing, 'every other event is below all three'); for (const s of ['dining', 'bar']) for (const e of ['abc_new', 'abc_owner']) assert.ok(total(o) < total(lead(s, e))); }
  assert.equal(pts(lead('bar', 'x'), 'Fit'), pts(lead('dining', 'x'), 'Fit')); for (const s of ['store', 'care', 'hotel', 'other']) assert.ok(pts(lead(s, 'x'), 'Fit') < pts(lead('bar', 'x'), 'Fit'));
  for (const s of ['dining', 'store']) assert.equal(RULES.filter((r) => /^e_buildout/.test(r[0]) && r[4](lead(s, 'buildout', ['new_place']))).length, 1, 'one build-out rule at a time');
});

test('a filler ZIP of zeros is no ZIP', async () => {
  const { parse } = await import('../scripts/address.mjs');
  assert.equal(parse('100 Example Blvd, Santa Monica, CA 00000').zip, ''); assert.equal(parse('100 Example Blvd, Santa Monica, CA 90401').zip, '90401');
});
