// What a permit is, read from the source's own type fields first and its words second.
//   readPermit(rec) -> { sub, gate, drop, tier, tags[], shadeJob, hasPool, fire, label, segment, front }
// The word lists were tried against real descriptions from the City of Los Angeles, EPIC-LA
// and Anaheim (LEAD-MODEL.md, section 5 and appendix A). Change them, then run
// "node scripts/collect.mjs --rescore": the saved pull holds the scrubbed text, so no fetching.
//   gate : reroof | trade | solar | demo | grading | pool | patio | sign | new | addition | alter | misc | wall | event | fire
//   sub  : home | multi | com | '' (the parcel decides)     stage: plan | issued | done

// Filing marks, often glued to the next word ("ePlanSupplemental", "EPLANNEW POOL", "<ePLAN>"), come off first.
export const unmark = (s) => String(s || '').replace(/[<[(]*\be-? ?plan(?!ning)(s(?![a-z]))?[>\])]*[\s:.,;*-]*/gi, ' ').replace(/\bun-covered\b/gi, 'uncovered').replace(/\s+/g, ' ').trim()
  .replace(/\bpatio cov$/i, 'patio cover').replace(/\btrelli?$/i, 'trellis').replace(/\bpergol?$/i, 'pergola').replace(/\bawnin?$/i, 'awning').replace(/\bcanop$/i, 'canopy').replace(/\b((?:one|two|1|2)[- ]story) sf?$/i, '$1 SFD');

// Standard sentences the cities paste into many permits. Removed before any word is read.
export const BOILER = [
  /\(not including decks\)/gi,
  /application of an approved coating to an existing exterior balcony or deck[^.]*\.?/gi,
  /class a roof covering is required[^.]*\./gi,
  /re-?roof with class a or b roof covering[^.]*\./gi,
  /for residential roof replacement[^.]*\./gi,
  /cool roof may be required[^.]*\./gi,
  /\(? ?a ?separate ?express ?mechanical.*?(dwellings? ?\)|$)/gi,
  /for (one|single)[- ]family dwellings? with (an )?existing swimming pool[^.]*\./gi,
  /for single[- ]family dwellings? ?and duplex(es)? only/gi,
  /the ?subject pool shall comply[^.]*\./gi,
  /swimming pool safety act/gi,
  /dual glazing[^.]*\./gi,
];
export const HAS_POOL = /(existing|\(e\)) (swimming )?pool\b|subject pool shall comply|re-?plaster\w*[^.;]{0,40}\bpool\b|\bpool\b[^.;]{0,60}re-?plaster/i;

