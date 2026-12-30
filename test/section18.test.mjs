// LEAD-MODEL.md section 18 as tests. Every address and company is invented; the permit wording
// follows the way the cities write. Run: node --test test/section18.test.mjs
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { classify, readPermit } from '../scripts/permits.mjs';
import { assemble, DROP_TEXT } from '../scripts/model.mjs';
import { RULES } from '../scripts/rules.mjs';
import { ROOT } from './mock-apis.mjs';

const AS_OF = '2026-12-16', SERVICES = JSON.parse(readFileSync(join(ROOT, 'sources/services.json'), 'utf8'));
const read = (text, gate = 'alter', stage = 'issued', valuation = 0) => classify({ gate, text, stage, valuation });
const shop = (text, o = {}) => readPermit(o.source || 'la_permits', { types: o.types || { permit_type: o.type || 'Bldg-Alter/Repair', permit_sub_type: 'Commercial', use_desc: o.use || '' }, text, stage: o.stage || 'issued', fire: false, valuation: 0 });
const has = (c, tag, text) => assert.ok(c.tags.includes(tag), `${text} -> should carry ${tag}, has [${c.tags}] ${c.drop || ''}`);
const not = (c, tag, text) => assert.ok(!c.tags.includes(tag), `${text} -> should not carry ${tag}`);

// ---------------------------------------------------------------- one home, one or more permits
const AIN = '4000000018', ADDR = '1204 Example Terrace';
const parcel = (x = {}) => ({ ain: AIN, address: ADDR, unit: '', city: 'Los Angeles', zip: '90001', useCode: '0100', useType: 'Residential', condo: false, sqft: 1500, imp: 1e5, year: 1950, beds: 3, baths: 2, sale: '', exempt: false, roll: 2026, ...x });
const TYPES = { alter: 'Bldg-Alter/Repair', addition: 'Bldg-Addition', new: 'Bldg-New', pool: 'Swimming-Pool/Spa', demo: 'Bldg-Demolition' };
let serial = 0;
const permit = (date, text, o = {}) => {
  const stage = o.stage || 'issued', source = o.source || { issued: 'la_permits', done: 'la_cofo', plan: 'la_submitted' }[stage], pid = `${o.year || 26}0${o.gate === 'pool' ? 47 : 16}-10000-${String(++serial).padStart(5, '0')}`;
  return { source, id: pid, kind: 'permit', date, title: '', address: o.address || ADDR, city: 'Los Angeles', zip: '90001', lat: null, lon: null, links: [], contacts: o.org ? [{ org: o.org, phone: o.phone || '' }] : [],
    f: { pid, dateKind: { issued: 'issued', done: 'signed_off', plan: 'plan' }[stage], stage, issued: o.issued || '', types: { permit_type: TYPES[o.gate || 'alter'], permit_sub_type: '1 or 2 Family Dwelling', use_desc: o.cover ? 'Patio Cover' : '' }, text, fire: false, valuation: o.valuation || 0, county: 'Los Angeles County', ain: AIN, ...(o.owner ? { ownerBuilder: true } : {}) } };
};
const saleOf = (p) => ({ source: 'la_sales', id: `S${p.ain}`, kind: 'sale', date: p.sale, title: '', address: p.address, city: p.city, zip: p.zip, lat: null, lon: null, links: [], contacts: [], f: { dateKind: 'sale', ain: p.ain, county: 'Los Angeles County', parcel: p } });
function home(facts, ...permits) {
  const p = parcel(facts), recent = p.sale >= '2026-10-17', r = assemble([...(recent ? [saleOf(p)] : []), ...permits], { parcels: { [AIN]: p }, asOf: AS_OF, catalog: SERVICES });
  const l = r.leads[0]; return { ...(l ? { grade: l.grade, score: l.score, ids: l.why.map((w) => w.id), f: l.f, contacts: l.contacts, label: l.type } : { ids: [] }), n: r.leads.length, dropped: Object.keys(r.dropped), contractors: r.contractors };
}

