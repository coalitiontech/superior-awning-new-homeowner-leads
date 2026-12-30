// Points, grades, and which of the client's services to offer. Change a number here, then run
// "node scripts/collect.mjs --rescore": no fetching.
//
// Labels are read by salespeople and shown on the Scoring tab. Where rules sit in a set (timing,
// one owner rule, one project rule, one property rule, one budget rule) the tests keep them apart.

const tag = (l, ...t) => l.f.tier < 3 && (l.f.tags || []).some((x) => t.includes(x));
const home = (l) => l.kind === 'home', biz = (l) => l.kind === 'business';
const kind = (l, ...k) => k.includes(l.f.dateKind), DAY = ['issued', 'signed_off', 'applied', 'started', 'plan'];
const partner = (l) => (l.contacts || []).filter((c) => c.partner);
const event = (l, e) => biz(l) && l.f.event === e;
// Liquor licenses and restaurants carry the most points among businesses, as the client asked.
const eats = (l) => ['dining', 'bar'].includes(l.f.segment) || tag(l, 'outdoor_dining');

// shade: a cover is the whole job. Open to us: plans with no builder named (the cover may be one part of
// the job), or the owner as builder.
const shade = (l) => !!l.f.shadeJob, coverPlan = (l) => (shade(l) ? l.f.stage === 'plan' : home(l) && !!l.f.coverPlan) && !(l.f.tags || []).includes('supplemental'), coverOwn = (l) => shade(l) && !coverPlan(l) && !!l.f.ownerBuilder;
const coverOpen = (l) => shade(l) && !coverPlan(l) && !coverOwn(l) && !!l.f.openCover, coverTaken = (l) => shade(l) && !coverPlan(l) && !coverOwn(l) && !l.f.openCover;
const outdoor = (l) => home(l) && !shade(l) && tag(l, 'pool', 'outdoor_room', 'outdoor_kitchen');
const gone = (l) => home(l) && !shade(l) && tag(l, 'cover_removed');
const newHome = (l) => home(l) && tag(l, 'newhome') && l.f.stage === 'done';
// A lot that sold 6 to 36 months before the new home on it was finished: often a builder.
const newLot = (l) => newHome(l) && l.f.daysSaleToPermit > 182 && l.f.daysSaleToPermit <= 1096;
const room = (l) => home(l) && !shade(l) && tag(l, 'addition', 'patio_enclosed'), glass = (l) => home(l) && tag(l, 'openings');
const gap = (l, a, b) => home(l) && l.f.group !== 'sold' && l.f.daysSaleToPermit != null && l.f.daysSaleToPermit >= a && l.f.daysSaleToPermit <= b && !newLot(l);

// Is the permit itself a reason to write now? Yes for new open space, a cover that is gone, new
// glass, a new home, or a cover nobody has been hired for. A roof, a bathroom, an extension or a
// cover someone else is building is not: there the sale is the reason, or nothing is.
const ours = (l) => biz(l) || (!l.f.rebuild && !l.f.oldJob && !l.f.aduDeck && (outdoor(l) || gone(l) || newHome(l) || glass(l) || (shade(l) && coverPlan(l)) || coverOwn(l)));
const soldIn = (l, a, b) => home(l) && (l.f.group === 'sold' || !ours(l)) && l.f.saleAge != null && l.f.saleAge >= a && l.f.saleAge <= b;
// One main event for each home with a permit, the strongest first.
const first = (l) => (newLot(l) ? 'newlot' : outdoor(l) ? (l.f.oldJob ? 'outdoorold' : l.f.aduDeck ? 'adudeck' : 'outdoor') : newHome(l) ? 'newhome' : gone(l) ? 'gone' : coverPlan(l) ? 'plan' : coverOwn(l) ? 'own' : coverOpen(l) ? 'open' : coverTaken(l) ? 'taken'
  : glass(l) ? 'glass' : room(l) ? (l.f.stage === 'done' ? 'room' : 'roomstart') : tag(l, 'poolwork') ? 'poolwork' : tag(l, 'adu') && l.f.stage === 'done' ? 'adu' : tag(l, 'exterior', 'major') ? 'face' : '');