// Fires. A wildfire rebuild and an ordinary house fire are both left out. "Like for like" alone is
// how people describe replacing a window, so it counts only beside a rebuild or a whole house.
export const FIRE = /wild ?fire|\beo ?-?[18]\b|eaton (canyon )?(fire|wind)|palisades fire|fire (storm )?re-?build|disaster recovery|temporary housing|110 ?(percent|%)|like[- ]for[- ]like\W+(\w+\W+){0,4}?(re-?build|residence|dwelling|sf[dr]\b|single)|re-?build[^.;]{0,40}like[- ]for[- ]like|\bfire[- ]?damag|\bfire burn|\bdamaged? (by|from|in|due to) (a |the )?fire\b|\bdue to (a |the )?(house |kitchen )?fire\b(?! ?(dep|sprink|code|marsh|auth|rat|lane|flow))|\bfire (repair|restoration)\b/i;
// The fire words often sit inside a note that the privacy scrub removes, so the pull also keeps
// fireWords: the description with every word that is not a fire word replaced by "x". It holds
// no name, and it lets a re-score apply a changed FIRE without a new pull.
const FIRE_HINT = /fire|\beo ?-?[18]\b|like[- ]for[- ]like|eaton|palisades|disaster|temporary housing|110 ?(percent|%)/i;
const FIRE_VOCAB = new Set('wild wildfire wildfires fire fires eo eo1 eo8 eo-1 eo-8 1 8 eaton canyon wind windstorm palisades storm firestorm rebuild re-build rebuilt build disaster recovery temporary housing 110 110% percent % like for like-for-like residence dwelling sfd sfr single damage damaged damages burn burned burnt by from in due to a the house kitchen repair repairs restoration dep dept department sprinkler sprinklers code marshal authority rated rating lane flow'.split(' '));
export function fireWords(raw) {
  const s = String(raw || ''); if (!FIRE_HINT.test(s)) return undefined;
  return s.split(/\s+/).filter(Boolean).map((w) => { const m = /^(\W*)(.*?)(\W*)$/.exec(w), core = m[2].toLowerCase(), end = m[3].replace(/[^.;%]/g, ''); return FIRE_VOCAB.has(core) ? core + end : `x${end}`; }).join(' ');
}
// The test the first pull used, kept only to read records saved before fireWords existed.
const FIRE_V1 = /wild ?fire|\beo ?-?[18]\b|eaton fire|palisades fire|fire rebuild|like[- ]for[- ]like|disaster recovery|temporary housing|110 ?(percent|%)/i;
// Is this permit about a fire? Records saved before fireWords: the visible text decides when it
// can, and a fire found only inside a removed note stays a fire.
export function fireOf(f) {
  if (f.disaster) return true;
  if (f.fireWords !== undefined || f.fireRead) return FIRE.test(f.text || '') || FIRE.test(f.fireWords || '');
  return FIRE.test(f.text || '') ? true : FIRE_V1.test(f.text || '') ? false : !!f.fire;
}
export const SUPP = /\bsup+l(emental|emntal|\.|\b)|\bsuppleementla\b|\bsupp\.? to (permit|\d)|\brevision to (permit|pcis|#)|\breinstat/i;
const LEGAL = /(?<!(demo\w*|remov\w*) (the |an? |\(e\) |existing )*)\bunpermitted|legaliz|\bto be permitted|permit (of|for) (an? |the )?(existing|unpermitted)|\bper (the )?(building )?inspector|required by the (building )?inspector|un-permitted|as-?built|code (case|enforcement|violation)|order to comply|comply ?with ?(the )?department ?order|notice of violation|\bbenf\d|\brpce\d|return .{0,25}to (its )?original/i;
const NEW_BUILDING = /\b[12]\d010 ?- ?\d/;
const REOPENED = /previously expired|\bpermit to final|expired permit|re-?check (the )?lost plans/i; // an old job being closed, not a new one
const TEMP = /special event|\bevent\b|holiday|\btents?\b|\bstage with\b|\(\d{1,2}[\/-]\d{1,2}[\/-]\d{2,4} thru|\btemp(orary)? (construction )?(canop|fenc|barricade|garland|truss|structure)/i;

// A word of making. "(N)" has no word edge in front of it, so it cannot sit between two \b marks.
const MAKE = String.raw`(?:\bnew\b|\(n\)|\(p\)|\bproposed?\b|\bpropose to\b|\bconstruct\w*|\bbuil[dt]\b|\badd(?:ing|ed|s)?\b|\baddition of\b|\binstall\w*|\bextend\w*|\bextension\b|\benlarg\w*|\bexpand\w*|\breplac\w*|\bre-?construct\w*|\brebuil\w*|\bcreat\w*)`;
const ONLY_OUT = new RegExp(`^\\W*(?:demo\\w*|remov\\w*)\\b(?:(?!${MAKE}).)*$`, 'i'); // "remove unpermitted addition", "demo attached garage"
const WAS_THERE = /\(e\)|\bexist|\bremodel|\brepair|\brenovat|\bremov|\bdemo/i;
// True when the thing is being made: a making word close before it, and nothing between the two
// that says it was there already.
function makes(t, thing, gap = 45) {
  const re = new RegExp(`(${MAKE})([^.;]{0,${gap}}?)(?:\\b|(?<=\\W))(?:${thing})\\b`, 'gi');
  for (let m; (m = re.exec(t)); re.lastIndex = m.index + 1) if (!WAS_THERE.test(m[2])) return true;
  return false;
}
// "(E) rear attached 174 sq. ft. patio": only sizes and plain adjectives may stand between.
const OLD = String.raw`(?:\(e\)|\(ex\.?\)|\bexisting\b|\bexist\.?(?=\s))\s*(?:(?:\d[\w'"x.,/-]*|x|sq\.?|ft\.?|sf|s\.f\.|sq\.?\/ft|attached|att\.?|detached|det\.?|rear|front|side|back|2nd|second|floor|wood(?:en)?|alum\w*|metal|steel|concrete|open|solid|lattice|raised|covered|uncovered|unpermitted|roofed|small|old|portion of|[12]-car)\s+){0,7}?`;

// ---- covers. Words that look like shade but are not, then the cover itself.
const NOT_SHADE = /awning[- ]?(type |style )?windows?|awning sign|canopy sign|(hood|tree) canopy|canopy hood|[^.;]{0,60}\b(fuel|gasoline|gas station|service station|pump island|dispensers?|ev charg\w*|charging stations?|pay stations?|vacuum\w*|wash ?down|car ?wash|ambulance|\bpv\b|photovoltaic)\b[^.;]{0,60}\bcanop(y|ies)|canop(y|ies)\b[^.;]{0,60}\b(fuel|gasoline|gas station|service station|pumps?|dispensers?|charging|pay stations?|vacuum\w*|wash\w*|ambulance)\b|solar (canopy|canopies|carport|pergola)s?|\bpv parking canop(y|ies)|carports?\b.{0,25}(re-?roof|tear ?off|torch)|re-?roof.{0,160}carports?|carport ?#|(garage|carport) (to|into) (a )?carport|convert\w* [^.;]{0,30}carports? (to|into)|\b(with|w\/|and|\(e\)) ?(an? |\(e\) )?(attached|attach|att\.?) (garage ?(\/|and|&) ?)?carport|carports? (to|into) (its )?(original|garage|an? )|pool cover/gi;
const COVER = String.raw`(?:patio (?:cover|roof|awning|trellis|pergola)s?|patio covered|cover(?:ed)? patios?|(?:semi-?)?covered (?:rear |front |side |outdoor |wood |concrete |attached |back )*(?:decks?|balcon(?:y|ies)|terraces?|dining|patios?)|(?:semi-?)?covered (?:rear|back|side|outdoor) porch(?:es)?|covered porch(?:es)?(?=[^.;]{0,20}\b(?:rear|back)\b)|pergolas?|trellis(?:es)?|gazebos?|cabanas?|ramadas?|lanais?|loggias?|verandas?|shade (?:structure|sail|canopy|cover)s?|sail shades?|(?:cloth|fabric) shades?|sun ?shades?|awnings?|canop(?:y|ies)|carports?|lattice (?:cover|roof)|louver(?:ed)? (?:roof|cover|patio)|alumawood|california room)`;
const SHADE = new RegExp(String.raw`\b${COVER}\b|\bsun ?rooms?\b|\bsolarium\b|\bpatio (?:enclosure|room)s?\b|\bscreen rooms?\b`, 'i');
const OLD_COVER = new RegExp(`${OLD}${COVER}\\b`, 'gi');
const OPEN_COVER = /\b(trellis(es)?|pergolas?|arbors?|lattice|open[- ]beam)\b/i, SOLID = /solid|insulated|louver|patio cover|covered patio/i;
const ROOFED_OVER = /solid|insulated|louver|patio (cover|roof)|covered|carport|awning|canop|veranda|loggia|cabana|pavilion|gazebo|ramada/i;
const BIGGER = /\badditions?\b|\bremodel|\brenovat|\bconvert|\bconversion\b|rec(reation)? ?room|\balq\b|living quarters|\bj?adu\b|accessory dwel|\bsf[dr]\b|\bnew .{0,30}(dwelling|residence|house|duplex)\b|\bbedroom|\bbathroom|\bkitchen(?! ?(island|grill))|second (floor|story)|2nd (floor|story)|tenant improvement|restaurant|\bstory\b|re-?roof|tear ?off|\bgarages?\b/i;
// "to the rear of (E) one-story SFD": where the cover goes, not what is being built.
const AT_HOUSE = /\b(to|at|of|for|behind|on|by)\s+(?:(?:an?|the|\(e\)|existing|exist\.?|rear|front|side|back|yard|one|two|1|2|single|story|storey|attached|detached|of|to)[\s,-]*)*(?:s\.?f\.?[dr]\b\.?|single[- ]family(?: (?:dwelling|residence|home|house))?|dwelling|residence|house|home|duplex)\b(?:\s*\(sf[dr]\))?(?: (?:with|w\/) (?:an? )?(?:(?:attached|detached|att\.?|det\.?|\d-car|one-car|two-car) )*(?:garage|carport))?|\(e\) det\w*\.? garage/gi;
// "(E) house with attached garage and patio cover" says what stands there now.
const THERE_NOW = new RegExp(String.raw`(?:\(e\)|\bexisting\b)[^.;,]{0,45}\b(?:dwelling|residence|house|s\.?f\.?[dr])\b[^.;,]{0,8}\b(?:with|w\/) (?:an? |the )?(?:(?:attached|detached|att\.?|det\.?|one-car|two-car|\d-car) )*garage,? ?(?:and|&) (?:an? )?(?:attached )?${COVER}\b`, 'gi');
const ONLY_SHADE = /(?<!(\band|&|\+) ?((new|attached|detached|\(n\)) )*)\b(patio covers?|covered patios?|carports?|pergolas?|trellis(es)?|awnings?|canop(y|ies)) additions?\b|\baddition (of|for)( an?| new| attached| detached| aluminum| solid| lattice| open| \(n\)| standard| rear| front)*\s+(patio cover|covered patio|carport|pergola|trellis|awning)s?|\baddition (to|at|for) [^.;]{0,60}( for|:|,| of| with)\s+(a |new |an |\(n\) )*(attached |detached |aluminum |rear |front |side |open )*(patio cover|covered patio|carport|pergola|trellis)/gi;
const GAP = String.raw`(?:(?!\badd|\bnew\b|\(n\)|\bbuil[dt]|\bconstruct|\binstall|\bpropos|\breplac)[^.;])`; // no making word in between
const TAKEN_OUT = new RegExp(String.raw`\b(?:demo\w*|remov\w*|conver\w*)\b${GAP}{0,60}?\b${COVER}\b`, 'gi');
const GONE = String.raw`(?:covered (?:bbq|barbe[cq]ue)(?: areas?)?|patio covers?|covered patios?|patio roofs?|patio structures?|pergolas?|trellis(?:es)?|awnings?|lattice|ramadas?|gazebos?)`;
const COVER_GONE = new RegExp(String.raw`\b(?:demo\w*|remov\w*|tear(?:ing)? (?:down|out)|taking down|take down)\b${GAP}{0,45}\b${GONE}\b|\b${GONE}\b[^.;]{0,12}\bto be (?:removed|demolished)`, 'i');
const OFF_PLAN = /\b(from|off) (the )?(approved |original |existing |permit )?(plans?|scope|drawings?|permit)\b|\bfrom scope\b/i; // struck from the drawings, not from the house
const SWAPPED = new RegExp(String.raw`\b(?:remov\w*|demo\w*) ?(?:and|&|\/|\+) ?replac|\breplac\w* (?:it |them )?with\b|\breplac\w*[^.;]{0,30}${COVER}|\badd\w*[^.;]{0,40}\bsolid roo`, 'i');
const ENCLOSE = /\benclos\w+\b.{0,45}\b(patio|porch|deck|balcony)|\bencl\w+ of \(?e?\)? ?(patio|porch)|\b(conver\w+|chang\w+)\b[^.;]{0,45}\b(patio|porch|balcony|deck)( cover)?\b(?! ?(door|slider))[^.;]{0,25}\b(to|into)\b|\b(patio|porch)( cover| area)? to (be )?enclos\w*|\b(patio|porch) conversion/i;

// ---- pools. Things beside a pool are taken out before the pool is looked for.
const POOL_THING = /\b(pool|spa)( ?(\/|&|and) ?spa)?s?[\s-]*(equip\w*|equpement|eqp\w*|plumb\w*|electric\w*|light\w*|luminaires?|enclos\w*|enlcos\w*|fenc\w*|gates?|barriers?|alarms?|covers?|cabanas?|bath ?(room|house)?s?|house|pavilion|heaters?|pumps?|filters?|vaults?|area|room|building|table|permit|safety|drowning|slides?|side|yard|deck(ing)?|coping|tiles?|drains?)\b|\b(for|by|near|at|around|next to|beside|adjacent to) (the |\(e\) |existing )*(swimming )?pool\b/gi;
const POOL = String.raw`(?:swimming )?(?:pools?|spas?)`;
const POOL_SHAPE = /\bre-?shap\w*\b(?! (the )?steps?)|\b(enlarg\w*|increas\w*|extend\w*|expand\w*|reduc\w*|chang\w*|revis\w*|updat\w*|shift|relocat\w*|modif\w*)\b[^.;]{0,40}\b(shape|size|dimensions?|location|design|layout)\b|\b(enlarg\w*|extend\w*|expand\w*|reduc\w*|shift|relocat\w*)\b[^.;]{0,40}\b(pool|spa)\b|^(?!.*\bremodel)(?=.*\b(chang\w*|revis\w*|updat\w*|modif\w*)\b[^.;]{0,40}\b(pool|spa)\b)/i;
const ADD_SPA = /\b(add\w*|new|\(n\)|includ\w*)\b[^.;]{0,30}\bspa\b|\badd (a |an |\(n\) )*[^.;]{0,30}\bspa\b|\(n\) spa/i;
// A pool that is already there: "(E) pool", "existing spa", "remodel ... pool", "pool ... repair".
const OLD_POOL = /(\(e\)|\bexist\w*)\s*(swimming |in-?ground )?(pool|spa)\b|\b(remodel|repair|renovat|re-?plaster|re-?surfac)\w*[^.;]{0,40}\b(pool|spa)\b|\b(pool|spa)\b[^.;]{0,30}\b(remodel|repair|renovat)/i;
const POOL_FIX = /re-?plaster|re-?surfac|\bre-?til|\bremodel|\brenovat|\brepair|\bupgrad|\balteration|coping|skimmer|split (main )?drain|\(e\)|\bexisting\b/i;
const POOL_GONE = /\b(back ?fill\w*|fill(ing|ed)? in|infill\w*|demo\w*|remov\w*|abandon\w*)\b[^.;]{0,45}\b(pools?|spas?)\b|\b(pools?|spas?)\b[^.;]{0,30}\b(demo\w*|removal|back ?fill\w*|to be (removed|filled|demolished)|shell to be removed)/i;
const POOL_PART = /\bremodel|\brenovat|\bre-?shap|\bportions?\b|\bpartial|\breduc|chang\w* the dimension|\bconver/i; // part of it goes, the pool stays

// ---- open space and outdoor rooms. A roofed porch or balcony is a cover, not an open space.
const ROOFED = new RegExp(String.raw`\b${COVER}\b|\b(patio|deck|porch|balcony|terrace)s? (cover|roof|awning|trellis(?:es)?|pergola|enclosure|room|door|slider|light|fan|heater|furniture)s?\b|\bporch(es)?\b`, 'gi');
const OPEN_ROOM = String.raw`(?:roof ?top (?:deck|terrace)|roof ?deck|sun ?deck|view deck|pool ?deck|decks?|patios?|balcon(?:y|ies)|terraces?|courtyards?)`;
const OLD_ROOM = new RegExp(`${OLD}${OPEN_ROOM}\\b`, 'gi');
const REDO = new RegExp(String.raw`\b(?:replac\w*|rebuil\w*|re-?construct\w*|extend\w*|extension|enlarg\w*|expand\w*|remov\w* ?(?:and|&) ?replac\w*)\b[^.;]{0,30}\b${OPEN_ROOM}\b`, 'i');
const OPEN_SIZE = new RegExp(String.raw`\b\d[\d,.]*\s*(?:sq\.? ?\/?ft\.?|sqft|sf|s\.f\.)\s+(?:of\s+)?(?:(?:open|uncovered|wood|new|attached|raised|rear|concrete|roof)\s+)*${OPEN_ROOM}\b|\b(?:uncovered|unroofed|elevated|raised|wood(?:en)?|open|detached)\s+(?:(?:rear|concrete|wood|front|side|high|roof)\s+)*${OPEN_ROOM}\b|\b${OPEN_ROOM} (?:addition|extension)\b`, 'i'); // a raised deck, in the permit's own words. slop-check: ignore
// Under 80 sq ft is a landing or a step-out balcony: no room for a table, nothing to shade.
const ROOM_SIZES = [new RegExp(String.raw`\b(\d[\d,.]*)\s*(?:sq\.? ?\/?ft\.?|sqft|sf|s\.f\.)\s+(?:[\w()/]+\s+){0,3}?${OPEN_ROOM}\b`, 'gi'), new RegExp(String.raw`\b${OPEN_ROOM}\b[^.;,\d]{0,20}(\d[\d,.]*)\s*(?:sq\.? ?\/?ft\.?|sqft|sf|s\.f\.)`, 'gi')];
const onlyLandings = (t) => { const n = ROOM_SIZES.flatMap((re) => [...t.matchAll(re)].map((m) => parseFloat(m[1].replace(/,/g, '')))).filter((x) => x > 0); return n.length > 0 && Math.max(...n) < 80; };
const OUT_NO = new RegExp([String.raw`roof deck(?:ing)? (?:sheathing|repair|plywood|replacement)|down to (?:the )?(?:wood |plywood )?deck|deck mud|metal deck|parking deck|\bdecking\b|location[- ]?patio|\bover (?:the |an? |\(e\) |existing )*(?:patio|porch|deck)`,
  String.raw`\b(?:demo\w*|remov\w*)\b(?! ?(?:and|&) ?replac)${GAP}{0,30}\b(?:patio|balcon\w*|decks?)`,
  String.raw`\b(?:decks?|balcon(?:y|ies)|patios?) ?(?!and\b|&|with\b|w\/|,)(?:[\w-]+ ){0,1}(?:rails?|railings?|guard\w*|boards?|joists?|coat\w*|waterproof\w*|membrane|flash\w*|drain\w*|stairs?|footings?|posts?|beams?|ledger|surfac\w*|finish\w*|framing|sheathing|plywood|maintenance)\b`,
  String.raw`\b(?:waterproof\w*|re-?seal\w*|coat\w*|re-?surfac\w*|maintenance|repair\w*|dry ?rot|termite)\b[^.;]{0,45}\b(?:balcon\w*|decks?|patios?)`].join('|'), 'gi');
// A deck or patio being torn out is not a new one: "Demolition of (E) 257 SF patio".
const OPEN_GONE = new RegExp(String.raw`\b(?:demo\w*|remov\w*|tear\w* (?:out|off|down))\b${GAP}{0,80}?\b${OPEN_ROOM}\b`, 'gi');
const OUTKITCHEN_GONE = new RegExp(String.raw`\b(?:demo\w*|remov\w*)\b${GAP}{0,60}?\b(?:outdoor (?:kitchen|fireplace|living|dining)|bbq|barbe[cq]ue|fire ?pits?)\b`, 'gi');
const OUTKITCHEN = /outdoor (kitchen|fireplace|living|dining)|\bbbq\b|barbe[cq]ue|\bfire ?pits?\b|al fresco/i;

// ---- rooms, glass and walls
const NOT_ADDED = /\b(no|without|not) (new |added |additional |any )*(floor area|sq|square|addition|bedroom)\w*|\badd\w*( of)? (an? |the |new |one |two |\(n\) |\(\d\) |\d |half |full |powder |walk-?in |storage |linen |laundry |master |\(e\) )*(closets?|bath\w*|powder rooms?|laundry( room)?|showers?|toilets?|sinks?|walls?|windows?|doors?|beams?|posts?|shear walls?|outlets?|lights?|islands?)\b|\bwithin (the )?(\(e\)|existing)( \w+){0,3}/gi;
const ADD = /\baddition\b|\bextension (of|to) (the |\(e\) |existing |main )*(house|dwelling|residence|sf[dr])\b|\badd(ing|ed)?\b[^.;,]{0,30}\b(\d[\d,.]* ?(sq|sf|s\.f)|stor(y|ey)|(second|2nd|first|1st) floor|bedrooms?|family room|living|floor area|master|primary|suite)|\bsecond (floor|story) add|(\bnew\b|\(n\))[^.;]{0,15}\b\d[\d,.]* ?(sq\.? ?\/?ft\.?|sf|s\.f\.)[^.;]{0,20}\b(living|fl(oo)?r|stor(y|ey)|bed ?rooms?|family room|suite)\b/i;
const OLD_ADU = /(\(e\)|\bexisting)\s+(detached |attached |det\.? |att\.? |\d[\w.,]* |sq\.? ?ft\.? |sf )*(j?adu\b|accessory dwel+ing unit)/gi;
const SIZED_OPEN = new RegExp(String.raw`\b\d[\d,.]* ?(?:sq\.? ?\/?ft\.?|sqft|sf|s\.f\.) (?:of )?(?:(?:open|front|rear|side|back|covered|attached|detached|new|\(n\)) )*(?:${OPEN_ROOM}|porch(?:es)?|${COVER})\b[^.;,]{0,25}`, 'gi');
export const ADU = /\bj?adu|\ba\.d\.u\.?|access[oa]ry dwel+i?n?g|\bgarage conversion|\bconver\w* (?:[^.;]{0,40}\b)?garages?\b(?! door)[^.;]{0,60}\b(to|into)\b|\bconver\w* (?:[^.;]{0,40}\b)?garages?\b[^.;]{0,30}$|\bgarages?\b[^.;]{0,25}\b(to|into)\b[^.;]{0,20}\b(dwelling|unit|living)/i;
// Two homes or more where there was one: an investor's project, so the letter goes to an owner.
export const UNITS = /\bper sb ?$|\bcreat\w* (an? |the |new |\(n\) |[23][- ]story )*(duplex|triplex|fourplex)\b|\bsb ?-?9\b|\bsenate bill 9\b|\b(two|2)[- ]unit (development|project|dwelling)|65852\.21|65852\.2 ?\(e\) ?\(1\) ?\(d\)|66323[ .(]*a[ .)(]*(3|4)\b|\b(conver\w*|creat\w*|chang\w*)\b[^.;]{0,70}\b(to|into|a|an|new|\(n\)) (a |an |new |\(n\) |[23][- ]story )*(duplex|triplex|fourplex|(two|2|three|3)[- ](family|units?)\b)|(\bnew\b|\(n\)|\bproposed?\b|\bconstruct\w*)(?:(?!\bexist)[^.;()]){0,40}\b(duplex|triplex|fourplex)\b|\b([2-9]|two|three) ?-?\(?(detached |attached |new |\(n\) |units? )*(adu'?s?|accessory dwelling units?)\b|\b(adu|accessory dwel+ing unit)(?: |(?=#))(\(?# ?|no\.? ?)?[2-9]\b(?! ?-?(bed|bd|bath|stor|car|of|sf|sq|x))|\b(second|2nd) (adu|(dwelling )?unit)\b|\bpools? for the duplex/i;
const HAD_UNITS = /(\(e\)|existing)[^.;]{0,20}\bduplex[^.;]{0,40}\b(to|into)\b[^.;]{0,20}single/i;
const SAME_SIZE = /\bsame\b[^.;]{0,20}\b(size|location|opening|type)|no changes? (to|in|of) [^.;]{0,25}(size|location|opening|shape)|like[- ]for[- ]like|\bretro-?fit|\bin[- ]kind\b|size for size|change-? ?outs?\b|block frame/i;
const GLASS = String.raw`(?:(?:sliding|slider|french|bi-?fold(?:ing)?|folding|multi-?slide|pocket|pivot|glass|patio|panoramic|nano)[\w\s-]{0,18}(?:doors?|walls?|systems?)|sliders?|glass walls?)`;
const WIDER = /\b(enlarg\w*|widen\w*|larger|bigger|wider)\b[^.;]{0,45}\b(windows?|doors?|openings?|sliders?)\b|\b(windows?|doors?|openings?)\b[^.;]{0,25}\b(enlarg\w*|widen\w*|larger|bigger)\b|(\bnew|\(n\)) (window |door |exterior )?openings?\b|\b(replac\w*|chang\w*|conver\w*)\b(?:(?!\bdoors?\b)[^.;]){0,45}\bwindows?\b(?:(?!\bdoors?\b)[^.;]){0,20}\b(with|to|into)\b(?:(?!\bwindows?\b)[^.;]){0,35}\bdoors?\b|\bdoors?\b[^.;]{0,12}\b(to|into|with)\b[^.;]{0,20}\b(folding|bi-?fold|multi-?slide)/i;
const OPENINGS = /\bwindows?\b|\b(sliding|french|bi-?fold(ing)?|folding|patio|entry|exterior|glass) doors?\b|\bdoors?\b.{0,25}(change|replace)|sliding glass (wall|door)/i;
const EXTERIOR = /re-?stucco|\bexterior (stucco|siding)\b|\b(new|\(n\))\s+(\w+ ){0,2}(stucco|siding)|\b(replac\w*|install\w*|add\w*)\b[^.;]{0,30}\b(stucco|siding)|\b(stucco|siding)\b[^.;]{0,15}\b(replac\w*|install\w*|throughout|entire|over|application|system)|\b([2-9]\d\d|\d{1,2},?\d{3}) ?\)? ?sq\.? ?ft\.? (of )?(\w+ )?(stucco|siding)\b|exterior (remodel|renovation|alteration|finish|facelift|upgrade)s?|fa[cç]ade|(interior (and|&) exterior|exterior (and|&) interior) (remodel|renovation|alteration)/i;
const NO_EXTERIOR = /\b(no|not) [^.;,]{0,30}\b(exterior|stucco|siding|fa[cç]ade)\b[^.;,]{0,20}|\b(patch\w*|repair\w*)\b[^.;]{0,25}\b(stucco|siding)|\b(stucco|siding)\b[^.;]{0,12}\b(re-?patch\w*|patch\w*|repair\w*)/gi;
const SMALL_AREA = /stucco[^.]{0,60}\.? ?area ?= ?(\d{1,2}|1\d\d) ?sq/i; // a patch under 200 sq ft
const MAJOR = /major (\w+ )?remodel|whole[- ]house (remodel|renovation)|(complete|full|entire) (interior )?(remodel|renovation)|\bgut\b/i;
const HOUSE = /\b(s\.?f\.?[dr]\b\.?|single[- ]?family?|one[- ]family|dwel+ing|residence|house|duplex|tract home|manufactured home|mobile home)\b|\b(new|\(n\)) (one|two|three|[123])[- ]?stor(y|ey)\b/i;
const NOT_HOUSE = /\b(garages?|carports?|storage|shed|rec(reation)? ?room|recroom|workshop|barn|agricultur\w*|metal building|pool house|accessory (building|structure|living)|bonus room|patio|trellis|pergola|cabana|extension|foundation only|generator|bath ?room)\b/i;
// The house comes down except for a short piece of wall or footing, then a new one goes up. Read from
// the last removing word before "except" or "keep": that part must name the house, and the part
// after it a measure, a footing or one wall. "Keep all exterior walls" is an ordinary remodel.
const STUB_WORD = /\b(exce(p\w*)?|exempt|exclud\w*|keep(ing)?)\b/gi, STUB_VERB = /\b(remov\w*|demo\w*|major (\w+ (and |& )?)?remodel\w*)\b/gi;
const STUB_HOUSE = /\bs\.?f\.?[dr]\b|single[- ]family|dwel+ing|\bhouse\b|residence|\bbuilding\b|\b\d{3,4} ?s\.?f\b|^major/i, STUB_NOT = /\b(garage|pool|shed|carport)\b/i, STUB_ALL = /\bs\.?f\.?[dr]\b|single[- ]family|dwel+ing|residence|\bentire\b/i;
const STUB_PART = /\d ?('|"|ft|lf|feet|linear)|\b(one|a|single|small|portions?|part) [^.;]{0,25}\b(walls?|foot\w*|foundation)|\bfooting|\bfoundation|^\s*(for )?(an? )?(small )?portions?\b|^\W*$/i;
const ONLY_WALL = /\bonly\b[^.;]{0,40}\b(walls?|foundations?|footings?)\b[^.;]{0,30}\bto remain/i;
export function leavesOnlyAWall(t) {
  for (const m of t.matchAll(STUB_WORD)) {
    const verb = [...t.slice(0, m.index).matchAll(STUB_VERB)].pop(); if (!verb) continue;
    const head = t.slice(verb.index, m.index), tail = t.slice(m.index + m[0].length, m.index + m[0].length + 70);
    if (head.length < 190 && STUB_HOUSE.test(head) && !(STUB_NOT.test(head) && !STUB_ALL.test(head)) && STUB_PART.test(tail)) return true;
  }
  return ONLY_WALL.test(t) && STUB_HOUSE.test(t);
}
// A rebuild this large leaves the house empty for months. Los Angeles asks for sprinklers throughout
// when most of a house is rebuilt, so that line on an addition or remodel is as good as the words.
const SPRINKLED = /nfpa|sprinkler/i, NOT_SPRINKLED = /non-? ?sprinkler|\bno (fire )?sprinkler|\bnot (fire )?sprinkler/i, BIG_WORDS = /\bmajor (\w+ )?(and )?(remodel|alteration|addition)/i;
const UPWARD = /(second|2nd|two|2)[- ]?(stor(y|ey)|floor)\b[^.;]{0,25}\badd|\badd\w*[^.;]{0,30}\b(second|2nd|two|2)[- ]?(stor(y|ey)|floor)|(creat\w*|into|to)( an?)?( new| \(n\))? (two|2)[- ]?stor(y|ey)/i;
// A builder's plot: the house is stock until it is sold.
const PLOTS = /small[- ]lot subdivision|\bsb ?-?1123\b|\btentative tract|\bvtt[- ]?\d|\btract ?\d{4}-\d|\btract (map|no)\b/i;
const WALLS = /retaining wall|block wall|masonry (fence|wall)|\bfence\b|\bshoring\b/i;

export const PUBLIC_WORK = /\b(county|public|city) (library|libraries|parks?|hall|pool)\b|\bpublic restrooms? (building|facility)\b|\bcommunity park\b|\brecreation and parks\b|\bfire station\b|\bpolice\b|\bschool district\b|\blausd\b|\bmetro (station|line)\b|\bcivic center\b|\bsports complex\b|\bmunicipal\b|\brecreation center\b|\b(la|los angeles|orange) county (library|probation|dpss|sheriff|public works)\b/i;

export function classify({ gate, text, sub = 'home', stage = 'issued', valuation = 0 }) {
  const raw = unmark(text);
  let t = raw; for (const b of BOILER) t = t.replace(b, ' ');
  const out = { drop: null, tier: 0, tags: [], shadeJob: false, openCover: false, hasPool: HAS_POOL.test(raw), poolGone: false, units: false, takenDown: false, rebuild: false, fire: gate === 'fire' || FIRE.test(raw) };
  const tag = (x, yes = true) => { if (yes && !out.tags.includes(x)) out.tags.push(x); };
  const quiet = ['reroof', 'trade', 'solar'].includes(gate), supp = SUPP.test(raw);

  // Read before anything is dropped: the model uses these on every permit of a property.
  out.units = (UNITS.test(t) || (gate === 'new' && /\b(duplex|triplex|fourplex)\b/i.test(t) && !/(\(e\)|\bexisting)[^.;]{0,20}\b(du|tri|four)plex/i.test(t))) && !HAD_UNITS.test(t);
  out.takenDown = leavesOnlyAWall(t);
  // A reshape, a spa added or moved, or a repair of a pool that is already there is pool work, not a new pool.
  const water = t.replace(POOL_THING, ' '), builds = makes(water, POOL), sized = water.replace(/\bno change\w*[^.;]{0,30}\b(size|shape|dimensions?|location)\b/gi, ' '), shape = /\b(new|\(n\))\s+(swimming |gunite |shotcrete |in-?ground )?pool\b/i.test(water) || ((POOL_SHAPE.test(sized) || ADD_SPA.test(sized)) && !OLD_POOL.test(water));
  out.poolGone = POOL_GONE.test(water) && !builds && !POOL_PART.test(t);

  if (out.fire) return { ...out, drop: 'fire_rebuild' };
  if (gate === 'demo') return { ...out, drop: 'demolition' };
  if (gate === 'grading') return { ...out, drop: 'site_work' };
  if (gate === 'sign') return { ...out, drop: 'sign_only' };
  if (gate === 'event' || TEMP.test(t)) return { ...out, drop: 'temporary' };
  if (PUBLIC_WORK.test(t)) return { ...out, drop: 'government' };
  if (PLOTS.test(t)) return { ...out, drop: 'builder_stock' };

  // Covers. A cover that is being replaced is a new cover; one that only goes away leaves a patio in the sun.
  const tShade = t.replace(NOT_SHADE, ' ').replace(THERE_NOW, ' '), alone = t.replace(ONLY_SHADE, ' ').replace(AT_HOUSE, ' ').replace(OLD_ADU, ' '), bigger = BIGGER.test(alone);
  const going = COVER_GONE.test(t) && !OFF_PLAN.test(t), gone = t.replace(COVER_GONE, ' ').replace(OLD_COVER, ' ');
  const again = SWAPPED.test(t) || makes(gone.replace(NOT_SHADE, ' '), COVER), enclosed = ENCLOSE.test(t);
  tag('cover_removed', going && !again);
  tag('patio_enclosed', enclosed);
  const cover = (SHADE.test(tShade.replace(TAKEN_OUT, ' ')) || (going && again) || gate === 'patio') && !(going && !again) && !OFF_PLAN.test(t) && !(enclosed && !makes(t.replace(ENCLOSE, ' '), COVER));
  const fresh1 = tShade.replace(OLD_COVER, ' ').replace(TAKEN_OUT, ' '), openHere = OPEN_COVER.test(fresh1) && !ROOFED_OVER.test(fresh1);
  if (cover && (gate === 'patio' || !bigger)) { out.shadeJob = true; out.openCover = OPEN_COVER.test(fresh1) && (!SOLID.test(fresh1) || /lattice|open[- ]beam/i.test(fresh1)); }
  // Inside a larger job only a new cover counts: many re-roofs and remodels just name the one that is there.
  else if (cover && !quiet) tag(openHere ? 'trellis_in_scope' : 'covered_in_scope', (going && again) || makes(tShade.replace(OLD_COVER, ' '), COVER, 70) || (['new', 'addition'].includes(gate) && new RegExp(`\\b${COVER}\\b`, 'i').test(tShade.replace(OLD_COVER, ' ').replace(TAKEN_OUT, ' '))));

  if (out.poolGone) { if (gate === 'pool' || !out.tags.length) return { ...out, drop: 'pool_removed' }; }
  else if (gate === 'pool') { const word = new RegExp(`\\b${POOL}\\b`, 'i'), beside = word.test(t) && !word.test(water), changed = supp || beside || REOPENED.test(t) || POOL_FIX.test(water); if (cover && !new RegExp(`\\b${POOL}\\b`, 'i').test(water.replace(/\bfor (the |\(e\) |existing )*pool\b/gi, ' '))) { /* a cabana or trellis by the pool */ } else { out.shadeJob = false; tag(!beside && (shape || (builds && !POOL_FIX.test(water)) || !changed) ? 'pool' : 'poolwork'); } }
  else if (builds && !quiet) tag('pool');
  else if (new RegExp(`\\b${POOL}\\b`, 'i').test(water) && POOL_FIX.test(water) && /\bpool\b[^.;]{0,40}(remodel|renovat|repair|re-?plaster)|(remodel|renovat\w*|repair|re-?plaster\w*)[^.;]{0,40}\bpool\b/i.test(water)) tag('poolwork');

  // Open space. Covers, existing decks and deck repairs come out of the text first.
  const open = t.replace(ROOFED, ' ').replace(OUT_NO, ' '), fresh = open.replace(OLD_ROOM, ' ').replace(OPEN_GONE, ' ');
  if (!quiet && !out.shadeJob && !enclosed) tag('outdoor_room', (REDO.test(open) || makes(fresh, OPEN_ROOM) || OPEN_SIZE.test(fresh)) && !onlyLandings(open));
  if (OUTKITCHEN.test(t.replace(OUTKITCHEN_GONE, ' '))) tag(sub === 'com' ? 'outdoor_dining' : 'outdoor_kitchen');

  // Rooms. In a job with an ADU the added floor belongs to the ADU.
  const adu = ADU.test(t.replace(OLD_ADU, ' ')), grow = t.replace(NOT_ADDED, ' ').replace(SIZED_OPEN, ' ');
  tag('adu', adu);
  tag('addition', !quiet && !adu && gate !== 'pool' && !ONLY_OUT.test(t) && (out.shadeJob ? ADD.test(alone.replace(NOT_ADDED, ' ')) : gate === 'addition' || ADD.test(grow)));
  if (!quiet && gate !== 'pool' && OPENINGS.test(t)) tag(WIDER.test(t) || (!SAME_SIZE.test(t) && makes(t.replace(/\breplac\w*/gi, ' '), GLASS, 30)) ? 'openings' : 'openings_small');
  tag('exterior', !quiet && EXTERIOR.test(t.replace(NO_EXTERIOR, ' ')) && !SMALL_AREA.test(t));
  tag('major', !quiet && MAJOR.test(t));
  tag('legalize', LEGAL.test(t) || REOPENED.test(t));
  out.rebuild = stage !== 'done' && !quiet && (out.tags.includes('addition') || out.tags.includes('major')) && ((SPRINKLED.test(t) && !NOT_SPRINKLED.test(t)) || BIG_WORDS.test(t) || (valuation >= 150000 && (UPWARD.test(t) || out.tags.includes('major'))) || valuation >= 250000);

  if (gate === 'new' && !out.shadeJob && !out.tags.includes('pool')) {
    // The house itself, once the ADU and the words for "at the (E) house" are set aside.
    const self = t.replace(/\b(attached |detached |att\.? |det\.? )?(j?adu\w*|a\.d\.u\.?|access[oa]ry dwel+i?n?g( unit)?)/gi, ' @ ').replace(/(\(e\)|\bexisting\b|\bmain\b)[^.;@]{0,25}\b(s\.?f\.?[dr]|dwelling|residence|house)\b/gi, ' ');
    const main = adu ? /(\bnew\b|\(n\)|\bproposed?\b|\bconstruct\w*|\bbuil[dt]\b)[^.;@]{0,70}\b(s\.?f\.?[dr]\b|single[- ]?family|dwel+ing|residence|house)\b/i.test(self)
      : HOUSE.test(self) && !(NOT_HOUSE.test(self) && !/\b(s\.?f\.?[dr]|single[- ]?fam\w*|dwel+ing|residence|duplex)\b/i.test(self));
    if (main && !out.units) tag('newhome'); else if (!adu && !out.units) tag('accessory');
    if (stage !== 'done' && (main || adu || out.units)) return { ...out, drop: 'early_build' };
  }
  // Signed off after being taken down to one wall: that is a new home, whatever the permit calls it.
  if (out.takenDown && stage === 'done') tag('newhome');
  if (out.tags.includes('newhome')) out.tags = out.tags.filter((x) => !['addition', 'major', 'adu', 'exterior', 'openings', 'openings_small'].includes(x)); // one project, one tag

  const T1 = ['pool', 'outdoor_room', 'outdoor_kitchen'];
  // A new cover that is the only thing that counts in a larger job: read it as a cover job.
  if (out.tags.some((x) => /_in_scope$/.test(x)) && !out.tags.some((x) => [...T1, 'addition', 'openings', 'exterior', 'major', 'poolwork', 'cover_removed', 'patio_enclosed', 'newhome'].includes(x)) && !adu && !out.units) { out.shadeJob = true; out.openCover = openHere; out.tags = out.tags.filter((x) => !/_in_scope$/.test(x)); }
  const T2 = ['addition', 'openings', 'exterior', 'major', 'poolwork', 'cover_removed', 'covered_in_scope', 'trellis_in_scope', 'patio_enclosed'];
  const has = (list) => out.tags.some((x) => list.includes(x));
  if (stage !== 'done' && !out.shadeJob && has(T1) && NEW_BUILDING.test(t) && !REOPENED.test(t)) return { ...out, drop: 'early_build' };
  if (supp && !(gate === 'pool' || has(T1) || out.shadeJob)) return { ...out, drop: 'supplemental' };
  tag('supplemental', supp);
  const paperwork = out.tags.includes('legalize') && !out.tags.includes('cover_removed') && !(gate === 'pool' && !/expired permit/i.test(t));
  if (out.shadeJob) { if (stage === 'done' || out.tags.includes('legalize')) { tag('cover_built'); out.tier = 3; } else out.tier = 1; } // already up: nobody needs another
  else if (stage === 'done' && out.tags.includes('newhome') && !paperwork) out.tier = 1;
  else if (has(T1) && !paperwork) out.tier = 1;
  else if ((has(T2) || (stage === 'done' && adu)) && !paperwork) out.tier = 2;
  else if (gate === 'wall' || (WALLS.test(t) && !out.tags.length)) return { ...out, drop: 'site_work' };
  else out.tier = 3;
  return out;
}

// ------------------------------------------------------------ each source's own type fields
export const gateLA = (r) => {
  const pt = r.permit_type || '', ud = r.use_desc || '', d = r.work_desc || '';
  if (/Demolition/.test(pt) || ud === 'Demolition' || ud === 'Sign Demolition') return 'demo';
  if (pt === 'Grading' || /^Grading|Shoring/.test(ud)) return 'grading';
  if (pt === 'Sign') return 'sign';
  if (pt === 'Swimming-Pool/Spa' || /^Pool\/Spa/.test(ud)) return 'pool';
  if (/Patio Cover|Carport/.test(ud)) return 'patio';
  if (/Retaining Wall|Fence Wall/.test(ud)) return 'wall';
  if (/^\W*re-?roof/i.test(d) || (/re-?roof with class a/i.test(d) && d.length < 520 && !/window|door|stucco|remodel|addition/i.test(d))) return 'reroof';
  if (pt === 'Bldg-New') return 'new';
  if (pt === 'Bldg-Addition') return 'addition';
  if (/^Nonbldg/.test(pt)) return 'misc';
  return 'alter';
};
export const subLA = (r) => (r.permit_sub_type === '1 or 2 Family Dwelling' ? 'home' : r.permit_sub_type === 'Apartment' ? 'multi' : 'com');

export const gateEPIC = (r) => {
  const c = r.CASENAME || '', w = r.WORKCLASS_NAME || '', d = r.DESCRIPTION || '';
  if (/Disaster/.test(c)) return 'fire';
  if (/Pool\/Spa/.test(c)) return 'pool';
  if (/Demolition/.test(w)) return 'demo';
  if (/Retaining Wall|Fence/.test(w)) return 'wall';
  if (/Special Purpose/.test(w)) return 'event';
  if (/Sign/.test(w)) return 'sign';
  if (/Solar|Express/.test(c)) return 'solar';
  if (/Grading/.test(c)) return 'grading';
  if (/Electrical|Plumbing|Mechanical|Sewer/.test(c)) return 'trade';
  if (/^(New|Tract Home)$/.test(w)) return 'new';
  if (/Repair\/Replacement/.test(w)) return /re-?roof|tear.?off|shingle|\bsqs?\b|tile (relay|reset)|roof replace/i.test(d) ? 'reroof' : 'alter';
  return 'alter';
};
export const subEPIC = (r) => (/Commercial/.test(r.CASENAME) ? 'com' : /Multifamily/.test(r.CASENAME) ? 'multi' : 'home');

export const gateANA = (r) => {
  const t = r.typeofwork || '', c = r.casenumber || '';
  if (/^SGN/.test(c)) return 'sign';
  if (/Demolition/.test(t)) return 'demo';
  if (/^SWI/.test(c) || /Pool/.test(t)) return 'pool';
  if (/^\W*site work\b/i.test(r.text || '')) return 'wall'; // car parks, bins and light poles, whatever the type says
  if (/Reroof/.test(t)) return 'reroof';
  if (/Trade Only|EV Charger|Seismic/.test(t)) return 'trade';
  if (/Photovoltaic/.test(t)) return 'solar';
  if (/Patio Cover/.test(t)) return 'patio';
  if (/Retaining|Trash|Light \/ Flag|Antenna|Storage Racks/.test(t)) return 'wall';
  if (/New (Residential|Commercial) Construction/.test(t)) return 'new';
  if (/^\W*residential (remodel|repair|alteration)/i.test(r.text || '')) return 'alter';
  if (/Addition/.test(t)) return 'addition';
  return 'alter';
};
export const subANA = (r) => (/Single Family/.test(r.comres || '') ? 'home' : /Multi/.test(r.comres || '') ? 'multi' : /Commercial/.test(r.comres || '') ? 'com' : /^SWI/.test(r.casenumber || '') && !/ada lift|tract|community|hoa|apartment|hotel|clubhouse/i.test(r.description || '') ? 'home' : 'com');

// Sources with no type field, or a thin one: the words decide.
export function gateText(d) {
  if (/^\W*(online\W*)?(building\W*)?(demo(lish|lition)?|removal of)\b/i.test(d) && !/install|\bnew\b|\(n\)|replace|remodel|construct|addition|convert/i.test(d)) return 'demo';
  if (/^\W*(online\W*)?(plumbing|electrical|mechanical)\b|water heater|furnace|\bhvac\b|\ba\/?c (unit|condenser)|condens(er|ing)|re-?pipe|sewer|gas line|panel upgrade|ev charg/i.test(d) && !/addition|remodel|\bpool\b|patio/i.test(d)) return 'trade';
  if (/re-?roof|tear ?off|roof(ing)? replace|shingle/i.test(d) && !/addition|remodel|window|patio cover|new construction/i.test(d)) return 'reroof';
  if (/\bsolar\b|photovoltaic|\bpv\b|powerwall|\bess\b|\bk\.?w\b/i.test(d) && !/addition|remodel|new construction/i.test(d)) return 'solar';
  if (/new construction of|\bnew\b.{0,40}\b(sf[dr]|single[- ]family|residence|dwelling|house)\b/i.test(d) && !/\baddition\b/i.test(d)) return 'new';
  if (/\baddition\b/i.test(d)) return 'addition';
  return 'alter';
}
const gateSM = (r) => {
  const t = r.permit_sub_type || '', c = `${r.class_code || ''} ${r.class_code_description || ''}`;
  if (/sign/i.test(t)) return 'sign';
  if (/demol/i.test(t)) return 'demo';
  if (/pool|spa\b/i.test(t)) return 'pool';
  if (/roof/i.test(t)) return 'reroof';
  if (/solar|photovolt/i.test(t)) return 'solar';
  if (/grading|shoring/i.test(t)) return 'grading';
  if (/^(electrical|plumbing|mechanical|fire)/i.test(t)) return 'trade';
  if (/\b10\d\b/.test(c)) return 'new';
  return gateText(r.text);
};
const gateBH = (r) => {
  const t = r.permit_type || '';
  if (/Demolition/.test(t)) return 'demo';
  if (/Pool/.test(t)) return 'pool';
  if (/Roofing/.test(t)) return 'reroof';
  if (/Solar/.test(t)) return 'solar';
  if (/Grading|Shoring/.test(t)) return 'grading';
  if (/Fence/.test(t)) return 'wall';
  if (/Sign/.test(t)) return 'sign';
  const g = gateText(r.text); return g === 'trade' ? 'alter' : g;
};
const subPAS = (r) => (/^BLDMF/.test(r.case) ? 'multi' : /^BLD(NR|MU)/.test(r.case) ? 'com' : 'home');

// Type fields are saved on the record as f.types, so a changed gate needs no new pull either.
const la = { sub: subLA, gate: (r) => gateLA({ ...r, work_desc: r.text }) };
const READ = {
  la_permits: la, la_submitted: la, la_cofo: la,
  epic: { sub: subEPIC, gate: (r) => gateEPIC({ ...r, DESCRIPTION: r.text }) },
  anaheim_permits: { sub: (r) => subANA({ ...r, description: r.text }), gate: gateANA },
  santa_monica: { sub: (r) => (/Commercial/i.test(r.permit_type) ? 'com' : +r.number_of_units > 4 ? 'multi' : 'home'), gate: gateSM },
  beverly_hills: { sub: () => '', gate: gateBH },
  pasadena: { sub: subPAS, gate: (r) => gateText(r.text) },
  placentia: { sub: (r) => (/tenant improvement|\bsuite\b|restaurant|storefront|\bt\.?i\.?\b/i.test(r.text) ? 'com' : /\bapartments?\b|\bcondo/i.test(r.text) ? 'multi' : 'home'), gate: (r) => gateText(r.text) },
};

// ------------------------------------------------------------ labels
export const LABEL = { pool: 'New pool or spa', outdoor_room: 'New deck, patio or balcony', outdoor_kitchen: 'Outdoor kitchen or fire feature', newhome: 'New home signed off', shade: 'Patio cover, pergola or carport', addition: 'Addition', cover_removed: 'Patio cover taken down', covered_in_scope: 'Covered patio in a larger job', trellis_in_scope: 'Trellis in a larger job', patio_enclosed: 'Patio being enclosed', openings: 'Windows and doors', exterior: 'Exterior finish', major: 'Whole-house remodel', poolwork: 'Pool work', adu: 'ADU or garage conversion', buildout: 'Build-out permit' };
const BEST = ['newhome', 'pool', 'outdoor_room', 'outdoor_kitchen', 'shade', 'cover_removed', 'openings', 'poolwork', 'addition', 'adu', 'exterior', 'patio_enclosed', 'major', 'covered_in_scope', 'trellis_in_scope'];
const labelOf = (c, gate) => {
  if (c.shadeJob) return LABEL.shade;
  const t = c.tier < 3 && BEST.find((x) => c.tags.includes(x)); if (t) return LABEL[t];
  return gate === 'reroof' ? 'Re-roof' : gate === 'solar' ? 'Solar' : c.tags.includes('adu') ? LABEL.adu : c.tags.includes('openings_small') ? 'Same-size windows' : 'Other permit';
};

// ------------------------------------------------------------ commercial permits (section 6.3)
const NOT_DINING = /\b(grab|panic|roll|crash|monkey|pull|towel|tie|re|flat|anchor|wet|side|j|t|clearance|height|snack|speed|head(ache)?) ?-?bars?\b|\bbars? (joist|grat)\w*|#\d+ bars?|wine (storage|room|cellar)|dining room (set|table)s?|\bdeli(very|ver)\b/gi;
const BAR = /\b(bar|brewery|brewing|taproom|tap room|tavern|cocktail|lounge|wine)\b/i;
const DINING = /\brestaur\w*|\brestaraunt|\bfood establishment|\bcaf[eé]s?(?![a-z])|\b(coffee|bakery|pizz(a|eria)|grill|eatery|deli|juice|tea|boba|ice cream|yogurt|donuts?|dessert|ramen|noodle|tacos?|food hall|dining|al fresco|taqueria|sushi)\b/i;
const SHOP = /\b(retail|stores?|shops?|(super)?markets?|parlou?r|laundr\w+|boutique|salon|barber|studio|gym|fitness|pharmacy|showroom|gallery|dealership)\b/i;
const FRONT = /store ?front|fa[cç]ade|\bawnings?\b|\bcanop(y|ies)\b|outdoor (dining|seating)|\bpatios?\b|\bparklet|\btrellis|\bpergola|al fresco|\bcourt ?yard|\blanais?\b|\b(roof ?top|sunset|sun) ?(deck|terrace|bar)s?\b|re-?stucco|exterior (remodel|renovation|alteration|improvement|upgrade|facelift|cladding|finish)/i;
// Things fixed to a front that are not the front: antennas and video screens.
const NOT_FRONT = /fa[cç]ade (screen|sign\w*|parapet)|\b(antenna|wireless|telecom\w*|small cell|cell site)\b.*/gi;
// "No outdoor dining", "no change to storefront": a thing named only to say it is not part of the job.
const NEGATED = /\b(no|not|without|excluding)\b(?!\.? ?#?\d)[^.,;]*/gi;
// After a change of use only the new use counts.
const CHANGED = /\b(?:ch[an]{2}ge|conver\w*)\b[^.;]{0,40}?\b(?:of|in|the)? ?(?:use|occupancy)\b.*?\b(?:to|into)\b(.*)/i;
// No sun reaches it: inside a terminal, a mall, a hospital or a basement. Upper floors only when no front is named.
const INDOORS = /\b(lax|airport|concourse|400 world way|food court|basement|westfield|medical center|hospital)\b|\bterminal \d|(?<!strip |mini ?-?|outdoor )\bmall\b/i;
const UPSTAIRS = /\b(mezzanine|((2nd|3rd|[4-9]th|\d\dth|second|third|fourth|fifth) (floor|level))|levels? ([2-9]|\d\d)|suite ?#? ?([2-9]\d\d|\d{4}))\b/i;
// Plant and fittings with nothing at the street.
const PLANT = /\b(hvac|rooftop (unit|equipment)|shelving|racking|storage racks?|elevator|escalator|grease interceptor|fire alarm|sprinklers?|parking (stall|lot)s?|re-?strip\w*|generator|antennas?|wireless|kiln)\b/i;
const FIT_OUT = /tenant improve?ment|\binterior (and exterior )?alteration|\balterations? (to|of) (an? )?(\(e\)|existing)|\bt\.?i\b|\bremodel|\brenovat|\bbuild-?out\b|\b(change|conver\w*)\b[^.;]{0,40}\b(use|occupancy)\b/i;
// A new place: a change of use, a named new business, an empty unit, or a food business moving into a plain space.
const PLACE = /\b(ch[an]{2}ge|conver\w*)\b[^.;]{0,40}\b(use|occupancy)\b|\b(new|\(n\)) ([\w'&.-]+ ){0,3}(restaurant|caf[eé]|coffee|bakery|bar\b|retail|store|shop|market|hotel|salon|eatery|dealership|tenant\b(?! improve))|\bnew tenant\b|\bbuild-?out\b|\bvacant\b|\bshell\b|\b(retail|tenant|commercial) space for (?!(an? |the |new )*(non|roof|struct|access|ada\b|interior|partition|wall))/i;
const PLAIN_SPACE = /\b(existing|\(e\)|vacant) (tenant|retail|commercial|office|lease) space/i;
const HOMES = /mixed[- ]use|\bdwelling|\bresidential|\bnew (two|three|four|\d)[- ]?story/i;
const USE = { Restaurant: 'dining', 'Restaurant - Take Out': 'dining', 'Coffee Shop': 'dining', 'Outdoor Dining Area (Al Fresco)': 'dining', Hotel: 'hotel', Retail: 'store' };
function commercial(gate, text, types, stage) {
  const raw = unmark(text), base = classify({ gate: gate === 'new' ? 'alter' : gate, text, sub: 'com', stage });
  const said = raw.replace(NOT_DINING, ' ').replace(NEGATED, ' '), wall = said.replace(NOT_SHADE, ' ').replace(NOT_FRONT, ' ');
  let front = FRONT.test(wall);
  // A restaurant that pays for a tent over its own patio needs cover; an event does not.
  const tent = base.drop === 'temporary' && DINING.test(said) && /outdoor|patio/i.test(said) && !/\bevents?\b|holiday|market|festival/i.test(said);
  let drop = ['fire_rebuild', 'demolition', 'site_work', 'sign_only', 'temporary', 'supplemental', 'government'].includes(base.drop) && !tent ? base.drop : null;
  const moved = CHANGED.exec(said), after = moved && !/\bno change|\bno \w+ change/i.test(raw.slice(0, raw.search(/ch[an]{2}ge|conver/i) + 8)) ? moved[1] : null;
  const t = after === null ? said : after, use = (after === null && USE[String(types.use_desc || '').trim()]) || ((after === null ? PLACE.test(said) && !HOMES.test(said) : true) && SHOP.test(t) ? 'store' : '');
  const eats = BAR.test(t) || DINING.test(t), quiet = ['reroof', 'trade', 'solar'].includes(gate);
  // A café or restaurant that also pours wine is dining; a bar is a place named as one.
  const barish = BAR.test(t) && !(DINING.test(t) && !/\b(bar|brewery|brewing|taproom|tap room|tavern|cocktail|lounge)\b/i.test(t));
  const segment = barish ? 'bar' : DINING.test(t) ? 'dining' : use || (/\bhotel\b|\bmotel\b/i.test(t) ? 'hotel' : /child ?care|day ?care|preschool/i.test(t) ? 'care' : 'store');
  // Someone is putting up the cover: an awning, a canopy, a pergola over outdoor dining, a roof over a patio.
  const covers = base.shadeJob || base.tags.some((x) => /_in_scope$/.test(x)) || /\broof cover\b/i.test(said), shadeJob = covers && !FIT_OUT.test(said);
  const kindOf = shadeJob && segment === 'store' && !SHOP.test(said) && !/store ?front/i.test(said) ? 'other' : segment;
  const place = !shadeJob && !/\bdemis(e|ing)\b/i.test(said) && (PLACE.test(said) || (eats && PLAIN_SPACE.test(said)));
  if (shadeJob) front = false; // the awning is the job, not a reason for another
  if (!drop) {
    if (shadeJob && stage === 'done') drop = 'cover_built';
    else if (INDOORS.test(said) && !/outdoor|\bpatio/i.test(said)) drop = 'no_street_front';
    else if ((gate === 'wall' || (WALLS.test(said) && !FIT_OUT.test(said) && !eats)) && !shadeJob && !/awning|canop|outdoor (dining|seating)/i.test(wall)) drop = 'site_work';
    else if (!shadeJob && (quiet || !(use || front || eats) || (!front && PLANT.test(raw) && !FIT_OUT.test(said)))) drop = 'office_work';
    else if (/\bwarehouse|tilt-?up|\bindustrial\b/i.test(t) && !shadeJob && !eats && !/store ?front|awning|canop|patio/i.test(wall)) drop = 'office_work';
    else if (HOMES.test(said) && !eats && !shadeJob && !/store ?front|awning|canop/i.test(wall)) drop = 'office_work';
    else if (UPSTAIRS.test(said) && !front && !shadeJob) drop = 'no_street_front';
  }
  const tags = [];
  if (!shadeJob && front && (/outdoor (dining|seating)|al fresco|\bparklet/i.test(wall) || (eats && /\bpatios?\b/i.test(wall)))) tags.push('outdoor_dining');
  if (covers && !shadeJob) tags.push(base.openCover || base.tags.includes('trellis_in_scope') ? 'trellis_in_scope' : 'covered_in_scope');
  if (place) tags.push('new_place');
  return { ...base, tags, tier: shadeJob ? 1 : 2, drop, segment: kindOf, front, shadeJob, inside: !front && !shadeJob && !place };
}

export function readPermit(source, f, parcel = null) {
  const r = { ...(f.types || {}), text: f.text || '' }, how = READ[source] || { sub: () => 'home', gate: (x) => gateText(x.text) };
  let sub = how.sub(r);
  if (!sub) sub = !parcel ? 'home' : parcel.useType && parcel.useType !== 'Residential' ? 'com' : /^05/.test(parcel.useCode || '') ? 'multi' : 'home';
  if (sub !== 'multi' && /\bapt\.? ?#? ?\d|\bapartments?\b|\br-?2 occ|\bcommunity pool\b/i.test(r.text)) sub = 'multi';
  const gate = how.gate(r);
  if (sub === 'multi') return { sub, gate, drop: 'multifamily_work', tier: 0, tags: [], shadeJob: false, hasPool: false, fire: f.fire, label: 'Other permit' };
  // A fire note can sit inside asterisks, so it was read before the notes were removed.
  const g = f.fire ? 'fire' : gate;
  // Anaheim opens the text with the resort's own codes, whoever the contractor is.
  const resort = source === 'anaheim_permits' && /^\W*(dlr|dca|dlh|gch|dtd)\b/i.test(r.text);
  if (sub === 'com') { const c = commercial(g, r.text, r, f.stage); if (resort && c.drop !== 'fire_rebuild') c.drop = 'resort_work'; return { sub, gate, ...c, label: c.shadeJob ? LABEL.shade : LABEL.buildout }; }
  const c = classify({ gate: g, text: r.text, sub, stage: f.stage, valuation: f.valuation || 0 });
  if (resort) c.drop = 'resort_work';
  // A finished tract home has no household yet. It comes back as a sale.
  if (source === 'epic' && f.stage === 'done' && /Tract Home/.test(r.WORKCLASS_NAME || '') && !c.drop) c.drop = 'builder_stock';
  return { sub, gate, ...c, label: labelOf(c, gate) };
}