test('1. weak work never adds points of its own: only the sale counts', () => {
  for (const [t, g] of [['Re-roof detached garage with Class A or B roof covering', 'alter'], ['Remodel (E) laundry room', 'alter'], ['Adding powder room within (E) floor plan', 'alter'], ['Bathroom remodel, tub to shower change-out', 'alter'], ['Interior remodel, non-structural', 'alter'],
    ['Replace (9) windows, same size & type', 'alter'], ['Window retrofit, (12) openings', 'alter'], ['REPLACE ALL WINDOWS AND DOOR WITH LIKE FOR LIKE WINDOW AND DOORS', 'alter'], ['Remove unpermitted addition and restore', 'alter'], ['DEMO ATTACHED GARAGE', 'alter'], ['Remodel kitchen, addition of storage closet', 'alter']]) assert.equal(read(t, g).tier, 3, t);
  const alone = home({ sale: '2026-11-20' }), roof = home({ sale: '2026-11-20' }, permit('2026-12-08', 'Re-roof detached garage, tear off'));
  assert.equal(roof.score, alone.score, 'a re-roof adds nothing to the sale'); assert.ok(!roof.ids.some((x) => /^t_p|e_outdoor|e_room|e_glass/.test(x)));
  assert.ok(home({ sale: '2012-03-01' }, permit('2026-12-08', 'Bathroom remodel')).dropped.includes('weak_permit'));
  for (const t of ["REPLACE (E) 8' WINDOW WITH (N) 12' SLIDING DOOR", 'Install (2) new bi-fold door systems at rear', 'INSTALL LARGER SLIDING GLASS DOOR', '(N) window opening at living room']) has(read(t), 'openings', t);
});

test('2. a house taken down to a piece of wall is left out, then returns as a new home', () => {
  for (const t of ["REMOVE (E) SFD EXCEPT 1'-0\" FOOTING AND WALL TO REMAIN, ADD 2-STORY", "MAJOR REMODEL TO (E) SFD. TO KEEP 1'-8\" OF WALL AND ADDITION", 'DEMO (E) SFD EXCEPT PORTION TO REMAIN', 'MAJOR REMODEL; REMOVE DWELLING EXCE', "Remodel SFD, only 24' 6\" exterior wall and foundation to remain"]) {
    assert.ok(read(t, 'addition').takenDown, t); assert.ok(home({ sale: '2026-11-20' }, permit('2026-12-08', t, { gate: 'addition' })).dropped.includes('taken_down'), t);
  }
  for (const t of ["Remove garage; keep 6' of wall", 'Interior remodel, keep all exterior walls', 'Remove non-bearing wall at kitchen']) assert.ok(!read(t).takenDown, t);
  const done = home({ sale: '2016-05-01' }, permit('2026-12-08', "MAJOR REMODEL TO (E) SFD. TO KEEP 1'-8\" OF WALL AND ADDITION", { gate: 'addition', stage: 'done' })); assert.ok(done.ids.includes('e_newhome'));
  const lot = home({ sale: '2025-06-01' }, permit('2026-12-08', 'NEW 2-STORY SINGLE FAMILY DWELLING WITH ATTACHED GARAGE', { gate: 'new', stage: 'done' }));
  assert.ok(lot.ids.includes('e_newlot') && lot.f.cautions.includes('maybe_builder') && lot.grade > 'A', 'a lot bought 18 months before: often a builder');
  assert.ok(home({ sale: '2026-11-20' }, permit('2026-12-08', 'Demolish a 1-story single-family dwelling and a 2-car detached garage', { gate: 'demo' })).dropped.includes('demolition'), 'the house is going: no lead, although it just sold');
  assert.equal(home({ sale: '2026-11-20' }, permit('2026-12-08', 'demo detached garage at SFD', { gate: 'demo' })).f.group, 'sold', 'only the garage is going: the sale stays');
});

