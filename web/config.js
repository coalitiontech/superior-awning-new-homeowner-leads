// config.js: everything about this client and these sources. Labels, filters, columns,
// record facts, why-now lines, letters, CSV layouts. LEAD-MODEL.md sections 12, 13 and 17
// hold the wording; BRAND.md section 5 holds the line behind each claim in a letter.
window.LEAD_CONFIG = function (data, fmt) {
  const { esc, money, n0, date, short, list, lc } = fmt;
  const M = data.meta || {};
  const CLIENT = M.name || '';
  const LOC = M.locale || 'en-US';
  const monthName = (d, year) => (d ? new Date(d + 'T12:00:00Z').toLocaleDateString(LOC, { timeZone: 'UTC', month: 'long', ...(year ? { year: 'numeric' } : {}) }) : '');
  const dayDiff = (a, b) => Math.round((Date.parse(b) - Date.parse(a)) / 864e5);
  const ageOf = (d) => dayDiff(d, M.asOf);
  const ago = (n) => (n <= 0 ? 'today' : n === 1 ? 'yesterday' : `${n0(n)} days ago`);
  // A fixed data set shows dates only: "6 days ago" would be wrong the day after it was made.
  const FIXED = M.fixed || null;
  const span = (a, b) => `${short(a)} to ${short(b)}`;
  const plural = (n, one, many) => `${n0(n)} ${n === 1 ? one : many}`;
  const SRC = Object.fromEntries((data.sources || []).map((s) => [s.key, s]));
  const srcShort = (k) => (SRC[k] ? SRC[k].short || SRC[k].name : k);
  const srcArea = (k) => (SRC[k] ? SRC[k].area || SRC[k].short || SRC[k].name : k);
  // A lead dated by month only: the source's own window line when it has one, otherwise why the month can start before the window.
  const monthNote = (l) => { const w = (SRC[l.source] || {}).window; const early = ageOf(l.date) > (l.f.win || M.days); return `${srcArea(l.source)} gives the month, not the day${early ? `, so a permit issued in ${monthName(l.date)} can be older than the window above` : ''}.${w ? ` ${w.replace(/[.\s]*$/, '')}.` : ''}`; };
  const SERVICES = data.services || [];
  const SVC = Object.fromEntries(SERVICES.map((s) => [s.id, s]));
  const COMPANIES = (data.contractors || []).map((c) => ({ ...c, company: c.company || c.org || c.name, ids: c.ids || c.leads || [] }));
  const jobsOf = (org) => { const c = COMPANIES.find((x) => x.company === org); return c ? c.ids.length : 1; };

  // ---------------------------------------------------------------- labels
  const winOf = (g, dflt) => { const l = data.leads.find((x) => x.f.group === g); return (l && l.f.win) || dflt || M.days; };
  const SOLD_DAYS = winOf('sold', (SRC.la_sales || {}).days);
  const PERMIT_DAYS = winOf('owner_project', M.days);
  const ocCities = [...new Set(data.leads.filter((l) => l.f.county === 'Orange County' && l.f.audience === 'residential').map((l) => l.city))].sort();
  // Where the Orange County leads come from, counted by the source that dated each lead.
  const KEEP_CASE = new Set(['City', 'County', 'LA', ...data.leads.map((l) => String(l.city || '').split(' ')[0])]);
  const inText = (n) => (/^[A-Z][a-z]+ [a-z]/.test(n) && !KEEP_CASE.has(n.split(' ')[0]) ? n[0].toLowerCase() + n.slice(1) : n);
  const ocFrom = () => {
    const by = (biz) => { const m = new Map(); data.leads.forEach((l) => { if (l.f.county === 'Orange County' && (l.f.audience === 'commercial') === biz) m.set(l.source, (m.get(l.source) || 0) + 1); }); return [...m].sort((a, b) => b[1] - a[1]); };
    const from = (rows) => list(rows.map(([k, n]) => `${inText(SRC[k] ? SRC[k].name : k)} (${n0(n)})`));
    const homes = by(false), biz = by(true), nh = homes.reduce((a, r) => a + r[1], 0), nb = biz.reduce((a, r) => a + r[1], 0);
    if (!nh && !nb) return 'No Orange County leads are on the page.';
    return `Of the ${plural(nh + nb, 'Orange County lead', 'Orange County leads')} on this page, ${nh ? `${plural(nh, 'home comes', 'homes come')} from ${from(homes)}` : 'none is a home'}${nb ? `, and ${plural(nb, 'business comes', 'businesses come')} from ${from(biz)}` : ''}.`;
  };
  const GROUPS = [
    { key: 'owner_project', aud: 'residential', label: 'New owners with a project', tab: 'New owners', sub: `Sold within a year, then a permit or sign-off ${FIXED ? `from ${span(FIXED.from, FIXED.to)}` : `in the last ${PERMIT_DAYS} days`}` },
    { key: 'sold', aud: 'residential', label: FIXED && FIXED.soldFrom ? `Sold ${span(FIXED.soldFrom, FIXED.soldTo)}` : `Sold in the last ${SOLD_DAYS} days`, tab: 'Sold', sub: 'Los Angeles County only: Orange County sales are not in any free public record' },
    { key: 'project', aud: 'residential', label: 'Home projects', tab: 'Projects', sub: 'Pools, decks, patios, additions and finished work' },
    { key: 'dining', aud: 'commercial', label: 'Restaurants and bars', tab: 'Restaurants', sub: 'New places with seating, or a license changing hands' },
    { key: 'business', aud: 'commercial', label: 'Shops and other businesses', tab: 'Shops', sub: 'New shop fronts, hotels and child care' },
  ];
  const GROUP = Object.fromEntries(GROUPS.map((g) => [g.key, g]));
  const PROP = { house: 'Single-family house', townhome: 'Townhome or planned development', unconfirmed: 'Home, type not confirmed', plex: 'Two to four units', mobile: 'Mobile home', unknown: 'Not stated by the city' };
  const PROP_SHORT = { house: 'House', townhome: 'Townhome', unconfirmed: 'Home', plex: '2 to 4 units', mobile: 'Mobile home' };
  const SEGMENT = { dining: 'Restaurant or café', bar: 'Bar, taproom or tasting room', hotel: 'Hotel, club or fitness center', care: 'Child care or school', store: 'Shop or salon', other: 'Other business' };
  const STAGE = { plan: 'In plan check', issued: 'Permit issued', done: 'Work signed off' };
  const DATE_LABEL = {
    sale: (d) => `Sold ${short(d)}`, issued: (d) => `Permit issued ${short(d)}`, signed_off: (d) => `Signed off ${short(d)}`, plan: (d) => `Plans filed ${short(d)}`,
    month: (d) => `Issued in ${monthName(d, true)}`, activity: (d) => `Last activity ${short(d)}`, applied: (d) => `License filed ${short(d)}`, started: (d) => `Location start ${short(d)}`,
  };
  const dateLabel = (l) => (DATE_LABEL[l.f.dateKind] || ((d) => short(d)))(l.date);
  // A permit label in running text: "a permit for ...".
  const WORK = {
    'New pool or spa': 'a new pool or spa', 'New deck, patio or balcony': 'a new deck, patio or balcony', 'Outdoor kitchen': 'an outdoor kitchen', 'Outdoor kitchen or fire feature': 'an outdoor kitchen or fire feature', 'New home signed off': 'a new home',
    'Patio cover, pergola or carport': 'a patio cover, pergola or carport', Addition: 'an addition', 'Patio cover taken down': 'taking down a patio cover', 'Covered patio in a larger job': 'a larger job with a covered patio', 'Trellis in a larger job': 'a larger job with a trellis', 'Same-size windows': 'windows of the same size',
    'Patio being enclosed': 'enclosing a patio', 'Windows and doors': 'windows and doors', 'Exterior finish': 'an exterior finish', 'Whole-house remodel': 'a whole-house remodel', 'Pool work': 'work on a pool',
    'Re-roof': 'a re-roof', Solar: 'solar', 'ADU or garage conversion': 'an ADU or garage conversion', 'Other permit': 'other work', 'Build-out permit': 'a build-out',
  };
  const work = (label) => WORK[label] || lc(label);

  // ---------------------------------------------------------------- reading a lead
  const isHome = (l) => l.f.audience !== 'commercial';
  const ownPermits = (l) => (l.f.permits || []).filter((p) => !p.beforeSale);
  // The permit that made this a lead: the one whose date, source and label match the lead itself.
  // A later stage of the same work wins, so plans that were since signed off are never called "still in plan check".
  const STEP = { plan: 0, issued: 1, done: 2 };
  const trigger = (l) => {
    const type = l.type.toLowerCase(), fit = (p) => (p.date === l.date ? 4 : 0) + (type.includes(p.label.toLowerCase()) ? 3 : 0) + (p.source === l.source ? 2 : 0) + (p.dateKind === l.f.dateKind ? 1 : 0);
    const best = ownPermits(l).reduce((b, p) => (!b || fit(p) > fit(b) ? p : b), null);
    return (best && ownPermits(l).filter((p) => p.label === best.label && STEP[p.stage] > STEP[best.stage]).sort((a, b) => STEP[b.stage] - STEP[a.stage])[0]) || best;
  };
  // A published address can lack a ZIP (the letter gets a [ZIP] blank), or a street number (mailable is false).
  const hasZip = (c) => /\b\d{5}(?:-\d{4})?\s*$/.test(c.address || '');
  const addrNote = (c) => (!c.address ? '' : !hasZip(c) ? 'No ZIP on file' : c.mailable === false ? 'Not a full mailing address' : '');
  const block = (c) => { const p = String(c.address || '').split(/,\s*/); const two = p.length >= 3 ? `${p.slice(0, -2).join(', ')}\n${p.slice(-2).join(', ')}` : p.join(', '); return two + (hasZip(c) ? '' : ' [ZIP]'); };
  // Companies on the lead's permits, the ones with a phone or address first (sort is stable, so record order holds otherwise).
  const partners = (l) => { const cos = l.contacts.filter((x) => x.partner && x.org), reach = (c) => (c.phone || c.address ? 0 : 1); return cos.slice().sort((a, b) => reach(a) - reach(b)); };
  const household = (l) => l.contacts.find((c) => c.mailName) || {};
  // Looked up once per lead: every filter change asks for these again.
  const once = (fn) => { const seen = new Map(); return (l) => { let v = seen.get(l); if (v === undefined) { v = fn(l); seen.set(l, v); } return v; }; };
  const company = once((l) => l.contacts.find((c) => c.org && c.partner) || l.contacts.find((c) => c.org && !c.mailName && !/mailing address|license applicant|business at/i.test(c.role || '')) || null);
  const phoneOf = once((l) => (l.contacts.find((c) => c.phone) || {}).phone || '');
  const tradeName = (l) => (l.contacts.find((c) => /business at this address/i.test(c.role || '')) || {}).org || '';
  const ownerMonths = (l) => (l.f.saleDate && l.f.group !== 'sold' ? Math.max(0, Math.round(ageOf(l.f.saleDate) / 30.4)) : null);
  const twoRecords = (l) => !isHome(l) && new Set(l.f.sources || []).size > 1;
  const facts = (l) => (isHome(l)
    ? [PROP_SHORT[l.f.propType], l.f.sqft ? `${n0(l.f.sqft)} sq ft` : '', l.f.yearBuilt ? `built ${l.f.yearBuilt}` : ''].filter(Boolean)
    : [SEGMENT[l.f.segment]].filter(Boolean));
  // Owner as builder, and which permit named the company. The record gives permit labels as text
  // ("addition sign-off", "new pool or spa permit"), several joined by "and".
  const onList = (v) => [].concat(v || []).flatMap((x) => String(x).split(/(?<=\b(?:sign-off|permit)) and /)).map((x) => x.trim()).filter(Boolean);
  const job = (x) => x.replace(/ (sign-off|permit)$/, '');
  const WORK_LC = Object.fromEntries(Object.entries(WORK).map(([k, v]) => [k.toLowerCase(), v]));
  // As a noun after "Owner as builder:" and "Company on:". Removals read as a removal, not as something built.
  const NOUN = { 'patio cover taken down': 'patio cover removal', 'pool work': 'pool work', 'other work': 'other work' };
  const jobNoun = (x) => NOUN[job(x).toLowerCase()] || job(x);
  // In a sentence: "the sign-off for an addition", "the permit for taking down a patio cover".
  WORK_LC['new home'] = WORK['New home signed off']; WORK_LC['build-out'] = WORK['Build-out permit'];
  const onPhrase = (x) => onPhrases([x]);
  const onPhrases = (xs) => {
    const by = new Map();
    xs.forEach((x) => { const m = x.match(/^(.*) (sign-off|permit)$/), k = m ? m[2] : '', w = m ? WORK_LC[m[1].toLowerCase()] || m[1] : x; by.set(k, [...(by.get(k) || []), w]); });
    return list([...by].map(([k, ws]) => (k ? `the ${k}${ws.length > 1 ? 's' : ''} for ${list(ws)}` : `the ${list(ws)}`)));
  };
  const obOn = (l) => onList(l.f.ownerBuilderOn);
  const companyOn = (l) => { const c = company(l); return c ? onList(c.on) : []; };
  const obVague = (l) => !obOn(l).length && (!!company(l) || (l.f.permits || []).length > 1);
  const obChip = (l) => (obOn(l).length ? `Owner as builder: ${list(obOn(l).map(jobNoun))}` : obVague(l) ? 'Owner is the builder on a permit' : 'Owner as builder');
  const obCaution = (l) => {
    const on = obOn(l), c = company(l), cOn = companyOn(l);
    if (on.length) return `The owner is listed as the builder on ${onPhrases(on)}.${c && cOn.length ? ` ${c.org} is named on ${onPhrases(cOn)}.` : ''}`;
    return obVague(l) ? 'On at least one permit here the owner is listed as the builder. The company named may be on another permit.' : CAUTION.owner_builder;
  };
  const chips = (l) => {
    const c = company(l), m = ownerMonths(l), out = [];
    if (c && l.f.ownerBuilder && obOn(l).length && companyOn(l).length) out.push(`Company on: ${list(companyOn(l).map(jobNoun))}`);
    if (phoneOf(l)) out.push('Phone on file'); else if (c && out.length === 0) out.push('Company on the permit');
    if (l.f.pool && !(l.f.tags || []).includes('pool')) out.push('Pool');
    if (m != null && m <= 24) out.push(FIXED ? (m <= 12 ? `New owner, sold ${monthName(l.f.saleDate)}` : `Sold ${monthName(l.f.saleDate, true)}`) : m < 1 ? 'New owner this month' : m <= 12 ? `New owner, ${plural(m, 'month', 'months')}` : `Sold ${m} months before`);
    if (l.f.ownerBuilder) out.push(obChip(l));
    if (twoRecords(l)) out.push('Two records');
    return out.slice(0, 3);
  };

  // ---------------------------------------------------------------- why now (for the sales team, so it can be exact)
  const CAUTION = {
    sale_only_date: 'The Assessor\'s record gives a sale date only. It does not say who bought the home or whether they live there. Some buyers are investors who renovate and resell.',
    no_price: 'Sale price: not published in this record.',
    own_check: 'A patio cover is on file here. Check that it is not one of your own jobs, and that no other cover company filed it.',
    month_only: 'The city publishes the month of issue, not the day.',
    activity_date: 'The city publishes the date of last activity, not the issue date.',
    oc_no_sale: 'Orange County sale dates are not in any free public record. This lead rests on the permit alone.',
    type_unconfirmed: 'The Assessor\'s use code for this home is one we have not confirmed. It has no unit number.',
    before_sale: 'One permit was issued before the sale date, so it was the seller\'s.',
    owner_builder: 'The owner is listed as the builder.',
    cover_in: 'A patio cover is going up here already, or has just gone up. Offer side shades, curtains or window awnings, not another cover.',
    empty_house: 'A rebuild this size usually leaves the house empty for months, so a letter may not be read until the owner is back.',
    maybe_builder: 'The lot was sold 6 to 36 months before the new home was finished. The owner may be a builder who plans to sell it.',
    investor: 'Two or more homes are being made on this lot, so the owner may be an investor. The letter is addressed to the property owner.',
    old_job: 'The permit is much older than the sign-off, so the pool or deck may have been in use for a while. Do not call it new.',
  };
  const ROOMS = ['addition', 'major', 'patio_enclosed', 'openings']; // same-size windows change nothing about the sun
  // New rooms, new glass only, or the outside finish only: three different true sentences.
  const sun = (tags) => (tags.some((t) => ROOMS.slice(0, 3).includes(t)) ? 'New rooms and new glass change where the sun comes in.' : 'New glass changes where the sun comes in.');
  const done = (tags) => (tags.some((t) => ['pool', 'outdoor_room', 'outdoor_kitchen', 'addition', 'newhome', 'adu', 'major', 'patio_enclosed'].includes(t)) ? 'The space is ready to use now.' : 'The work is finished, so it is clear where shade is still missing.');
  const permitSentence = (p) => {
    const w = work(p.label);
    if (p.dateKind === 'plan' || p.stage === 'plan') return `Plans for ${w} were filed on ${date(p.date)} and are still in plan check.`;
    if (p.dateKind === 'month') return `A permit for ${w} was issued in ${monthName(p.date, true)}.`;
    if (p.dateKind === 'activity') return `A permit for ${w} had activity on ${date(p.date)}.`;
    if (p.dateKind === 'signed_off' || p.stage === 'done') return `The permit for ${w} was signed off on ${date(p.date)}.`;
    return `A permit for ${w} was issued on ${date(p.date)}.`;
  };
  // Who has the cover: nobody named yet, the owner, an open frame, or someone else.
  const coverNote = (l, p) => {
    const f = l.f, next = isHome(l) ? 'Offer side shades, curtains or window awnings.' : 'Offer drop shades, enclosures or a front awning.';
    const PLAN = 'No builder is named on the plans, so the cover may still be open to a quote.', OWN = 'The owner is listed as builder, so the cover may not be bought yet.', OPEN = 'An open trellis still lets the midday sun through, so shade for the frame is worth offering.';
    // f.coverState is set by the same rules as the points: only "plan" and "open" may sound open to a quote.
    if (f.coverState) return { plan: PLAN, own: OWN, open: OPEN }[f.coverState] || `${p.stage === 'done' ? 'The cover is finished, and another company built it.' : 'Another company already has the cover job.'} ${next}`;
    if (p.stage === 'plan' && f.stage === 'plan') return PLAN;
    if (f.ownerBuilder && p.stage !== 'done') return OWN;
    if (f.openCover) return OPEN;
    return `${p.stage === 'done' ? 'The cover is finished.' : 'The cover itself is probably spoken for.'} ${next}`;
  };
  // What a sign-off means here. An old permit number is never called new.
  const finished = (f, tags) => {
    if (f.plan === 'cover_removed') return f.oldJob ? `The permit number is from ${f.openedYear}, so the old cover may have been down for a while.` : 'The old patio cover is down, and the permit names nothing in its place.';
    if (f.oldJob) return `The permit number is from ${f.openedYear}, so it may have been in use for a while.`;
    if (f.plan === 'adu') return 'If a garage was converted, the cars have lost their cover and the new front door has none.';
    return done(tags);
  };
  const PLANNED = 'A patio cover or trellis is in the plans and no builder is named, so it may still be open to a quote.';
  const COVERED = 'A patio cover is on file here already, so the sides and the windows are what is left to shade.';
  function whyNow(l) {
    const f = l.f, p = trigger(l), tags = f.tags || [];
    if (f.group === 'sold') return `The Assessor's record shows a sale dated ${date(f.saleDate || l.date)}${FIXED ? '' : `, ${ago(ageOf(f.saleDate || l.date))}`}. A new owner sets the house up in the first months: window coverings, the patio, the yard.${f.pool ? ' The home has a pool on the Assessor\'s record.' : ''}`;
    if (f.group === 'owner_project' && p) {
      const n = f.daysSaleToPermit, exact = n != null && !['month', 'activity'].includes(p.dateKind);
      const head = `Sale dated ${date(f.saleDate)}. ${permitSentence(p)}${exact ? ` That is ${n === 0 ? 'the same day' : plural(n, 'day', 'days') + ' after the sale date'}.` : ''}${p.sellerJob ? ' The seller took the permit out.' : ''}`;
      if (f.shadeJob) return `${head} ${coverNote(l, p)}`;
      if (f.coverHere) return `${head} ${COVERED}`;
      if (f.coverPlan && f.coverState !== 'taken') return `${head} ${PLANNED}`;
      if (f.tier === 3) return `${head} It is not an outdoor project, but it shows a new owner who has started on the house.`;
      if (p.stage === 'done') return `${head} ${finished(f, tags)}`;
      if (f.plan === 'cover_removed') return `${head} The old patio cover goes, and the permit names nothing in its place.`;
      return `${head} The new owner is already spending on the house, so shade can be planned into the work.`;
    }
    if (f.group === 'project' && p) {
      const head = permitSentence(p);
      if (f.shadeJob) return `${head} ${coverNote(l, p)}`;
      if (f.coverHere) return `${head} ${COVERED}`;
      if (f.coverPlan && f.coverState !== 'taken') return `${head} ${PLANNED}`;
      if (p.stage === 'plan') return `${head} Early, but the design is open.`;
      if (p.stage === 'done') return `${head} ${finished(f, tags)}`;
      if (f.plan === 'cover_removed') return `${head} The old patio cover goes, and the permit names nothing in its place.`;
      if (tags.some((t) => ['pool', 'outdoor_room', 'outdoor_kitchen'].includes(t))) return `${head} Shade is easiest to plan while the yard is being laid out.`;
      if (tags.some((t) => ROOMS.includes(t))) return `${head} ${sun(tags)}`;
      if (tags.includes('exterior')) return `${head} Awning colors are easiest to choose while the outside of the house is being finished.`;
      return `${head} Shade is easiest to plan while other work is going on.`;
    }
    const name = tradeName(l) || 'A business', two = twoRecords(l) ? ` Two separate records point at this address: ${list([...new Set(f.sources)].map(srcShort))}.` : '';
    const lic = f.licenseLabel ? `${f.licenseLabel} license` : 'liquor license';
    const art = (s) => (/^[aeiou]/i.test(s) ? 'an ' : 'a ') + s;
    if (f.actionKind === 'owner_change') return `The ${lic} at this address is passing to a new owner (filed ${date(l.date)}). If the front is going to be redone, this is when: fabric, colors, lettering.${two}`;
    if (f.actionKind === 'new') return `${name} filed for ${art(lic)} at this address on ${date(l.date)}. A new place plans its front and patio in the months before opening.${two}`;
    if (f.actionKind) return `${name} has a filing on ${art(lic)} at this address, dated ${date(l.date)}. The record does not say whether the place is new.${two}`;
    if (f.dateKind === 'started') return `${name} registered a new location here, starting ${date(l.date)}. A new location usually settles its front and its sign early on.${two}`;
    if (!p) return `${dateLabel(l)}.${two}`;
    const next = f.shadeJob ? coverNote(l, p) : f.coverHere ? 'A cover is already part of this job. Offer drop shades, enclosures or a front awning.'
      : p.stage === 'done' ? 'The work is finished. Ask about the front if an awning was not part of it.' : 'The front can still be planned with the rest of the work.';
    return `${permitSentence(p)} ${next}${two}`;
  }

  // ---------------------------------------------------------------- letters
  const DEF = { phone: '(833) 609-4900', years: 'over 40 years', street: '14555 Titus St., Van Nuys, CA 91402', hours: 'Monday to Friday, 8 am to 4 pm' };
  // One line per service for a letter. It never mentions the sale or the permit, and each claim is on
  // that product's own page (sources/services.json, BRAND.md section 5).
  const LINE = {
    'retractable-awnings': 'Shade that folds away when you want the sun. Most residential installations are completed in a single day.',
    'alumawood-patio-covers': 'Aluminum with a wood-grain finish, as an open lattice or a solid roof.',
    'aluminum-patio-covers': 'Solid, lattice or louvered. The standard line carries a 20-year limited warranty.',
    'louvered-patio-cover': 'A roof with louvers that open for sun and close for rain, engineered to meet building code requirements.',
    'slide-wire-patio-covers': 'Canvas panels on cables, with or without a steel frame, in Sunbrella fabric.',
    'canvas-patio-covers': 'Canvas over the patio, fixed or retractable, engineered to meet building code requirements.',
    'modern-pergola-patio-covers': 'A pergola with a roof of fabric, metal lattice or standing seam metal.',
    'canvas-window-or-door-awnings': 'Canvas over windows, doors and French doors, built from scratch in our own facility.',
    'aluminum-awnings': 'Solid or louvered aluminum over windows and doors, powder coated.',
    'spear-awnings': 'Fabric on iron or aluminum side arms, with spear, ball or scroll tips.',
    cabanas: 'Canvas cabanas for pools, patios and gardens.',
    'shade-sails-tension-structures': 'One or more sails in UV-protected fabric over an open area.',
    'outdoor-curtains-shades-drapes': 'Roller shades, curtains and clear windbreaks for the sides of a covered patio.',
    'patio-shade-tarps-patio-rooftops': 'Shade added to an open lattice or frame that is already there.',
    'flat-tarps': 'Canvas or screen fabric fitted to a structure that is already there.',
    carports: 'Attached or freestanding, in canvas, sail fabric or aluminum.',
    'mobile-home-awnings': 'Aluminum awnings, carports and patio covers made for mobile homes.',
    'awning-fabric-replacement': 'New fabric on a frame that is already there.',
    'storefront-awnings': 'Awnings over the shop front, with optional logos and lettering.',
    'entrance-canopies': 'A canopy over the entrance, for shops, restaurants, hotels and offices.',
    'restaurant-awnings': 'Entrance awnings, dining patio covers, drop shades and fabric enclosures.',
    'all-commercial-shade': 'Window and balcony awnings, common areas and parking.',
    'school-and-playground-shade-covers': 'Canopies for playgrounds, lunch areas and walkways.',
    'commercial-awnings': 'Storefront, restaurant, school and industrial work, on one page.',
  };
  const services = (l) => (l.f.services || []).map((s) => (typeof s === 'string' ? { id: s, why: '' } : s)).map((s) => ({ ...s, ...(SVC[s.id] || {}), why: s.why })).filter((s) => s.title);
  // The retractable page's one-day line is about homes, so a business letter leaves it out.
  const lineFor = (l, id) => (id === 'retractable-awnings' && !isHome(l) ? 'Shade that folds away when you want the sun, by hand crank or motor.' : LINE[id]);
  const serviceLines = (l) => services(l).map((s) => `${s.title}${lineFor(l, s.id) ? '. ' + lineFor(l, s.id) : ''}\n${s.url}`).join('\n\n');
  const PROJECT_LINE = [
    [(l) => (l.f.coverState ? ['plan', 'own'].includes(l.f.coverState) : l.f.coverPlan || (l.f.shadeJob && (l.f.stage === 'plan' || l.f.ownerBuilder))), 'If a patio cover is part of your plans, we build them to order: solid, lattice, louvered or canvas.'],
    [(l) => (l.f.coverState ? l.f.coverState === 'open' : l.f.shadeJob && l.f.openCover), 'Shade can be added to an open trellis or pergola without replacing it.'],
    [(l) => l.f.shadeJob || l.f.coverHere, 'Once a patio has a roof, the sides are the next question: the low afternoon sun comes in under any cover. Drop shades and outdoor curtains deal with that.'],
    [(l, t) => t.includes('pool') || t.includes('poolwork'), 'A pool changes where people sit. Shade at one end keeps part of the deck usable at midday.'],
    [(l, t) => t.includes('outdoor_room') || t.includes('outdoor_kitchen'), 'A deck or patio gets more use with shade over part of it.'],
    [(l, t) => t.includes('cover_removed'), 'A patio cover can be planned at the same time as the rest of the work.'],
    [(l, t) => t.includes('newhome'), 'Shade is easiest to plan before the patio and the yard are finished.'],
    [(l, t) => t.some((x) => ROOMS.includes(x)), (t) => `${sun(t)} An awning shades the glass from the outside.`],
    [(l, t) => t.includes('adu') && l.f.stage === 'done', 'A new unit on the lot has its own front door and windows to shade. If the garage made way for it, a carport puts the cars back under cover.'],
    [(l, t) => t.includes('exterior'), 'Awning colors are easiest to choose while the outside of the house is being finished.'],
  ];
  const projectLine = (l) => { if (l.f.tier === 3) return ''; const t = l.f.tags || []; const hit = PROJECT_LINE.find(([test]) => test(l, t)); return !hit ? '' : typeof hit[1] === 'function' ? hit[1](t) : hit[1]; };
  const para = (...a) => a.filter(Boolean).join('\n\n');

  const letters = {
    recipients: (l) => {
      const out = [{ key: 'main', label: isHome(l) ? 'To the property' : 'To the business' }];
      // One letter or call note per company on the lead, reachable ones first. With two or more, each tab names its company.
      const cos = partners(l);
      cos.forEach((c, i) => out.push({ key: i ? `company${i}` : 'company', org: c.org, label: cos.length > 1 ? `${c.address ? 'Letter' : 'Call note'}: ${c.org}` : c.address ? 'To the company on the permit' : 'Call note for the company' }));
      return out;
    },
    draft: (l, who, s) => {
      const phone = s.phone || `${DEF.phone} [confirm phone]`;
      const years = s.years || `${DEF.years} [confirm years in business]`;
      const name = s.name || '[Your name]';
      const license = s.license ? `, license ${s.license}` : ' [license number]';
      const sign = `${name}\n${CLIENT}, ${DEF.street}\nLicensed and insured${license}`;
      const us = `${CLIENT} is a family-owned manufacturer in Van Nuys. We have built awnings and patio covers across Los Angeles and Orange County for ${years}, and every job is built to order and custom fit.`;
      const place = `${l.address}, ${l.city}`;
      const addr = `${l.address}\n${l.city}, ${l.region || ''} ${l.zip || '[ZIP]'}`.trim(); // no ZIP on the record: a blank to fill, not a broken line
      const items = serviceLines(l);

      if (/^company\d*$/.test(who)) {
        const cos = partners(l), c = cos[+who.slice(7) || 0] || {}, p = trigger(l), others = jobsOf(c.org) - 1;
        const elsewhere = cos.filter((x) => x !== c && (x.phone || x.address)).map((x) => `${x.org} (${x.phone ? 'phone' : 'address'} on file)`);
        return para(c.address ? `${c.org}\nAttention: Owner or Project Manager\n${block(c)}` : `Call note\n${c.org}\n${c.phone || `No phone or address on the record for this company.${elsewhere.length ? ` Also on this lead: ${list(elsewhere)}.` : ''}${c.license ? `\nLook up license ${c.license}${/cslb\.ca\.gov/i.test(c.licenseUrl || '') ? ' at CSLB' : ''}${c.licenseUrl ? `:\n${c.licenseUrl}` : '.'}` : ''}`}`,
          `Your company is on a permit${p ? ` for ${work(p.label)}` : ''} in ${l.city} from ${monthName((p || l).date)}${others > 0 ? `, and on ${plural(others, 'other job', 'other jobs')} on our list` : ''}.`,
          `When a client asks about shade for the new space, we would like to be the shop you call. ${CLIENT} is a family-owned manufacturer in Van Nuys with dedicated installation crews. We build patio covers, pergolas, cabanas, awnings and drop shades to order, and our design services are included. An on-site consultation and estimate are free.`,
          items,
          `We are licensed and insured${license}. Call ${phone} and ask for ${name}. ${s.terms || '[Terms for contractors, if any]'}`,
          `${name}\n${CLIENT}, ${DEF.street}`);
      }

      if (!isHome(l)) {
        const biz = tradeName(l), f = l.f, seg = f.segment;
        const fam = 'We are a family-owned manufacturer in Van Nuys with our own installation crews, and every job is built to order.';
        const to = `Owner or Manager\n${biz ? biz + '\n' : ''}${addr}`;
        const free = `An on-site consultation and estimate are free${f.group === 'dining' ? '' : ', and our design services are included'}. Call ${phone}, ${DEF.hours}.`;
        const filing = `${biz ? ` for ${biz}` : ''} at ${place}`;
        if (f.group === 'dining') {
          const open = f.actionKind === 'owner_change' ? `The license at ${place} is passing to a new owner. If the look of the place is changing too, any awning frames already there can be recovered with new fabric.`
            : f.actionKind === 'new' ? `A license application${filing} is on public file, so the front of the house is probably being planned now.`
            : f.actionKind ? `A license filing${filing} is on public file. If the front or the patio is part of what comes next, we can help with that.`
            : f.dateKind === 'started' ? `${biz || 'A new business'} is newly registered at ${place}. If the front and the patio are still being planned, we can help with that.`
            : (trigger(l) || {}).stage === 'done' ? `A building permit for work at ${place} was recently signed off. If the front or the patio is still to do, we can help with that.`
            : `A building permit for work at ${place} is on public file, so the front of the house is probably being planned now.`;
          return para(to, open, `${CLIENT} builds entrance awnings, dining patio covers, drop shades and fabric enclosures for restaurants, with logos made as part of the awning. ${fam} Our design services are included, so the awning can be drawn alongside the rest of the build-out.`, items, free, sign);
        }
        const lead = f.dateKind === 'started' ? `${biz || 'A new business'} is newly registered at ${place}.` : f.actionKind ? `A license application${filing} is on public file.` : `A building permit for work at ${place} is on public file.`;
        const hotel = seg === 'hotel' && (/^7211/.test(f.naics || '') || /hotel|motel|\binn\b|lodg/i.test(`${biz} ${f.licenseLabel || ''}`));
        const second = seg === 'care' ? 'For schools and child care centers we build playground canopies and walkway canopies.' : hotel ? 'For hotels we build entrance canopies, shade for common areas and cabanas.' : 'A shop front awning does two jobs: it shades the glass and it carries the name.';
        return para(to, `${lead} ${second}`, `${CLIENT} builds storefront awnings and entrance canopies for shops, offices and hotels, with optional logos and lettering. ${fam}`, items, free, sign);
      }

      const close = para(`An on-site consultation and estimate are free, and our design services are included. Call ${phone}, ${DEF.hours}.`, sign);
      const stop = 'To stop mail from us, call the number above.';
      const to = `${household(l).mailName || 'The Homeowner'}\n${addr}`;
      if (l.f.group === 'sold') {
        return para(to, `If ${l.address} is new to you, welcome.`, us,
          'The first months in a house show you where the sun lands: which rooms heat up in the afternoon, and how much of the patio you can sit on at midday. That is the part we take care of.',
          l.f.pool ? 'With a pool, the first question is usually where people sit when they get out.' : '',
          'Some places to start:', items, close, `Why you got this letter: home sales are public record, and we write to addresses that recently changed hands. ${stop}`);
      }
      if (l.f.group === 'owner_project') {
        return para(to, `The first year in a house is when most of the big decisions get made. If shade is on your list, this is a good time to plan it${(trigger(l) || {}).stage === 'done' ? '' : ', while other work is already going on'}.`,
          projectLine(l), us, items, close, `Why you got this letter: home sales and building permits are public record, and we write to addresses with recent ones. ${stop}`);
      }
      return para(to, projectLine(l), us, `If you would like to see what would work at ${l.address}, we can come out and measure.`, items, close,
        `Why you got this letter: building permits are public record, and we write to addresses with recent ones. ${stop}`);
    },
    senderFields: [['name', 'Your name', ''], ['phone', 'Phone to print', DEF.phone], ['years', 'Years in business, as it should read', DEF.years], ['license', 'License number', ''], ['terms', 'Terms for contractors', 'One sentence, if there are any']],
  };

  // ---------------------------------------------------------------- filters. '-' means "does not apply" and is not listed.
  const FLAG = (key, label, test) => ({ key, label, flag: true, get: (l) => (test(l) ? 'yes' : 'no') });
  const projectTypes = (l) => { const t = [...new Set(ownPermits(l).map((p) => p.label))]; return t.length ? t : [l.type]; };
  const ownerWithin = (l) => { const n = l.f.saleDate ? ageOf(l.f.saleDate) : 9999; return n > 731 ? ['-'] : [n <= 183 && '6', n <= 366 && '12', '24'].filter(Boolean); };
  const filters = [
    { key: 'grade', label: 'Grade', get: (l) => l.grade, order: ['A', 'B', 'C', 'D'], labels: Object.fromEntries((data.grades || []).map((g, i, a) => [g.g, i === 0 ? `${g.g}, ${g.min} and up` : g.min < 0 ? `${g.g}, under ${a[i - 1].min}` : `${g.g}, ${g.min} to ${a[i - 1].min - 1}`])) },
    { key: 'county', label: 'County', get: (l) => l.f.county || '-', order: ['Los Angeles County', 'Orange County'] },
    FLAG('phone', 'Phone for a company or business', (l) => !!phoneOf(l)),
    FLAG('company', 'Any contractor on a permit', (l) => !!company(l)),
    FLAG('pool', 'Has a pool', (l) => !!l.f.pool || (l.f.tags || []).includes('pool')),
    FLAG('ownerBuilder', 'Owner as builder', (l) => !!l.f.ownerBuilder),
    { key: 'owner', label: FIXED ? 'Home sold within' : 'Home sold within the last', one: true, get: ownerWithin, order: ['6', '12', '24'], labels: Object.fromEntries(['6', '12', '24'].map((n) => [n, `${n} months${FIXED ? ` before ${short(M.asOf)}` : ''}`])), aud: 'residential' },
    { key: 'project', label: 'What happened', get: projectTypes },
    { key: 'stage', label: 'Stage', get: (l) => l.f.stage || '-', order: ['issued', 'done', 'plan'], labels: STAGE },
    { key: 'prop', label: 'Property type', get: (l) => (isHome(l) ? l.f.propType || 'unknown' : '-'), order: Object.keys(PROP), labels: PROP, aud: 'residential' },
    { key: 'segment', label: 'Kind of business', get: (l) => (isHome(l) ? '-' : l.f.segment || 'other'), order: Object.keys(SEGMENT), labels: SEGMENT, aud: 'commercial' },
    { key: 'city', label: 'City', long: true, get: (l) => l.city || '-' },
    { key: 'source', label: 'Source that set the date', get: (l) => l.source, order: (data.sources || []).map((s) => s.key), labels: Object.fromEntries((data.sources || []).map((s) => [s.key, s.short || s.name])) },
  ];

  // A record does not change while the page is open, so each answer is worked out once per lead.
  for (const g of filters) g.get = once(g.get);

  // No street or no ZIP, no mailing row.
  const mailRow = (l) => { const h = household(l); return !l.address || !l.zip ? null : [h.mailName || (isHome(l) ? 'The Homeowner' : 'Owner or Manager'), isHome(l) ? '' : tradeName(l), l.address, l.city, l.region, l.zip, GROUP[l.f.group].label, l.grade, l.id]; };

  const mailable = once((l) => !!mailRow(l));

  return {
    storageKey: null,
    statuses: ['New', 'Contacted', 'Quote sent', 'Won', 'Not now', 'Do not contact'],
    sender: { name: '', phone: '', years: '', license: '', terms: '' },
    defaultSort: 'grade',
    search: (l) => [l.f.ain, SEGMENT[l.f.segment], l.f.naicsLabel, l.f.licenseLabel, l.f.county, ...(l.f.permits || []).flatMap((p) => [p.id, p.label, p.desc]), ...l.contacts.map((c) => c.phone)],
    filters,
    columns: [
      { k: 'grade', t: 'Grade', desc: 1, v: (l) => l.score },
      { k: 'title', t: 'Lead', v: (l) => l.title },
      { k: 'type', t: 'What happened', v: (l) => l.type },
      { k: 'date', t: 'When', desc: 1, v: (l) => l.date },
      { k: 'facts', t: 'Property or business', desc: 1, v: (l) => (isHome(l) ? l.f.sqft || 0 : SEGMENT[l.f.segment] || '') },
      { k: 'company', t: 'Company to call', v: (l) => { const c = company(l); return `${phoneOf(l) ? 0 : c ? 1 : 2}${c ? c.org : ''}`; } },
    ],
    GROUPS, GROUP, PROP, SEGMENT, STAGE, COMPANIES, SERVICES, PERMIT_DAYS,
    help: { isHome, srcArea, monthNote, onList, onPhrases, hasZip, addrNote, trigger, company, phoneOf, facts, chips, dateLabel, ago, ageOf, plural, services, srcShort, monthName, dayDiff, mailRow, mailable, DATE_LABEL },

    // Counts on the left, of the leads the board shows now (filters and status applied). The third item says what a click does.
    // "Worked so far" is what its click shows: every status but New, Do not contact included.
    // Phone and contractor count every company, solar and roofing included; the Scoring rules count builder, pool and landscaping companies only.
    figures: (leads, statusOf, worked, shown) => {
      // "shown" is the list on screen (Homes, Businesses or one group): its counts match the toggle and Export. Group counts use every passing lead.
      const n = (t) => leads.filter(t).length, g = (k) => (l) => l.f.group === k, ns = (t) => (shown || leads).filter(t).length;
      return [
        [(shown || leads).length, 'Leads shown', { reset: true }],
        [ns((l) => l.grade === 'A'), 'Grade A', { only: ['grade', 'A'] }],
        [n(g('owner_project')), 'New owners with a project', { list: 'owner_project' }],
        [n(g('sold')), FIXED && FIXED.soldFrom ? `Homes sold, ${span(FIXED.soldFrom, FIXED.soldTo)}` : `Homes sold, last ${SOLD_DAYS} days`, { list: 'sold' }],
        [n(g('project')), 'Home projects', { list: 'project' }],
        [n((l) => !isHome(l)), 'Businesses', { aud: 'commercial' }],
        [ns((l) => !!company(l)), 'With any contractor on a permit', { only: ['company', 'yes'] }],
        [ns((l) => !!phoneOf(l)), 'With a phone for a company or business', { only: ['phone', 'yes'] }],
        [worked != null ? worked : ns((l) => statusOf(l) !== 'New'), 'Worked so far', { worked: true }],
      ];
    },
    emptyNote: (group) => (group === 'sold' ? `Orange County homes come from building permits${ocCities.length ? ` in ${list(ocCities)}` : ''}. Look under Home projects.` : group === 'owner_project' ? 'This group needs a sale date, so it holds Los Angeles County homes only.' : ''),
    footer: () => '<p>Homeowner names, phones and emails are not in these records and are not collected. Mail homes by role, and honor every request to stop.</p><p>Check a phone number against the National Do Not Call Registry before calling.</p>',
    noPhone: (l) => (isHome(l) ? 'Owner phone and email are not in public records and are not collected.' : phoneOf(l) ? '' : 'No phone in the public record. Look up the business listing.'),
    cautions: (l) => {
      const keys = [...new Set([...(l.f.cautions || []).filter((k) => k !== 'owner_builder'), ...((l.f.permits || []).some((p) => p.beforeSale) ? ['before_sale'] : [])])];
      return keys.map((k) => CAUTION[k]).filter(Boolean).concat(l.f.ownerBuilder || (l.f.cautions || []).includes('owner_builder') ? [obCaution(l)] : []);
    },
    whyNow, letters,
    record: (l) => {
      const f = l.f, days = f.daysSaleToPermit;
      return isHome(l) ? [
        ['Property', esc(PROP[f.propType] || '')],
        ['Building', [f.sqft ? `${n0(f.sqft)} sq ft` : '', f.yearBuilt ? `built ${esc(f.yearBuilt)}` : '', f.beds ? plural(f.beds, 'bedroom', 'bedrooms') : '', f.baths ? plural(f.baths, 'bath', 'baths') : ''].filter(Boolean).join(', ')],
        ['Pool', f.pool ? 'On the Assessor\'s record' : ''],
        ['Sale date', f.saleDate ? `${date(f.saleDate)}, on the Assessor's record` : ''],
        ['Sale to permit or sign-off', days != null && f.group !== 'sold' ? plural(days, 'day', 'days') : ''],
        ['Owner', f.ownerOcc ? 'Homeowner\'s exemption on the roll for the current owner' : ''],
        ['Job value', money(f.valuation)],
        ['County', esc(f.county || '')],
        ['Parcel', esc(f.ain || '')],
      ] : [
        ['Business', esc(SEGMENT[f.segment] || '')],
        ['License', f.licenseLabel ? esc(f.licenseLabel) + (f.abcType ? ` (type ${esc(f.abcType)})` : '') : ''],
        ['Industry', f.naicsLabel ? esc(f.naicsLabel) + (f.naics ? ` (code ${esc(f.naics)})` : '') : ''],
        ['Job value', money(f.valuation)],
        ['County', esc(f.county || '')],
      ];
    },

    csv: {
      head: ['Group', 'Grade', 'Score', 'What happened', 'Date', 'Date kind', 'Lead', 'Address', 'City', 'State', 'ZIP', 'County', 'Mail name', 'Property type', 'Pool', 'Sale date', 'Days from sale to permit', 'Permits', 'Job value', 'Company on the permit', 'Company role', 'Company phone', 'License', 'Kind of business', 'Trade name', 'Services', 'Sources', 'Status', 'Notes', 'Score reasons'],
      row: (l, { statusOf, noteOf }) => {
        const f = l.f, c = company(l) || {};
        return [GROUP[f.group].label, l.grade, l.score, l.type, f.dateKind === 'month' ? l.date.slice(0, 7) : l.date, { sale: 'Sale', issued: 'Issued', signed_off: 'Signed off', plan: 'Plans filed', month: 'Month of issue only', activity: 'Last activity', applied: 'License filed', started: 'Location start' }[f.dateKind] || '', l.title, l.address, l.city, l.region, l.zip, f.county,
          household(l).mailName || '', isHome(l) ? PROP[f.propType] : '', f.pool ? 'Yes' : '', f.saleDate || '', f.group !== 'sold' && f.daysSaleToPermit != null ? f.daysSaleToPermit : '', [...new Set((f.permits || []).map((p) => p.label))].join('; '), f.valuation || '',
          c.org || '', c.role || '', c.phone || '', c.license || '', isHome(l) ? '' : SEGMENT[f.segment] || '', tradeName(l), services(l).map((s) => s.title).join('; '), (f.sources || [l.source]).map(srcShort).join('; '),
          statusOf(l), noteOf(l), (l.why || []).map((r) => `${r.pts} ${r.label}`).join('; ')];
      },
    },
    mail: { head: ['Name', 'Company', 'Address', 'City', 'State', 'ZIP', 'Letter', 'Grade', 'Lead id'], rows: (l) => { const r = mailRow(l); return r ? [r] : []; } },

    // ---------------------------------------------------------------- Sources and Scoring tabs
    saleNote: CAUTION.sale_only_date,
    orangeNote: `Orange County home sales are not in any free public record. ${ocFrom()} Without a sale date, a roof or bathroom permit there says nothing about a new owner, so those are left out. Dated Orange County sales need a paid data feed.`,
    fieldMatrix: {
      cols: ['LA County sales', 'City of LA permits', 'City of LA certificates', 'EPIC-LA', 'Anaheim', 'Placentia', 'Santa Monica, Beverly Hills, Pasadena', 'ABC licenses', 'City business files'],
      rows: [
        ['Trigger date', 'Sale date, posted weeks later', 'Issue date', 'Sign-off date', 'Issue and sign-off dates', 'Issue and final dates', 'Issue date', 'Issue date; month only; last activity', 'Filing date', 'Start or issue date'],
        ['Property address', 'Yes', 'Yes', 'Yes', 'Yes', 'Yes', 'Yes', 'Yes', 'Premises', 'Premises'],
        ['Sale price', 'Not published', 'n/a', 'n/a', 'n/a', 'n/a', 'n/a', 'n/a', 'n/a', 'n/a'],
        ['Owner name', 'Not collected', 'Not in the file', 'Not collected', 'Not in the file', 'Not in the file', 'Not collected', 'Not in the file', 'Not shown when a person', 'Not shown when a person'],
        ['Company to call', 'No', 'No', 'Contractor, license', 'No', 'Contractor, phone', 'Company, when clear', 'No', 'Trade name', 'Trade name'],
        ['Phone', 'No', 'No', 'No', 'No', 'Contractor only', 'No', 'No', 'No', 'No'],
      ],
    },
    howBuilt: [
      'One lead per address. A sale and a permit on the same parcel become one lead. A permit dated before the sale counts as the seller\'s.',
      'Homeowners are never named. Mail goes to the household by role.',
      'A company on a permit is shown when its name reads as a company. When it might be a person\'s name, the name and its phone are hidden.',
      ...[...new Set((data.sources || []).map((s) => s.credit).filter(Boolean))].map((c) => `Credit: ${c}.`),
    ],
    outreach: [
      'Homeowner letters do not mention the sale date or the permit. One line at the foot says where the address came from and how to stop the mail.',
      'A company with several jobs on the list is one call. The Companies tab lists each one once.',
      'Set a lead to Do not contact when someone asks. It leaves the board and every mailing list made in this browser.',
    ],
  };
};