const main = (l, k) => (home(l) ? l.f.group !== 'sold' && first(l) === k : false);

// [id, group, label, points, test(lead)]
export const RULES = [
  ['t_p7', 'Timing', 'Permit, sign-off or filing in the last 7 days', 25, (l) => ours(l) && kind(l, ...DAY) && l.age <= 7],
  ['t_p14', 'Timing', 'Permit, sign-off or filing 8 to 14 days ago', 21, (l) => ours(l) && kind(l, ...DAY) && l.age > 7 && l.age <= 14],
  ['t_p30', 'Timing', 'Permit, sign-off or filing 15 to 30 days ago', 16, (l) => ours(l) && kind(l, ...DAY) && l.age > 14],
  ['t_s45', 'Timing', 'Sold in the last 45 days, as new as the Assessor posts', 23, (l) => soldIn(l, 0, 45)],
  ['t_s60', 'Timing', 'Sold 46 to 60 days ago', 16, (l) => soldIn(l, 46, 60)],
  // The city gives a month only. Timing counts from the 1st of that month, the earliest day it can be,
  // so a permit from this month never scores below a dated permit of the same age and never above one.
  ['t_m14', 'Timing', 'Issued in a month that began no more than 14 days ago; the city gives no day', 21, (l) => ours(l) && kind(l, 'month') && l.age <= 14],
  ['t_m30', 'Timing', 'Issued in a month that began 15 to 30 days ago; the city gives no day', 16, (l) => ours(l) && kind(l, 'month') && l.age > 14 && l.age <= 30],
  ['t_month', 'Timing', 'Issued in a month that began more than 30 days ago; the city gives no day', 14, (l) => ours(l) && kind(l, 'month') && l.age > 30],
  ['t_activity', 'Timing', 'Last activity in the last 30 days; the city gives no issue date', 12, (l) => ours(l) && kind(l, 'activity')],
  ['t_other', 'Timing', 'A recent permit, but for work that gives no reason of its own for shade', 12, (l) => home(l) && l.f.group !== 'sold' && !ours(l) && !soldIn(l, 0, 60)],

  ['e_sold', 'Event', 'Sale date in the last 60 days', 22, (l) => l.f.group === 'sold'],
  ['e_owner6', 'Event', 'Permit or sign-off within 6 months after a sale', 22, (l) => gap(l, 0, 182)],
  ['e_owner12', 'Event', 'Permit or sign-off 6 to 12 months after a sale', 16, (l) => gap(l, 183, 365)],
  ['e_owner24', 'Event', 'Permit or sign-off 1 to 2 years after a sale', 8, (l) => gap(l, 366, 730)],
  ['e_outdoor', 'Event', 'New pool, spa, deck, patio or outdoor kitchen', 30, (l) => main(l, 'outdoor')],
  ['e_outdoor_old', 'Event', 'A pool, deck or patio signed off long after its permit, so it may not be new', 18, (l) => main(l, 'outdoorold')],
  ['e_adu_deck', 'Event', 'A deck or balcony that comes with an ADU still being built', 14, (l) => main(l, 'adudeck')],
  ['e_gone', 'Event', 'The old patio cover is coming down and nothing replaces it', 22, (l) => main(l, 'gone')],
  ['e_newhome', 'Event', 'New home signed off', 25, (l) => main(l, 'newhome')],
  ['e_newlot', 'Event', 'New home signed off on a lot sold 6 to 36 months before', 10, (l) => main(l, 'newlot')],
  ['e_shade_plan', 'Event', 'A patio cover or awning is in plans just filed, and no builder is named yet', 18, (l) => (home(l) ? main(l, 'plan') : coverPlan(l))],
  ['e_shade_ob', 'Event', 'Patio cover permit with the owner as builder', 16, (l) => (home(l) ? main(l, 'own') : coverOwn(l))],
  ['e_shade_open', 'Event', 'An open trellis or pergola is being built; it still lets the sun in', 6, (l) => (home(l) ? main(l, 'open') : coverOpen(l))],
  ['e_shade', 'Event', 'Someone else already has the patio cover job', -6, (l) => (home(l) ? main(l, 'taken') : coverTaken(l))],
  ['e_glass', 'Event', 'New or wider glass doors or windows', 10, (l) => main(l, 'glass')],
  ['e_room', 'Event', 'Addition or enclosed patio, signed off', 10, (l) => main(l, 'room')],
  ['e_room_start', 'Event', 'Addition or enclosed patio, work not finished', 6, (l) => main(l, 'roomstart')],
  ['e_adu', 'Event', 'ADU or garage conversion signed off', 8, (l) => main(l, 'adu')],
  ['e_poolwork', 'Event', 'Work on an existing pool, or a change to a pool permit', 8, (l) => main(l, 'poolwork')],
  ['e_face', 'Event', 'New exterior finish or whole-house remodel', 8, (l) => main(l, 'face')],
  ['e_done', 'Event', 'Work signed off, so the crew has left', 6, (l) => home(l) && l.f.group !== 'sold' && l.f.stage === 'done' && !l.f.oldJob && ['outdoor', 'gone', 'room', 'adu', 'poolwork'].includes(first(l))],
  ['e_plan', 'Event', 'Still in plan check', -6, (l) => l.f.stage === 'plan' && !shade(l) && !coverPlan(l)],
  ['e_cover_in', 'Event', 'A new patio cover is going up here already, or has just gone up', -18, (l) => !!l.f.coverHere],
  ['e_rebuild', 'Event', 'A rebuild this size leaves the house empty for months', -25, (l) => home(l) && !!l.f.rebuild],
  ['e_units', 'Event', 'Two or more homes are being made on this lot, so the owner may be an investor', -20, (l) => home(l) && !!l.f.units],
  ['e_abc_new', 'Event', 'New liquor license at this address', 32, (l) => event(l, 'abc_new')],
  ['e_buildout', 'Event', 'New restaurant or bar being fitted out, or outdoor dining in the plans', 24, (l) => event(l, 'buildout') && tag(l, 'new_place', 'outdoor_dining') && eats(l)],
  ['e_buildout_shop', 'Event', 'New shop, hotel or other business being fitted out', 16, (l) => event(l, 'buildout') && tag(l, 'new_place', 'outdoor_dining') && !eats(l)],
  ['e_front', 'Event', 'Work on the front of a place already open', 14, (l) => event(l, 'buildout') && !tag(l, 'new_place', 'outdoor_dining') && !!l.f.front],
  ['e_inside', 'Event', 'Inside work at a place already open', 6, (l) => event(l, 'buildout') && !tag(l, 'new_place', 'outdoor_dining') && !l.f.front],
  ['e_abc_owner', 'Event', 'Liquor license changing hands', 22, (l) => event(l, 'abc_owner')],
  ['e_bizopen', 'Event', 'New business location registered', 15, (l) => event(l, 'bizopen')],
  ['e_abc_other', 'Event', 'Other license filing', 5, (l) => event(l, 'abc_other')],
  ['e_two', 'Event', 'Two separate records at this address', 8, (l) => biz(l) && l.f.twoRecords],

  ['f_house', 'Fit', 'Single-family house', 15, (l) => l.f.propType === 'house'],
  ['f_townhome', 'Fit', 'Townhome, mobile home, or home type not confirmed', 9, (l) => ['townhome', 'mobile', 'unconfirmed'].includes(l.f.propType)],
  ['f_unknown', 'Fit', 'Home type not stated by the source', 12, (l) => l.f.propType === 'unknown'],
  ['f_plex', 'Fit', 'Two to four units', 5, (l) => l.f.propType === 'plex'],
  ['f_pool', 'Fit', 'The home already has a pool', 10, (l) => home(l) && l.f.pool && !tag(l, 'pool')],
  ['f_owner_occ', 'Fit', "Homeowner's exemption on the roll for the current owner", 6, (l) => !!l.f.ownerOcc],
  ['f_oc', 'Fit', 'Orange County home: pool, size and owner are not free to look up, so it gets the average those facts add elsewhere', 6, (l) => home(l) && l.f.county === 'Orange County' && !l.f.sqft],
  ['f_dining', 'Fit', 'Restaurant, café or other eating place', 20, (l) => l.f.segment === 'dining'],
  ['f_bar', 'Fit', 'Bar, taproom, brewery or tasting room', 20, (l) => l.f.segment === 'bar'],
  ['f_care', 'Fit', 'Child care or school', 12, (l) => l.f.segment === 'care'],
  ['f_hotel', 'Fit', 'Hotel, club or fitness center', 10, (l) => l.f.segment === 'hotel'],
  ['f_store', 'Fit', 'Shop, salon or other street front', 7, (l) => l.f.segment === 'store'],
  ['f_other', 'Fit', 'Business, kind not stated by the record', 7, (l) => biz(l) && l.f.segment === 'other' && shade(l)],
  ['f_front', 'Fit', 'The record mentions a patio, outdoor dining, a shop front or a facade', 10, (l) => biz(l) && l.f.front],
  ['f_upstairs', 'Fit', 'The unit number points to an upper floor or the inside of a mall', -15, (l) => biz(l) && !!l.f.upstairs && !l.f.front],

  ['b_high', 'Budget', 'A job valued at $150,000 or more, or a home of 3,500 sq ft or more', 10, (l) => high(l)],
  ['b_mid', 'Budget', 'A job valued at $40,000 to $149,999, or a home of 2,200 to 3,499 sq ft', 4, (l) => !high(l) && ((l.f.valuation || 0) >= 40000 || (l.f.sqft || 0) >= 2200)],

  ['c_mail', 'Contact', 'Full street address and ZIP', 5, (l) => !!l.address && /^\d{5}$/.test(l.zip || '')],
  ['c_name', 'Contact', 'Business or trade name on file', 5, (l) => biz(l) && l.f.named],
  ['c_co', 'Contact', 'A builder, pool or landscaping company is on a permit that gives a reason to write', 4, (l) => ours(l) && partner(l).length > 0],
  ['c_phone', 'Contact', 'That builder, pool or landscaping company has a phone on file', 4, (l) => ours(l) && partner(l).some((c) => c.phone)],
  ['c_lic', 'Contact', "That company's license number is on file", 2, (l) => ours(l) && partner(l).some((c) => c.license)],
];
function high(l) { return (l.f.valuation || 0) >= 150000 || (l.f.sqft || 0) >= 3500; }