test('2. two or more homes on one lot: kept only with an outdoor job, and lowered', () => {
  for (const t of ['New detached dwelling per SB 9', 'Two-unit development per GC 65852.21', 'NEW ADU PER 66323(a)(3)', 'CREATE DUPLEX FROM (E) SFD', 'New building with 2 ADUS', 'New 2-story ADU #2 at rear', 'Convert (E) SFD to duplex']) assert.ok(read(t, 'addition').units, t);
  for (const t of ['Re-roof (E) duplex', 'NEW ADU PER 66323(a)(1)', 'New ADU (2 BEDROOM, 1 BATH)', 'Convert existing duplex to single family dwelling']) assert.ok(!read(t, 'addition').units, t);
  assert.ok(home({ sale: '2026-08-20' }, permit('2026-12-08', 'Convert (E) SFD to duplex')).dropped.includes('rental_units'));
  const pool = home({ sale: '2026-08-20' }, permit('2026-12-08', 'New swimming pool and spa', { gate: 'pool' }), permit('2026-12-08', 'Convert (E) SFD to duplex')); assert.ok(pool.ids.includes('e_units') && pool.ids.includes('f_plex') && pool.f.cautions.includes('investor') && pool.grade > 'A');
});

test('2. a rebuild that empties the house: 25 off, and a note on the page', () => {
  const big = 'MAJOR REMODEL AND SECOND STORY ADDITION TO (E) SFD, NFPA-13D THROUGHOUT';
  assert.ok(read(big, 'addition').rebuild); assert.ok(!read('Addition of 200 sf bedroom, non-sprinklered', 'addition').rebuild); assert.ok(!read(big, 'addition', 'done').rebuild, 'signed off: they are back');
  const l = home({ sale: '2026-08-20' }, permit('2026-12-08', big, { gate: 'addition', valuation: 300000 })); assert.ok(l.ids.includes('e_rebuild') && l.ids.includes('t_other') && l.f.cautions.includes('empty_house') && l.grade >= 'C', `${l.grade}${l.score}`);
});

test('3. work on an old pool is not a new pool', () => {
  for (const t of ['Re-plaster existing swimming pool', 'REPLASTER POOL. RESHAPE STEPS', 'REVISE SPA REMODEL DETAIL', "NEW POOL ENCLOSURE 5' HIGH AND RELOCATE THE POOL EQUIPT.", 'CHANGE FENCE LOCATION FOR POOL', 'Remodel (E) pool, new tile and coping']) { const c = read(t, 'pool'); has(c, 'poolwork', t); not(c, 'pool', t); }
  // Final review: a reshape, a spa added or moved, or a smaller pool on a pool that is there is pool work, not a new pool.
  for (const t of ["REMODEL (E) POOL AND ADD A 7'x 7' SPA", "REMODEL THE (E) POOL: REDUCE THE SIZE TO 41' X 21'", 'RESHAPE (E) POOL']) { const c = read(t, 'pool'); has(c, 'poolwork', t); not(c, 'pool', t); }
  for (const t of ['New gunite pool and spa', 'REVISE POOL DIMENSIONS']) has(read(t, 'pool'), 'pool', t);
  const l = home({ sale: '2005-01-01', useCode: '0101' }, permit('2026-12-08', 'Re-plaster existing swimming pool', { gate: 'pool' })); assert.ok(l.ids.includes('e_poolwork') && l.ids.includes('f_pool') && l.grade > 'A');
});

test('4. a patio cover: built is dropped, taken is last, planned or owner-built is a lead', () => {
  const text = 'New 12 x 20 attached aluminum patio cover';
  assert.ok(home({ sale: '2010-01-01' }, permit('2026-12-08', text, { stage: 'done', cover: true })).dropped.includes('cover_built'));
  const taken = home({ sale: '2010-01-01' }, permit('2026-12-08', text, { org: 'Example Ridge Construction Inc', phone: '(714) 202-0123' })), own = home({ sale: '2010-01-01' }, permit('2026-12-08', text, { owner: true })), plan = home({ sale: '2010-01-01' }, permit('2026-12-08', text, { stage: 'plan' }));
  assert.ok(taken.ids.includes('e_shade') && taken.grade === 'D' && taken.contractors.length === 0, 'the builder of the cover is shown on the lead, never on the call list');
  assert.ok(own.ids.includes('e_shade_ob') && plan.ids.includes('e_shade_plan')); for (const l of [taken, own, plan]) assert.ok(!l.ids.includes('e_outdoor'), 'a cover never earns the new-deck points');
  const open = home({ sale: '2010-01-01' }, permit('2026-12-08', 'New 12 x 20 attached open trellis')); assert.ok(open.ids.includes('e_shade_open') && !open.f.cautions.includes('cover_in')); assert.equal(open.f.services[0].id, 'slide-wire-patio-covers');
});

