// Homeowners are private people: no private name, and no phone that came with one, may reach
// disk. Every adapter runs these inside map(), before anything is written.
//   company(value)      the name to show when the value is a company, else null
//   tradeName(dba, owner)  a "doing business as" name, or null when it reads as a person's name
//   scrub(text)         a permit description with names, notes and contact details removed
//   phone(value)        a checked US number as (714) 555-0100, or ''
import { title } from './lib.mjs';

const ENTITIES = { amp: '&', quot: '"', apos: "'", lt: '<', gt: '>', nbsp: ' ' };
export const decode = (s) => String(s ?? '').replace(/&(?:#(\d+)|#x([0-9a-f]+)|(\w+));/gi, (m, d, h, n) => (d ? String.fromCodePoint(+d) : h ? String.fromCodePoint(parseInt(h, 16)) : ENTITIES[(n || '').toLowerCase()] ?? m)).replace(/\s+/g, ' ').trim();

// ------------------------------------------------------------ the company test
const HOUSEHOLD = /\b(trusts?|trustees?|ttee|estate|family|living|revocable|heirs|et al)\b/i;
const FORM = /\b(inc|incorporated|llc|l\.?l\.?c|corp|corporation|co|company|lp|llp|ltd|pc|apc)\b\.?/i;
const TRADE = /\b(constructions?|builders?|building|contracting|contractors?|remodel(ing|ers?)?|roofing|roofers?|roofs?|plumbing|electric(al)?|solar|energy|pools?|spas?|landscap(e|es|ing)|hardscapes?|heating|air|hvac|mechanical|signs?|signage|painting|concrete|fenc(e|es|ing)|windows?|doors?|glass|homes|designs?|engineering|restoration|services?|enterprises?|group|systems?|development|developers?|interiors?|cabinets?|flooring|masonry|paving|pavers?|framing|improvements?|patios?|awnings?|covers?|lighting|management|properties|industries|associates|partners|bros|brothers|sons|renovations?|demolition|foundations?|waterproofing|drains?)\b/i;
// Words a shop, restaurant or salon puts in its name. Used for businesses only.
const SHOP = /\b(restaurants?|caf[eé]s?|coffee|espresso|teas?|boba|bakery|bake(house|shop)|panaderia|pizz(a|as|eria)|grille?s?|kitchen|bistro|brasserie|trattoria|ristorante|taqueria|tacos?|mariscos|cantina|cocina|sushi|ramen|noodles?|pho|bbq|barbe[cq]ue|burgers?|chicken|wings|donuts?|deli|diner|eatery|cuisine|foods?|seafood|steakhouse|buffet|juice|smoothies?|creamery|gelato|desserts?|bars?|tavern|pub|lounge|saloon|brewery|brewing|brew|taproom|winery|wines?|vineyards?|cellars?|distillery|spirits|liquors?|cocktails?|clubs?|clubhouse|hotels?|motels?|inns?|suites|resorts?|lodge|hospitality|salons?|barbers?|barbershop|hair|nails?|beauty|lash(es)?|brows?|skin|skincare|waxing|tattoos?|wellness|massage|fitness|gym|yoga|pilates|crossfit|boxing|markets?|mart|grocery|stores?|shops?|shoppe|boutique|outlet|fashions?|apparel|clothing|jewel(ry|ers)|flowers?|florist|furniture|gallery|books?|toys?|pets?|vapes?|smoke|pharmacy|motors?|autos?|tires?|bikes?|cycles?|surf|skate|academy|preschool|daycare|child ?care|childcare|montessori|schools?|learning|studios?|center|centre|house|garden|collective|usa|international|of (los angeles|california|la))(?![a-z0-9])/i; // no word edge after "café"
// Common given names. A two or three word name that starts with one, with no business word in
// it, is treated as a person. This only ever hides more, never less.
const GIVEN = new Set(('aaron adam adrian ahmed albert alejandra alejandro alex alexander alexis alfredo alicia amanda amir amy ana andrea andrew andy angel angela anh ann anna anthony antonio armando armen arthur arturo ashley barbara benjamin betty brandon brenda brian bruce carl carla carlos carmen carol carolina catherine cesar charles chris christian christina christine christopher cindy claudia cristina cynthia daniel david deborah dennis diana diego donald donna dorothy douglas eduardo edward elena eli elias elizabeth emily emma enrique eric erica erik ernesto esteban eva evelyn fatima felipe fernando francisco frank gabriel gabriela gary george gerardo gloria grace greg gregory guadalupe guillermo gustavo hassan hector helen henry hugo irene isaac isabel ivan jack jacob jacqueline jaime james jamie janet jason javier jean jeff jeffrey jennifer jenny jeremy jerry jesse jessica jesus jim joan joe joel john jonathan jorge jose joseph joshua juan juana judith judy julia julian julie julio justin karen karina karla kathleen kathy katherine keith kelly kenneth kevin kim kimberly kyle larry laura lauren leo leonardo leslie leticia lilia linda lisa lorena lori louis lucia luis manuel marco marcos margaret maria mariam mariana marie mario marisol mark marta martha martin mary matthew maya megan mehdi melissa michael michelle miguel mike mohammad mohamed monica nancy natalia natalie nathan nicholas nicole norma olga oliver omar oscar pablo pamela patricia patrick paul paula pedro peter philip phillip rachel rafael ralph ramon randy raquel raul raymond rebecca ricardo richard rick robert roberto rodrigo roger rogelio roland ronald rosa rose roxana ruben russell ruth ryan salvador sam samuel sandra santiago sara sarah saul scott sean sergio sharon shirley silvia sofia sonia sophia stephanie stephen steve steven susan susana suzanne sylvia teresa terry thomas timothy tina tom tony tracy tyler valeria vanessa veronica victor victoria vincent virginia walter wayne wendy william willie xavier yolanda young yvonne zachary').split(' '));
const words = (s) => String(s || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9 ]/g, ' ').split(/\s+/).filter(Boolean);

// What a clerk types when there is no name. Never shown, never a contact, never a title.
const PLACEHOLDER = /^\W*(d\.?b\.?a\.?\W+)?(n\W{0,3}a|tbd|tba|to be (determined|named|announced|decided)|pending|none|no (name|dba|contractor)|unknown|unnamed|not (applicable|available|stated|listed|known)|same( as .*)?|self|various|vacant|tenant|contractor|unlicensed|applicant|business|null|undefined|test|x+|o\W?b|(home|property\W*)?owner(\W*(builder|operator|occupant))?s?)?(\W+d\.?b\.?a\.?)?\W*$/i;
export const isPlaceholder = (v) => PLACEHOLDER.test(decode(v));
// "Owner-Builder", "O/B": the owner is the builder, so there is no company to name.
export const isOwnerBuilder = (v) => /^\W*(o\W?b|(home)?owner\W*(builder)?)\W*$/i.test(decode(v));

// How a name passed: 'form', 'trade' or 'digit'. '' when it has to be treated as a person.
// "Trade Name (Someone's Name)": a part in brackets goes unless it is a business word itself.
export const unbracket = (s) => decode(s).replace(/\s*\(([^()]*)\)/g, (m, x) => (companyBy(x, { shop: true }).by ? m : '')).replace(/\s*\(\s*$/, '').trim();
export function companyBy(value, { shop = false } = {}) {
  let s = decode(value); const d = / d\.?b\.?a\.?:? /i.exec(s); if (d) s = s.slice(d.index + d[0].length);
  if (/\(/.test(s)) s = unbracket(s);
  if (isPlaceholder(s) || HOUSEHOLD.test(s)) return { name: '', by: '' };
  const by = FORM.test(s) ? 'form' : TRADE.test(s) || (shop && SHOP.test(s)) ? 'trade' : /\d/.test(s) ? 'digit' : '';
  return { name: by ? s : '', by };
}
export const company = (value, o) => { const { name } = companyBy(value, o); return name ? proper(name) : null; };
export function tradeName(dba, owner = '') {
  const s = unbracket(dba); if (isPlaceholder(s)) return null;
  if (companyBy(s, { shop: true }).by) return proper(s);
  if (HOUSEHOLD.test(s) && !SHOP.test(s)) return null;
  const w = words(s), o = new Set(words(owner));
  const ownerIsPerson = !owner || !companyBy(owner, { shop: true }).by;
  if (ownerIsPerson && w.filter((x) => x.length > 1 && o.has(x)).length >= Math.min(2, w.length)) return null; // the owner's own name again
  if (w.length >= 2 && w.length <= 4 && (GIVEN.has(w[0]) || (GIVEN.has(w[1]) && w.length === 2))) return null;
  return proper(s);
}
// Title case that keeps legal forms and short initials, and leaves mixed case alone.
export function proper(s) {
  s = decode(s).replace(/\s*[,;]+\s*$/, '');
  if (/[a-z]/.test(s)) return fixCase(s);
  return fixCase(title(s).replace(/\b(Bbq|Hvac|Usa|La|Ii|Iii|Iv|Llc|Inc|Lp|Llp|Pc|Dj|Tv|Kfc)\b/g, (m) => (/^(Inc|La)$/.test(m) ? m : m.toUpperCase())).replace(/\bINC\b/g, 'Inc').replace(/^([A-Z])\s?&\s?([A-Z])\b/i, (m, a, b) => `${a.toUpperCase()} & ${b.toUpperCase()}`));
}
// Legal forms and LAX in their usual case. "La" is Los Angeles when nothing follows it or a legal
// form, a trade word or a number does ("Larkspur LA LLC", "LA Builders"); otherwise it is the
// Spanish word or part of a place ("La Brea", "La Habra", "La Puente").
export function fixCase(s) {
  const t = String(s || '').split(' ');
  return t.map((w, i) => {
    const core = w.replace(/^\W+|\W+$/g, ''), low = core.toLowerCase(), fix = (x) => w.replace(core, x);
    if (/^(ii|iii|iv|vi|vii)$/.test(low) && i > 0) return fix(core.toUpperCase());
    if (low === 'llc' || low === 'lp' || low === 'llp' || low === 'lax' || low === 'usa' || low === 'bbq' || low === 'hvac') return fix(core.toUpperCase());
    if (low === 'inc') return fix('Inc');
    if (low === 'la' && core !== 'la') {
      const next = (t[i + 1] || '').replace(/^\W+|\W+$/g, ''), ends = !next || /[,.;]$/.test(w);
      return fix(ends || FORM.test(next) || TRADE.test(next) || /^(ii|iii|iv|\d+)$/i.test(next) ? 'LA' : 'La');
    }
    return w;
  }).join(' ');
}

// ------------------------------------------------------------ permit descriptions
// Words that can stand in front of "residence" without being a name.
const PLAIN = new Set(('a an the of to in on at per and or with for from by is as new existing proposed exist single one two three 1 2 3 multi family story stories sty main primary private custom attached detached accessory junior guest second secondary front rear side upper lower entire whole this said each both unit units first floor level home house dwelling building structure type duplex triplex remodel remodeled addition additions add adding alteration repair repairs reroof roof replace replacement replacing construct construction build rebuild demo demolish demolition remove removal convert conversion change interior exterior kitchen bathroom bath bedroom living garage deck patio porch pool spa sq ft sf square feet foot residential habitable wood framed frame tile shingle composition stucco window windows door doors solar electrical plumbing mechanical plan plans eplan e-plan scope work e n p total portion existing. (e) (n) (p) sfd sfr adu jadu supplemental legalize permit size area car ton').split(' '));
const CUT = /(?:\S*e-?mailed\b|\b(?:a\.?t\.?t\.?n\b\.?|atten\.?\s*:|att:|attention\b|contact\s*[:#-]|(?:home)?owner(?:'s)?(?: name)?\s*:|applicant\s*:|architect\s*:|engineer\s*:|designer\s*:|tenant\s*:|client\s*:|contact person))[^.;]*(?:[.;]|$)/gi;
function unname(text) {
  const t = text.split(' ');
  for (let i = 0; i < t.length; i++) {
    if (!/^\W*residences?\b/i.test(t[i]) && !/^\W*res\.?$/i.test(t[i])) continue;
    for (let k = i - 1, n = 0; k >= 0 && n < 3; k--, n++) {
      const w = t[k].toLowerCase().replace(/^[^a-z0-9(]+|[^a-z0-9)]+$/g, '');
      if (!w || /\d/.test(w) || PLAIN.has(w) || PLAIN.has(w.replace(/[()]/g, '')) || /[.;:,)]$/.test(t[k])) break;
      t[k] = '';
    }
  }
  return t.filter(Boolean).join(' ');
}
// Paperwork that names who takes a permit over, and who reviewed or inspected something.
const HANDOVER = /\b(from|to)\W+(the |a |new )*(owner|contractor|permittee)\b[^.;]*(?:[.;]|$)|\b(owner|contractor|permittee|ownership|applicant)s?\W+(on record\W+)?((from|to)\b|inf[ao]|info|name)[^.;]*(?:[.;]|$)|\b(previous|current|prior|former) owner\b[^.;]*(?:[.;]|$)/gi;
// "Pat Example (B), Sam Example (Z)": the building and zoning plan checkers. "Email: ..." up to the work.
const STAFF = /[a-z][a-z.'-]*\s+[a-z][a-z.'-]*\s+\((?:b\)\s*,|z\))/gi, EMAIL = /\be-?mail\b\s*:?.*?(?=supplemental|[.;]|$)/gi;
const ROLE_WORD = '(?!(?:the|an?|and|building|cannot|can|will|was|has|have|he|she|who|or|to|for|in|on|of|as|at|is|per|standard|city|county|state|engineer\\w*|boe|ladbs|dbs|planning|others?|owner|inspector|separate|department|dept|fire|request\\w*|requir\\w*|approv\\w*|correct\\w*|note\\w*|comment\\w*|order\\w*|verif\\w*|ask\\w*)\\b)';
const BY_NAME = new RegExp(`\\b((?:review|approv|prepar|design|submit|request|sign|draw|inspect|verifi|clear|accept)\\w*\\s+by)\\s+${ROLE_WORD}[a-z][a-z.'-]*(?:\\s+${ROLE_WORD}[a-z][a-z.'-]*)?`, 'gi');
const STREETWORD = /^(vista|st|street|ave|avenue|blvd|boulevard|dr|drive|rd|road|ln|lane|way|pl|place|ct|court|cir|circle|ter|terrace|canyon|hills?|park|beach|hospital|school|church)\b/i;
// A common given name with another word after it is taken as a person, as in the company test.
function unperson(text) {
  const t = text.split(' ');
  for (let i = 0; i + 1 < t.length; i++) {
    const a = t[i].replace(/^\W+|\W+$/g, ''), b = t[i + 1].replace(/^\W+|\W+$/g, '');
    if (/^[A-Z]/.test(a) && GIVEN.has(a.toLowerCase()) && /^[A-Z][A-Za-z'-]*$/.test(b) && !/[.,;:)]$/.test(t[i]) && !STREETWORD.test(b) && !PLAIN.has(b.toLowerCase()) && !/^(san|santa|st)$/i.test(t[i - 1] || '')) { t[i] = ''; t[i + 1] = ''; }
  }
  return t.filter(Boolean).join(' ');
}
// "Case manager is Pat Example", "plan checker: Sam Example": the name after a staff role goes,
// the role and the work stay. A word only goes when it is capitalised and not a work word.
const STAFF_ROLE = /\b(case ?manager|plan ?check(?:er|ing engineer| engineer)?|plan ?reviewer|project ?manager|reviewer|inspector|city engineer|zoning (?:planner|reviewer)|planner)\b(\s*(?:is|was|=|:|-|#)?\s*)/gi;
const NOT_NAME = new Set('only now for to and the a an of at on in per is was has have will would asked requested approved required review reviewed comment comments number no see all with from by he she they who that this it its which as be been or plan permit permits engineer approval correction corrections note notes submission application fee fees only check final inspection signoff sign-off clearance clearances'.split(' '));
function unstaff(text) {
  let out = '', last = 0;
  for (const m of text.matchAll(STAFF_ROLE)) {
    if (m.index < last) continue;
    const from = m.index + m[0].length; let end = from, n = 0, w;
    // Title Case words, or a word in capitals that ends at a comma or a full stop (SURNAME, GIVEN.)
    while (n < 3 && (w = /^([A-Z][a-z'-]+|[A-Z]{2,}(?=(?:\s+[A-Z]{2,})*\s*(?:[,.;]|$))|[A-Z]\.)(,?\s*)/.exec(text.slice(end)))) {
      const low = w[1].replace(/\W+$/, '').toLowerCase(); if (NOT_NAME.has(low) || PLAIN.has(low)) break;
      end += w[0].length; n++;
    }
    if (n) { out += `${text.slice(last, m.index)}${m[1]}${/^[.,;]/.test(text.slice(end)) ? '' : ' '}`; last = end; }
  }
  return out + text.slice(last);
}
export function scrub(value) {
  let s = decode(value);
  s = unstaff(s.replace(/\*+[^*]*\*+/g, ' ')).replace(CUT, ' ').replace(HANDOVER, ' ').replace(EMAIL, ' ').replace(STAFF, ' ').replace(BY_NAME, '$1');
  s = s.replace(/\b(mr|mrs|ms|(?<!\d+ +(?:[\w.'-]+ +){1,3})dr)\.? +[a-z]+( +[A-Z][a-z]+)?/gi, ' ').replace(/[\w.+-]+@[\w-]+\.[\w.]+/g, ' ').replace(/\(\d{3}\)\s*\d{3}[-. ]?\d{4}\b|\b\d{3}[-. ]\d{3}[-. ]\d{4}\b/g, ' ').replace(/\(\s*\)|\[\s*\]|[([]\s*$/g, ' ');
  return unperson(unname(s.replace(/\s+/g, ' ').trim())).replace(/\*/g, ' ').replace(/\s+/g, ' ').replace(/^[\s.,;:-]+/, '').trim();
}
// The same markers, for the test that nothing slipped through.
export const MARKERS = /e-?mailed|\battn\b|\batt:|\battention\b|contact:|owner:|applicant:|architect:|engineer:|designer:|\*/i;

// ------------------------------------------------------------ phones
export function phone(value) {
  const d = String(value || '').replace(/\D/g, '').replace(/^1(?=\d{10}$)/, '');
  if (d.length !== 10 || /^[01]/.test(d) || /^...[01]/.test(d) || d.slice(3, 6) === '555' || /^(\d)\1+$/.test(d)) return '';
  return `(${d.slice(0, 3)}) ${d.slice(3, 6)}-${d.slice(6)}`;
}