export const GRADES = [['A', 75], ['B', 60], ['C', 45], ['D', -999]];
export const GRADE_ACTION = {
  A: 'Mail this week. Call the company on the permit, or the business, the same week.',
  B: "Put in this month's mailing.",
  C: 'Next mail drop, or a door hanger when a crew is working nearby.',
  D: 'Keep on file. No action now.',
};
export const GROUP_WHY = {
  Timing: 'How recent the sale, permit or filing is', Event: 'What the record shows happening at the address', Fit: 'Whether the property or business can use shade',
  Budget: 'The size of the home or the job', Contact: 'How the lead can be reached',
};
export function score(l) {
  const hits = RULES.filter((r) => r[4](l));
  l.score = Math.max(0, Math.min(100, hits.reduce((a, r) => a + r[3], 0)));
  l.grade = GRADES.find(([, m]) => l.score >= m)[0];
  l.why = hits.map((r) => ({ id: r[0], label: r[2], pts: r[3] }));
  // Where a cover job stands, as the points read it, so the page's line can say the same thing.
  if (shade(l)) l.f.coverState = coverPlan(l) ? 'plan' : coverOwn(l) ? 'own' : coverOpen(l) ? 'open' : 'taken'; else delete l.f.coverState;
  return l;
}

// ------------------------------------------------------------ services
// need -> label, the line shown beside the service (own: a line for one service), and service ids from sources/services.json in order.
export const NEEDS = {
  patio_cover: { label: 'A cover over the patio', line: 'a fixed cover over the patio', ids: ['alumawood-patio-covers', 'aluminum-patio-covers', 'louvered-patio-cover', 'canvas-patio-covers', 'modern-pergola-patio-covers'] },
  patio_cover_high: { label: 'A cover over the patio (larger budget)', line: 'a cover over the patio with louvers or a pergola frame', ids: ['louvered-patio-cover', 'modern-pergola-patio-covers', 'alumawood-patio-covers'] },
  retractable: { label: 'Shade that folds away', line: 'shade that folds away when it is not needed', ids: ['retractable-awnings'] },
  window_awning: { label: 'Shade on windows and doors', line: 'shade on the sunny windows and doors', ids: ['canvas-window-or-door-awnings', 'aluminum-awnings', 'spear-awnings'] },
  pool_shade: { label: 'Shade by the pool', line: 'shade by the water', ids: ['cabanas', 'shade-sails-tension-structures'], own: { 'shade-sails-tension-structures': 'sails over the pool deck' } },
  sails: { label: 'Shade sails', line: 'sails over open ground', ids: ['shade-sails-tension-structures'] },
  side_shade: { label: 'Sides for a covered space', line: 'drop shades or curtains for the low sun', ids: ['outdoor-curtains-shades-drapes'] },
  slide: { label: 'Fabric for an open frame', line: 'canvas panels on cables for an open frame', ids: ['slide-wire-patio-covers'] },
  retrofit: { label: 'Shade on an existing open cover', line: 'fabric over an open cover', ids: ['patio-shade-tarps-patio-rooftops', 'flat-tarps'] },
  carport: { label: 'Cover for cars', line: 'a cover for the cars', ids: ['carports'] },
  mobile: { label: 'Mobile home awnings', line: 'awnings made for mobile homes', ids: ['mobile-home-awnings'] },
  recover: { label: 'New fabric on an existing frame', line: 'new fabric on frames already there', ids: ['awning-fabric-replacement'] },
  storefront: { label: 'Shop front and entrance', line: 'shade and a name over the entrance', ids: ['storefront-awnings', 'entrance-canopies'] },
  entrance: { label: 'Entrance canopy', line: 'cover from the curb to the door', ids: ['entrance-canopies', 'storefront-awnings'] },
  dining: { label: 'Restaurant front and patio', line: 'awnings for the front and the dining patio', ids: ['restaurant-awnings'] },
  multi: { label: 'Hotels and large properties', line: 'shade for entrances and common areas', ids: ['all-commercial-shade'] },
  play: { label: 'Schools and play areas', line: 'shade over the play area', ids: ['school-and-playground-shade-covers'] },
  commercial_hub: { label: 'Commercial awnings', line: 'awnings for a business front', ids: ['commercial-awnings'] },
  spear: { label: 'Awnings with a decorative frame', line: 'small awnings for shop windows', ids: ['spear-awnings', 'canvas-window-or-door-awnings'] },
};
const SEGMENT = {
  dining: ['Dining room and patio', ['dining', 'storefront', 'retractable', 'side_shade']], bar: ['Front and patio', ['dining', 'storefront', 'side_shade']],
  hotel: ['Entrance and common areas', ['multi', 'entrance', 'pool_shade']], care: ['Play area and entrance', ['play', 'sails', 'entrance']], store: ['Shop front', ['storefront', 'spear', 'recover']],
};
// [plan key, test(lead), reason, needs]. The first row that matches wins.
const t = (l, ...x) => (l.f.tags || []).some((y) => x.includes(y));
export const PLAN = [
  ['pool', (l) => home(l) && tag(l, 'pool'), 'New pool', ['pool_shade', 'patio_cover', 'retractable', 'pool_shade']],
  ['outdoor', (l) => home(l) && tag(l, 'outdoor_room', 'outdoor_kitchen'), 'New deck or patio', ['retractable', 'patio_cover', 'side_shade', 'sails']],
  ['cover_plan_biz', (l) => biz(l) && coverPlan(l), 'A cover is planned', ['multi', 'sails', 'carport', 'commercial_hub']],
  ['cover_biz', (l) => biz(l) && !!l.f.shadeJob, 'Someone else has the cover', ['side_shade', 'storefront', 'recover']],
  ['cover_plan', (l) => home(l) && (coverPlan(l) || coverOwn(l) || (t(l, 'covered_in_scope') && !l.f.coverHere)), 'A cover is planned', ['patio_cover', 'retractable', 'side_shade', 'window_awning']],
  ['trellis', (l) => home(l) && (coverOpen(l) || t(l, 'trellis_in_scope')), 'An open trellis is going up', ['slide', 'retrofit', 'retractable', 'side_shade']],
  ['shade', (l) => l.f.shadeJob || (home(l) && !!l.f.coverHere), 'The patio cover is taken care of', ['side_shade', 'retractable', 'window_awning']],
  ['cover_removed', (l) => home(l) && t(l, 'cover_removed'), 'The old cover is coming down', ['patio_cover', 'retractable', 'side_shade']],
  ['newhome', (l) => home(l) && t(l, 'newhome'), 'New home', ['patio_cover', 'retractable', 'window_awning', 'sails']],
  ['rooms', (l) => home(l) && tag(l, 'addition', 'openings', 'exterior', 'major', 'patio_enclosed'), 'New rooms or new glass', ['window_awning', 'retractable', 'patio_cover', 'side_shade']],
  ['adu', (l) => home(l) && tag(l, 'adu') && l.f.stage === 'done', 'Garage or ADU finished', ['carport', 'window_awning', 'side_shade', 'retractable']],
  ['mobile', (l) => l.f.propType === 'mobile', 'Mobile home', ['mobile', 'carport']],
  ['has_pool', (l) => home(l) && l.f.pool, 'Home with a pool', ['pool_shade', 'patio_cover', 'retractable', 'window_awning']],
  ['owner', home, 'New owner', ['retractable', 'patio_cover', 'window_awning', 'side_shade']],
  ['owner_change', (l) => l.f.actionKind === 'owner_change', '', null],
  ['segment', (l) => !!SEGMENT[l.f.segment], '', null],
  ['business', () => true, 'Business front', ['commercial_hub']],
];
// Up to four services, one per need in order, each with a reason built from the record.
export function services(l, catalog) {
  const row = PLAN.find((p) => p[1](l)), seg = SEGMENT[l.f.segment] || ['Business front', ['commercial_hub']];
  let [key, , reason, needs] = row;
  if (key === 'owner_change') { reason = 'New owner'; needs = ['recover', ...seg[1]]; }
  if (key === 'segment') [reason, needs] = seg;
  if (key === 'segment') key = l.f.segment;
  if (high(l)) needs = needs.map((n) => (n === 'patio_cover' ? 'patio_cover_high' : n));
  if (l.f.coverHere) needs = needs.map((n) => (/^patio_cover/.test(n) ? 'side_shade' : n));
  const fits = home(l) ? ['residential', 'both'] : ['commercial', 'both'], out = [], used = new Set();
  for (const n of needs) {
    if (out.length === 4) break;
    const id = NEEDS[n].ids.find((x) => !used.has(x) && catalog[x] && fits.includes(catalog[x].audience)); if (!id) continue;
    const why = `${key === 'owner_change' && n !== 'recover' ? seg[0] : reason}: ${(NEEDS[n].own || {})[id] || NEEDS[n].line}`;
    used.add(id); if (!out.some((s) => s.why === why)) out.push({ id, why }); // the same line twice says nothing
  }
  l.f.needs = [...new Set(needs)]; l.f.plan = key; l.f.services = out;
  return l;
}