test('4. a cover inside a larger job is a point against; a cover coming down is a point for', () => {
  const both = home({ sale: '2010-01-01', sqft: 3600 }, permit('2026-12-08', 'New swimming pool and spa', { gate: 'pool' }), permit('2026-12-08', 'New detached patio cover'));
  assert.ok(both.ids.includes('e_outdoor') && both.ids.includes('e_cover_in') && both.grade > 'A');
  assert.ok(!both.f.services.some((s) => /patio-cover|pergola/.test(s.id)), `no second cover is offered: ${both.f.services.map((s) => s.id)}`);
  const trellis = home({ sale: '2010-01-01' }, permit('2026-12-08', 'New swimming pool and spa', { gate: 'pool' }), permit('2026-12-08', 'New detached trellis')); assert.ok(!trellis.ids.includes('e_cover_in'));
  for (const t of ['Remove existing patio cover', 'Demo (E) patio cover at rear']) has(read(t), 'cover_removed', t);
  for (const t of ["REMOVE (E) PATIO COVER AT REAR AND ADD 11' X 60' SOLID ROO", 'Remove and replace (E) patio cover', 'Remove patio cover from approved plans']) not(read(t), 'cover_removed', t);
  assert.ok(home({ sale: '2010-01-01' }, permit('2026-12-08', "REMOVE (E) ATTACHED PATIO COVER AT REAR AND ADD 11' X 60' SOLID ROO", { stage: 'done' })).dropped.includes('cover_built'));
});

test('a deck or patio is new open space, not a repair, a cover, a landing or an enclosure', () => {
  for (const t of ['(N) DECK AT REAR OF SFD', 'BUILT NEW PATIO AT 523 SQ/FT', 'REMOVE AND REPLACE (E) 460 SQFT WOOD DECK', 'New 300 sf roof deck']) has(read(t), 'outdoor_room', t);
  for (const t of ['New patio cover 200 sf', 'New covered porch at entry', 'Replace deck railing', 'New waterproofing system to existing 520 sqft roof deck', 'New 17 sq ft balcony', 'ENCLOSURE OF (E) 135 SQ. FT. BALCONY', 'DEMOLITION OF COVERED BBQ AREA AND SHEDS']) { const c = read(t); not(c, 'outdoor_room', t); not(c, 'outdoor_kitchen', t); }
});

test('5. a garage turned into a home: only when signed off, for what it leaves behind', () => {
  const going = home({ sale: '2010-01-01' }, permit('2026-12-08', 'Convert (E) detached garage to ADU')), done = home({ sale: '2010-01-01' }, permit('2026-12-08', 'Convert (E) detached garage to ADU', { stage: 'done' }));
  assert.ok(going.dropped.includes('weak_permit')); assert.ok(done.ids.includes('e_adu') && done.ids.includes('t_other') && done.grade > 'A'); assert.deepEqual(done.f.services.map((s) => s.id).slice(0, 2), ['carports', 'canvas-window-or-door-awnings']);
});

test('6. business work with no sun on it is left out', () => {
  for (const [t, why] of [['LAX Design for concession storefront in Terminal 4', 'no_street_front'], ['Tenant improvement for new storefront at basement level', 'no_street_front'], ['Tenant build out located in Westfield mall', 'no_street_front'], ['Install coffee kiosk within the medical center', 'no_street_front'], ['New hair salon on the 2nd floor, tenant improvement', 'no_street_front'],
    ['Change of use from retail to bank', 'office_work'], ['Change of use from restaurant to office', 'office_work'], ['Change of use from retail to warehouse', 'office_work'], ['Install shelving and racking at (E) store', 'office_work'], ['Install clearance bar at driveway', 'office_work'], ['New grease interceptor at (E) restaurant, parking restripe', 'office_work'],
    ['New canopy over fuel dispensers', 'office_work'], ['New canopy at pay station', 'office_work'], ['New City library branch', 'government']]) assert.equal(shop(t).drop, why, `${t} -> ${shop(t).drop}`);
  for (const [t, seg] of [['Change of use from retail to restaurant', 'dining'], ['New Café (B) in vacant tenant space', 'dining'], ['Change of use from warehouse to pet shop', 'store'], ['New juice bar, tenant improvement, strip mall', 'bar'], ['New hair salon in Suite 101, tenant improvement', 'store']]) { const c = shop(t); assert.equal(c.drop, null, `${t} -> ${c.drop}`); assert.equal(c.segment, seg, t); }
  assert.equal(shop('DLR attraction queue canopy', { source: 'anaheim_permits', types: { casenumber: 'BLD', comres: 'Commercial', typeofwork: 'Miscellaneous' } }).drop, 'resort_work');
});

