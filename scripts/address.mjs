// Street addresses: splitting, tidy casing, merge keys, and which county a ZIP is in.
import { title } from './lib.mjs';

const SUFFIX = { AVENUE: 'AVE', AV: 'AVE', AVE: 'AVE', STREET: 'ST', ST: 'ST', STR: 'ST', DRIVE: 'DR', DR: 'DR', ROAD: 'RD', RD: 'RD', LANE: 'LN', LN: 'LN', COURT: 'CT', CT: 'CT', PLACE: 'PL', PL: 'PL', BOULEVARD: 'BLVD', BLVD: 'BLVD', BL: 'BLVD', TERRACE: 'TER', TER: 'TER', CIRCLE: 'CIR', CIR: 'CIR', PARKWAY: 'PKWY', PKWY: 'PKWY', HIGHWAY: 'HWY', HWY: 'HWY', WAY: 'WAY', TRAIL: 'TRL', TRL: 'TRL', SQUARE: 'SQ', SQ: 'SQ', PLAZA: 'PLZ', PLZ: 'PLZ', WALK: 'WALK', ALLEY: 'ALY', LOOP: 'LOOP', ROW: 'ROW', PATH: 'PATH', POINT: 'PT', CANYON: 'CYN', PROMENADE: 'PROM', PROM: 'PROM' };
const DIR = { NORTH: 'N', SOUTH: 'S', EAST: 'E', WEST: 'W', N: 'N', S: 'S', E: 'E', W: 'W', NE: 'NE', NW: 'NW', SE: 'SE', SW: 'SW' };
const UNIT = /(?:,|\s)\s*(?:#|\b(?:unit|suite|ste|apt|apartment|space|spc|rm|room|bldg|building|fl|floor)\b\.?\s*#?)\s*([\w-]+(?:\s*[&,]\s*[\w-]+)*)\s*$/i;
const squash = (s) => String(s || '').replace(/\s+/g, ' ').trim();

// { street, unit }: "410 N Example Dr 3" and "17 Main St STE 4" both lose the unit.
export function splitUnit(s) {
  let street = squash(s).replace(/[.,]+$/, ''), unit = '';
  const m = UNIT.exec(street);
  if (m) { unit = m[1]; street = street.slice(0, m.index).replace(/,$/, '').trim(); }
  else {
    const w = street.split(' '); // a bare number or letter after the street type
    for (let i = 2; i < w.length; i++) if (SUFFIX[w[i].toUpperCase().replace(/\W/g, '')] && i < w.length - 1) { const rest = w.slice(i + 1).join(' '); if (/^#?[\w-]{1,6}$/.test(rest) && /\d|^[a-z]$/i.test(rest) && !DIR[rest.toUpperCase()]) { unit = rest.replace('#', ''); street = w.slice(0, i + 1).join(' '); } break; }
  }
  if (unit && unit === houseNo(street)) unit = ''; // "11920 W Example Blvd 11920": the number again, not a unit
  return { street, unit };
}
// "8200 E Sample Canyon Rd Anaheim, Ca 92808" -> street, unit, city, zip. city is given where the feed is one city's.
export function parse(full, city = '') {
  let s = squash(full); const z = /\b(\d{5})(?:-\d{4})?$/.exec(s); const zip = z && z[1] !== '00000' ? z[1] : '';
  if (z) s = s.slice(0, z.index);
  s = s.replace(/[,\s]+(ca|california)\.?[,\s]*$/i, '').replace(/[,\s]+$/, '');
  if (city && s.toLowerCase().endsWith(city.toLowerCase())) s = s.slice(0, -city.length).replace(/[,\s]+$/, '');
  else if (!city) { const i = s.lastIndexOf(','); if (i > 0) { city = s.slice(i + 1).trim(); s = s.slice(0, i).trim(); } }
  return { ...splitUnit(s), city: place(city), zip };
}
export const place = (s) => { const c = squash(s).replace(/[\s/,]+(ca|calif|california)\.?$/i, ''); return cityName(/[a-z]/.test(c) ? c : title(c)); };
// The Assessor shortens city names to fit its field ("Rncho Palos Vrds", "Manhattan Bch"). One
// city is one name, so the City filter, the letters and the mailing list agree.
const CITY_WORD = { hgts: 'Heights', hts: 'Heights', hghts: 'Heights', bch: 'Beach', lk: 'Lake', mt: 'Mount', vrds: 'Verdes', rncho: 'Rancho', pls: 'Palos', rllng: 'Rolling', hls: 'Hills', pnsl: 'Peninsula', pnsla: 'Peninsula', flt: 'Flintridge', flntrdg: 'Flintridge', spgs: 'Springs', vly: 'Valley', vlg: 'Village', cyn: 'Canyon', pk: 'Park', sta: 'Santa', so: 'South', no: 'North' };
const CITY = { 'W Hollywood': 'West Hollywood', '9est Hollywood': 'West Hollywood', 'Whittie': 'Whittier', 'Aqua Dulce': 'Agua Dulce', 'City Harbor': 'Harbor City', 'Industry': 'City of Industry', 'City Of Industry': 'City of Industry', 'Lake L A': 'Lake Los Angeles', 'La Canada': 'La Canada Flintridge', 'La Canad-Flintridge': 'La Canada Flintridge', 'Palos Verdes Est': 'Palos Verdes Estates', 'Palos Verdes Pen': 'Palos Verdes Peninsula', 'Rolling Hills Es': 'Rolling Hills Estates', 'Rolling Hills Est': 'Rolling Hills Estates', 'Agoura': 'Agoura Hills', 'Malibu Calif': 'Malibu', 'Marina Del Rey': 'Marina del Rey', 'Playa Del Rey': 'Playa del Rey' };
const CITY_LOW = Object.fromEntries(Object.entries(CITY).map(([k, v]) => [k.toLowerCase(), v]));
export function cityName(s) {
  const c = String(s || '').replace(/[\s/,]+(ca|calif|california)\.?$/i, '').trim(); if (!c) return c;
  const w = c.split(/\s+/).map((x, i, a) => (i === 0 && x === 'W' && a.length > 1 ? 'West' : CITY_WORD[x.toLowerCase().replace(/\W/g, '')] && !(i === 0 && /^(so|no|sta)$/i.test(x) && a.length === 1) ? CITY_WORD[x.toLowerCase().replace(/\W/g, '')] : x)).join(' ').replace(/^La Canad\b.*$/i, 'La Canada Flintridge');
  return CITY_LOW[w.toLowerCase()] || CITY_LOW[c.toLowerCase()] || w;
}
// Ordinals keep a small suffix: "3rd St", not "3Rd St".
export const street = (s) => title(squash(s)).replace(/\b(\d+)(St|Nd|Rd|Th)\b/g, (m, n, x) => n + x.toLowerCase()).replace(/\bMc([a-z])/g, (m, c) => 'Mc' + c.toUpperCase());
// Pasadena puts the kind of building after the street: "3570 E Example Blvd Office Building". It goes,
// with anything glued after it ("Commercial Buildingcar Dealership").
const BUILDING_KIND = /\s+(senior residence|(medical |commercial |automotive |office |private )*(office building|building|school|campus|laboratory|dealership|car wash|residence|residential building|church|hospital|hotel|warehouse|retail center|shopping center)).*$/i;
const STREET_END = /\b(ave|avenue|st|street|blvd|boulevard|dr|drive|rd|road|way|pl|place|ln|lane|ct|court|ter|terrace|cir|circle|pkwy|parkway|hwy|highway|sq|square|plz|plaza|walk|row|aly|alley)\b/i;
export function noBuildingKind(s) {
  const m = BUILDING_KIND.exec(s || ''); if (!m) return s;
  const before = s.slice(0, m.index); return before.split(' ').length >= 3 && STREET_END.test(before.split(' ').slice(2).join(' ')) ? before.trim() : s;
}
export const houseNo = (s) => (/^\s*(\d+)/.exec(s || '') || [])[1] || '';

// Merge key: house number, street name and ZIP, with the street type and direction written one way.
export function addressKey(s, zip, unit = '') {
  const w = squash(s).toUpperCase().replace(/[.,#]/g, ' ').replace(/(\d)\s*-\s*\d+(?=\s)/, '$1').split(/\s+/).filter(Boolean).map((x, i) => (i && (SUFFIX[x] || DIR[x])) || x);
  if (!/^\d/.test(w[0] || '')) return '';
  // Beverly Hills writes the direction last ("204 SAMPLE DR N"): move it to the front.
  if (w.length > 3 && DIR[w.at(-1)]) w.splice(1, 0, w.pop());
  return `${w.join(' ')}|${String(zip || '').slice(0, 5)}${unit ? `|${String(unit).toUpperCase().replace(/[^A-Z0-9]/g, '')}` : ''}`;
}

// ------------------------------------------------------------ county by ZIP
const ORANGE = new Set('90620 90621 90622 90623 90630 90631 90632 90633 90680 90720 90721 90740 90742 90743'.split(' ')); // these 906 and 907 ZIPs are Orange County
const NOT_LA = /^(91319|9132[0]|9135[8-9]|9136[0]|91377|9170[18]|91709|91710|91729|91730|91737|91739|91743|9175[89]|9176[1-4]|9178[4-6]|919)/;
const EAST = new Set('93510 93532 93534 93535 93536 93539 93543 93544 93550 93551 93552 93553 93563 93584 93586 93590 93591 93599 93243'.split(' '));
export function countyOf(zip) {
  const z = String(zip || '').slice(0, 5);
  if (!/^\d{5}$/.test(z)) return '';
  if (ORANGE.has(z) || /^92[678]/.test(z)) return 'Orange County';
  if ((/^9(0[0-8]|1[0-8])/.test(z) && !NOT_LA.test(z)) || EAST.has(z)) return 'Los Angeles County';
  return '';
}