test('6. a new place, work on a front, and inside work are three different leads', () => {
  has(shop('Change of use from retail to restaurant'), 'new_place', 'change of use'); has(shop('Retail build-out within a fully-demised tenant space, new store'), 'new_place', 'fully-demised');
  for (const t of ['New demising wall at (E) retail', 'Remodel (E) restaurant restrooms', 'Replace ceiling grid over sales floor at (E) store']) not(shop(t), 'new_place', t);
  assert.ok(shop('New storefront at (E) retail').front && !shop('Remodel (E) store, no change to storefront').front && !shop('Install antennas behind facade screen at (E) retail').front);
  const c = shop('(4) AWNINGS AT STOREFRONT'); assert.ok(c.shadeJob && !c.front); assert.equal(shop('(4) AWNINGS AT STOREFRONT', { stage: 'done' }).drop, 'cover_built');
});

test('7. an addition on a home owned for years is never an A', () => {
  const l = home({ sale: '1988-04-01', useCode: '0101', exempt: true, sqft: 4200 }, permit('2026-12-14', 'Addition and remodel of (E) SFD, family room 400 sf', { gate: 'addition', stage: 'done', valuation: 250000 }));
  assert.deepEqual([l.grade, l.score], ['B', 74]); assert.ok(l.ids.includes('t_other') && !l.ids.includes('t_p7'));
});

test('8. a duplex or a pair of units is not a new home', () => {
  for (const t of ['New 3-story Duplex (front)', 'NEW 2-STORY DUPLEX WITH ATTACHED GARAGES']) { const c = read(t, 'new', 'done'); assert.ok(c.units, t); not(c, 'newhome', t); assert.ok(home({ sale: '2012-01-01' }, permit('2026-12-08', t, { gate: 'new', stage: 'done' })).dropped.includes('rental_units'), t); }
  has(read('NEW 2-STORY SINGLE FAMILY DWELLING', 'new', 'done'), 'newhome', 'house');
  for (const t of ['New SFD, small lot subdivision unit 3', 'New SFD per SB 1123']) assert.equal(read(t, 'new', 'done').drop, 'builder_stock', t);
});

test('fires: a wildfire and an ordinary house fire are both left out', () => {
  for (const t of ['Repair fire damaged kitchen', 'Fire damage repair, replace roof framing', 'Rebuild SFD destroyed, like-for-like', 'WILDFIRE damage repair', 'Repair damage due to house fire']) assert.equal(read(t).drop, 'fire_rebuild', t);
  for (const t of ['Replace windows, like for like', 'Install fire sprinklers', 'New fire pit at rear yard', 'Repairs due to fire department notice']) assert.notEqual(read(t).drop, 'fire_rebuild', t);
});

test('a sign-off years after the permit is a file being closed, not a new pool', () => {
  const pool = (year, facts = {}) => home({ sale: '2010-01-01', sqft: 3600, exempt: true, ...facts }, permit('2026-12-08', 'New swimming pool and spa', { gate: 'pool', stage: 'done', year }));
  assert.ok(pool(21).dropped.includes('old_case'), 'a number from five years back'); assert.ok(pool(13).dropped.includes('old_case'));
  const there = pool(23, { useCode: '0101' }); assert.ok(there.ids.includes('e_outdoor_old') && there.ids.includes('t_other') && !there.ids.includes('e_done') && there.f.cautions.includes('old_job') && there.grade > 'A', 'the roll already has the pool');
  const fresh = pool(23); assert.ok(fresh.ids.includes('e_outdoor') && fresh.grade === 'A', 'the roll has no pool yet'); assert.ok(pool(25, { useCode: '0101' }).ids.includes('e_outdoor'));
  const house = (facts) => home({ sale: '2001-01-01', ...facts }, permit('2026-12-08', 'New SFD with attached garage', { gate: 'new', stage: 'done', year: 19 })); assert.ok(house({ year: 1950 }).ids.includes('e_newhome')); assert.ok(house({ year: 2019 }).dropped.includes('old_case'), 'lived in for years');
});

test('Orange County: the facts nobody publishes there count as average, not as zero', () => {
  const r = assemble([{ source: 'anaheim_permits', id: 'BLD2026-00001', kind: 'permit', date: '2026-12-10', title: '', address: '2210 Example Grove', city: 'Anaheim', zip: '92801', lat: null, lon: null, links: [], contacts: [], f: { pid: 'BLD2026-00001', dateKind: 'issued', stage: 'issued', issued: '', types: { casenumber: 'SWI', comres: 'Residential - Single Family', typeofwork: 'New Pool' }, text: 'New swimming pool and spa', fire: false, valuation: 0, county: 'Orange County', ain: '' } }], { parcels: {}, asOf: AS_OF, catalog: SERVICES });
  const l = r.leads[0]; assert.ok(l.why.some((w) => w.id === 'f_oc' && w.pts === 6)); assert.equal(l.grade, 'A');
});

test('a deck that comes with an ADU still being built waits for the ADU', () => {
  const adu = home({ sale: '2010-01-01' }, permit('2026-12-14', 'New 2-story detached ADU with 200 sf roof deck', { gate: 'addition' })); assert.ok(adu.ids.includes('e_adu_deck') && adu.ids.includes('t_other') && !adu.ids.includes('e_outdoor') && adu.grade > 'A');
  assert.ok(home({ sale: '2010-01-01' }, permit('2026-12-08', 'New 2-story detached ADU with 200 sf roof deck', { gate: 'addition', stage: 'done' })).ids.includes('e_outdoor'), 'signed off: the deck is there');
  assert.ok(home({ sale: '2010-01-01' }, permit('2026-12-08', 'New swimming pool and spa', { gate: 'pool' }), permit('2026-12-08', 'New detached ADU with 200 sf deck', { gate: 'addition' })).ids.includes('e_outdoor'), 'the pool stands on its own');
  not(read('New 65 sq ft balcony at primary bedroom'), 'outdoor_room', '65 sq ft'); has(read('New 130 sq ft balcony at primary bedroom'), 'outdoor_room', '130 sq ft');
});

test('a job the seller started and the buyer got: a new owner, not an old one', () => {
  const pool = home({ sale: '2026-07-08' }, permit('2026-12-08', 'New swimming pool and spa', { gate: 'pool', stage: 'done', issued: '2026-03-01' }));
  assert.equal(pool.f.group, 'owner_project'); assert.ok(pool.ids.includes('e_owner6') && pool.ids.includes('e_outdoor') && pool.f.cautions.includes('before_sale')); assert.equal(pool.f.permits[0].sellerJob, true);
  const roof = home({ sale: '2026-07-08' }, permit('2026-12-08', 'Re-roof', { stage: 'done', issued: '2026-03-01' })); assert.equal(roof.n, 0, 'a seller\'s roof says nothing about the buyer');
});

test('whose patio cover it is decides whether it counts against the lead', () => {
  const cover = 'New 12 x 20 attached aluminum patio cover', pool = () => permit('2026-12-08', 'New swimming pool and spa', { gate: 'pool' }), old = { sale: '2010-01-01' };
  assert.ok(home(old, pool(), permit('2026-12-08', cover, { org: 'Example Ridge Construction Inc' })).ids.includes('e_cover_in'), 'someone has the job');
  assert.ok(!home(old, pool(), permit('2026-12-08', cover, { stage: 'plan' })).ids.includes('e_cover_in'), 'plans, no builder named'); assert.ok(!home(old, pool(), permit('2026-12-08', cover, { owner: true })).ids.includes('e_cover_in'), 'the owner is the builder');
  const sold = home({ sale: '2026-11-20', useCode: '0101', sqft: 3600 }, permit('2026-11-16', cover, { stage: 'done', issued: '2026-06-01', cover: true })); assert.equal(sold.f.group, 'sold'); assert.ok(sold.ids.includes('e_cover_in') && sold.grade > 'A', 'the seller put one up just before the sale');
});

test('plans that name a new cover stay, whatever else is in them: no builder has the job yet', () => {
  const old = { sale: '2010-01-01' }, plan = (t) => home(old, permit('2026-12-08', t, { gate: 'addition', stage: 'plan' }));
  const room = plan('ADDITION TO (E) SFD FOR NEW FAMILY ROOM AND NEW PATIO COVER'); assert.ok(room.ids.includes('e_shade_plan') && room.ids.includes('t_other') && !room.ids.includes('e_plan') && room.f.coverPlan); assert.equal(room.f.plan, 'cover_plan');
  assert.ok(plan('ADDITION TO (E) SFD FOR NEW FAMILY ROOM').dropped.includes('plan_early'));
  for (const t of ['INT REMODEL OF (E) SFD, COVERED PATIO TO ENCLOSE', 'TWO-STORY ADDITION TO THE (E) ONE-STORY SINGLE FAMILY DWELLING WITH AN ATTACHED TWO-CAR GARAGE AND PATIO COVER']) assert.ok(plan(t).dropped.includes('plan_early'), t);
  assert.ok(home(old, permit('2026-12-08', 'LEGALIZATION OF EXISTING 495 S.F. DETACHED COVERED PATIO', { stage: 'plan' })).dropped.includes('cover_built'), 'it is standing already');
  const both = home(old, permit('2026-12-08', 'Addition of 400 sf family room', { gate: 'addition' }), permit('2026-12-08', 'New 12 x 20 attached patio cover', { stage: 'plan' })); assert.ok(both.ids.includes('e_shade_plan') && !both.ids.includes('e_cover_in'));
  const taken = home(old, permit('2026-12-08', 'Addition of 400 sf family room and new patio cover', { gate: 'addition' })); assert.ok(taken.ids.includes('e_cover_in') && !taken.ids.includes('e_shade_plan'), 'once the permit is issued a builder has it');
});

test('the wording "patio cover addition" is a cover job; a room with a cover is not', () => {
  for (const t of ['ATTACHED PATIO COVER ADDITION TO EXISTING SINGLE FAMILY DWELLING', 'NEW TRELLIS ADDITION TO EXISTING SFD', 'ADDITION OF AN ALUMINUM PATIO COVER TO (E) SFD', 'ADDITION OF AN ALUMINUM PATIO COVER TO THE (E) DETACHED ADU', 'Ground floor addition for (N) attached trellis to (E) 2-story S']) assert.ok(read(t, 'addition', 'plan').shadeJob, t);
  for (const t of ['Ground floor and trellis addition to (E) SFD', 'Addition of 400 sf family room with new trellis at rear']) { const c = read(t, 'addition'); assert.ok(!c.shadeJob, t); has(c, 'trellis_in_scope', t); not(c, 'covered_in_scope', t); }
  for (const t of ['Addition of 400 sf family room with new covered patio', 'MAJOR ADDITION, REMODEL AND COVERED PATIO ADDITION TO (E) SFD']) { const c = read(t, 'addition'); assert.ok(!c.shadeJob, t); has(c, 'covered_in_scope', t); not(c, 'trellis_in_scope', t); }
});

// ---------------------------------------------------------------- businesses
const reg = (title, o = {}) => ({ source: o.source || 'la_newbiz', id: o.id || `R${++serial}`, kind: 'business', date: '2026-12-08', title, address: o.address || '3301 Example Blvd', city: 'Los Angeles', zip: o.zip || '90001', lat: null, lon: null, links: [], contacts: o.org ? [{ role: 'Registered owner', org: o.org }] : [], f: { dateKind: 'started', unit: o.unit || '', county: 'Los Angeles County', naics: o.naics || '722511', naicsLabel: '', hidden: false, tradeName: !!o.trade, home: false } });
const abc = (title, o = {}) => ({ ...reg(title, o), source: 'abc', f: { dateKind: 'applied', unit: o.unit || '', county: 'Los Angeles County', abcType: '47', licenseLabel: 'On-Sale General - Eating Place', abcSegment: 'dining', action: 'ORI', actionKind: 'new', tradeName: true, dba: true, hidden: false } });
const run = (...records) => assemble(records, { parcels: {}, asOf: AS_OF, catalog: SERVICES });

test('businesses: malls, chains, upper floors, other trades, bakeries', () => {
  const sign = { ...permit('2026-12-01', 'Install (1) interior mall sign', { address: '8800 Example Canyon Blvd' }) }; sign.f.types.permit_sub_type = 'Commercial'; sign.f.ain = '';
  const inMall = run(sign, reg('Glimmer Tea House LLC', { address: '8800 N Example Canyon Blvd', unit: '41' })); assert.equal(inMall.leads.length, 0); assert.ok(inMall.dropped.no_street_front);
  assert.ok(run(reg('Fernwhistle Noodles LLC', { address: '14100 Example Dr', unit: 'FC1' })).dropped.no_street_front, 'a food court unit');
  const four = run(...['101', '202', '303', '404'].map((n) => abc('Wexmoor Grill', { address: `${n} Example Ave`, org: 'Wexmoor Restaurants Inc' }))); assert.equal(four.leads.length, 0); assert.equal(four.dropped.chain.n, 4);
  const up = run(reg('Larkspur Beauty Studio LLC', { naics: '812112', unit: '1040' })); assert.ok(up.leads[0].why.some((w) => w.id === 'f_upstairs' && w.pts === -15)); assert.ok(!run(reg('Larkspur Beauty Studio LLC', { naics: '812112', unit: '101' })).leads[0].why.some((w) => w.id === 'f_upstairs'));
  assert.ok(run(reg('Wexmoor Plumbing Supply LLC', { naics: '444180' })).dropped.not_storefront_type); assert.equal(run(reg('Marrowby Bakery LLC', { naics: '311811' })).leads[0].f.segment, 'dining');
});

test('businesses: a shop name that could be a person is not shown', () => {
  assert.ok(run(reg('Quillfeather Oakstead', { naics: '458110', trade: true })).dropped.person_name); assert.equal(run(reg('Quillfeather Boutique', { naics: '458110', trade: true })).leads.length, 1);
  assert.equal(run(reg('Velvet Fern Salon (Quillfeather Oakstead)', { naics: '812112', trade: true, org: 'Wexmoor Partners LLC' })).leads[0].title, 'Velvet Fern Salon');
});

test('a business cover: plans are a lead, a job someone has is not', () => {
  const job = (stage, text, o = {}) => { const p = permit('2026-12-10', text, { stage, address: '5100 Example St', ...o }); p.f.types.permit_sub_type = 'Commercial'; p.f.ain = ''; return run(p); };
  const plan = job('plan', '(N) pergola for outdoor dining at (E) restaurant'), issued = job('issued', '(4) new awnings at storefront', { org: 'Example Ridge Construction Inc', phone: '(714) 202-0123' });
  assert.ok(plan.leads[0].why.some((w) => w.id === 'e_shade_plan')); assert.ok(issued.leads[0].why.some((w) => w.id === 'e_shade') && !issued.leads[0].why.some((w) => w.id === 'f_front')); assert.equal(issued.contractors.length, 0);
  assert.ok(job('done', '(4) new awnings at storefront').dropped.cover_built);
});

test('no rule carries a lead to A alone, and every reason has its sentence', () => {
  assert.ok(Math.max(...RULES.map((r) => r[3])) <= 32, 'no single fact makes a grade'); for (const why of ['taken_down', 'cover_built', 'no_street_front', 'chain']) assert.ok(DROP_TEXT[why], why);
  for (const r of RULES) assert.ok(/^[A-Z]/.test(r[2]) && !/[\u2013\u2014]/.test(r[2]), r[2]);
});
