// One adapter per source: how it is read. What the page says about it is in source-info.mjs;
// which records are kept and how they combine into leads is in model.mjs.
//
//   fetch(w)   raw rows. Counts calls in w.status; sets partial + notes + retryAt when trouble
//              stops it part way; throws trouble('cap' | 'auth' | 'down') when it has nothing.
//   map(row)   one record. Private names, notes and unchecked phones are removed here, before
//              anything is written to disk (privacy.mjs).
//   days       the source's own window. fresh: how many days old its newest record can be
//              before the page says "may be delayed".
//   core       an empty answer can only mean the source is down.
//
// Every address is called in sequence, with the gap its robots.txt asks for. Never read: owner
// names, principals and applicants (LA certificates), project names
// (EPIC-LA), the Beverly Hills layer that has a name field. ABC owners who are people are
// dropped while the report is being read.
import { readFile, writeFile, mkdir } from 'node:fs/promises';
import { apiClient, arcgis, arcgisBad, socrata, trouble, parseCSV, iso, ymd, fromEpoch, num, hash } from './lib.mjs';
import { INFO } from './source-info.mjs';
import { companyBy, company, tradeName, proper, scrub, phone, decode, isOwnerBuilder } from './privacy.mjs';
import { FIRE, fireWords } from './permits.mjs';
import { parse, place, street, splitUnit, countyOf, noBuildingKind } from './address.mjs';

const ESRI = 'https://services.arcgis.com/RmCCgQtiZLDCtblq/arcgis/rest/services';
export const URLS = {
  parcels: `${ESRI}/LA_County_Parcels_(Public)/FeatureServer/0`,
  epic: `${ESRI}/EPIC-LA_Case_History_view/FeatureServer/0`,
  anaheim: 'https://services3.arcgis.com/hPs600I3X0RTaaaq/arcgis/rest/services/Accela_Building_Permits/FeatureServer/0',
  placentia: 'https://services1.arcgis.com/3CyDafKD7aN8Dr8M/arcgis/rest/services/Building_Permit_Points/FeatureServer/0',
  longBeach: 'https://services6.arcgis.com/yCArG7wGXGyWLqav/arcgis/rest/services/Business_Licenses_Public_View/FeatureServer/0',
  beverlyHills: 'https://services5.arcgis.com/7CXE3aevo18HlHBC/arcgis/rest/services/Permit_Issued_All/FeatureServer/0',
  pasadena: 'https://services2.arcgis.com/zNjnZafDYCAJAbN0/arcgis/rest/services/Active_Building_Permits_view/FeatureServer/0',
  socrata: (id) => `https://data.lacity.org/resource/${id}.json`,
  santaMonica: 'https://data.santamonica.gov/datastore/dump/d6867c7d-89bc-4975-be35-4d2673a4764b?sort=date_issued%20desc&limit=700',
  abc: 'https://www.abc.ca.gov/licensing/licensing-reports/new-applications/',
};

// One client per host, so the gap between calls holds across the sources that share it.
// No raw answer is ever cached on disk: some rows hold private names.
const clients = new Map();
const client = (name, gapMs, o = {}) => { if (!clients.has(name)) clients.set(name, apiClient({ name, gapMs, ttlHours: 0, keyless: true, ...o })); return clients.get(name); };
const esri = (name) => client(name, 400, { bad: arcgisBad(name) });
const county = () => esri('LA County map service');
const lacity = () => client('data.lacity.org', 1000, process.env.SOCRATA_APP_TOKEN ? { keyless: false, headers: { 'X-App-Token': process.env.SOCRATA_APP_TOKEN } } : {});
// Runs fn and charges its calls and waits to this source.
async function charge(st, api, fn) { const c = api.calls, w = api.waited; try { return await fn(api); } finally { st.calls += api.calls - c; st.waited += api.waited - w; } }
const layer = (api, w, url, q) => charge(w.status, api, (a) => arcgis(a, w.status, url, q));
const la = (w, id, q) => charge(w.status, lacity(), (a) => socrata(a, w.status, URLS.socrata(id), q));
const day = (d, next = 0) => `DATE '${new Date(Date.parse(d) + next * 864e5).toISOString().slice(0, 10)}'`;
const pacific = (ms) => (ms ? new Date(+ms).toLocaleDateString('en-CA', { timeZone: 'America/Los_Angeles' }) : '');
const money = (v) => num(String(v ?? '').replace(/[$,\s]/g, '')) || 0;
const t = (v) => String(v ?? '').replace(/\s+/g, ' ').trim();
const LA = 'Los Angeles County', OC = 'Orange County';

// ------------------------------------------------------------ parcels: facts about a home, no owner
const PARCEL_FIELDS = 'AIN,SitusHouseNo,SitusFraction,SitusDirection,SitusStreet,SitusUnit,SitusCity,SitusZIP,UseCode,UseType,UseDescription,Units1,LegalDescription,YearBuilt1,Bedrooms1,Bathrooms1,SQFTmain1,Roll_Year,Roll_ImpValue,Roll_HomeOwnersExemp,LastSaleDate,CENTER_LAT,CENTER_LON';
export function parcelOf(r) {
  const sale = t(r.LastSaleDate), year = +t(r.YearBuilt1) || 0;
  return {
    ain: t(r.AIN), address: street([r.SitusHouseNo, r.SitusFraction, r.SitusDirection, r.SitusStreet].map(t).filter((x) => x && x !== '0').join(' ')), unit: t(r.SitusUnit), city: place(t(r.SitusCity)), zip: t(r.SitusZIP).slice(0, 5),
    useCode: t(r.UseCode), useType: t(r.UseType), condo: /condo|air ?space/i.test(r.LegalDescription || ''), // read for these words only, never stored
    sqft: num(r.SQFTmain1) || 0, imp: num(r.Roll_ImpValue) || 0, year: year > 1800 ? year : null, beds: num(r.Bedrooms1) || null, baths: num(r.Bathrooms1) || null,
    sale: /^(19|20)\d{6}$/.test(sale) && !Number.isNaN(Date.parse(ymd(sale))) ? ymd(sale) : '', exempt: (num(r.Roll_HomeOwnersExemp) || 0) > 0, roll: +t(r.Roll_Year) || 0,
    lat: num(r.CENTER_LAT), lon: num(r.CENTER_LON),
  };
}
// 150 parcels a call. Trouble is thrown with the answers so far attached as e.got.
export async function lookupParcels(st, ains) {
  const got = {}, api = county();
  for (let i = 0; i < ains.length; i += 150) {
    const batch = ains.slice(i, i + 150);
    try {
      const d = await charge(st, api, (a) => a.form(`${URLS.parcels}/query`, { f: 'json', where: `AIN IN (${batch.map((x) => `'${x}'`).join(',')})`, outFields: PARCEL_FIELDS, returnGeometry: 'false', resultRecordCount: 2000 }));
      if (!d) throw trouble('down', 'The parcel layer is missing (HTTP 404)');
      // A batch of real parcel numbers always finds some: none at all means the layer is empty.
      if (!d.features.length && batch.length >= 20) throw trouble('down', 'The parcel layer answered with no parcels');
      for (const a of batch) got[a] = null; // asked and not found, unless the answer holds it
      for (const f of d.features) { const p = parcelOf(f.attributes); if (p.ain in got) got[p.ain] = p; }
    } catch (e) { throw Object.assign(e, { got }); }
  }
  return got;
}

// The CSLB detail page sends a visitor who arrives cold to an empty search, so the link is the
// search page and the license number is its own field, to type in there.
const CSLB_LOOKUP = 'https://www.cslb.ca.gov/OnlineServices/CheckLicenseII/CheckLicense.aspx';

// ------------------------------------------------------------ shared record builders
const tenDigits = (v) => { const d = String(v || '').replace(/\D/g, ''); return d.length === 10 && !/^0+$/.test(d) ? d : ''; };
const addr = (s) => { const { street: a, unit } = splitUnit(s); return { address: street(a), unit }; };
// A permit. raw is the city's description; only the scrubbed text is kept. The fire words are
// read first, because the tag often sits inside a note that the scrub removes.
function permit(id, date, dateKind, o) {
  if (!id || !date) return null;
  const raw = decode(o.raw);
  return { id, kind: 'permit', date, title: '', address: o.address || '', city: o.city || '', zip: t(o.zip).slice(0, 5), lat: num(o.lat), lon: num(o.lon), contacts: o.contacts || [],
    f: { pid: o.pid || id, dateKind, stage: o.stage || 'issued', types: o.types, text: scrub(raw).slice(0, 2000), fire: FIRE.test(raw) || !!o.fire, fireRead: 2, ...(o.fire ? { disaster: true } : {}), ...(fireWords(raw) ? { fireWords: fireWords(raw) } : {}), valuation: money(o.valuation), county: o.county, ain: tenDigits(o.apn), ...(o.unit ? { unit: o.unit } : {}), ...(o.ownerBuilder ? { ownerBuilder: true } : {}), ...(o.nameBy ? { nameBy: o.nameBy } : {}), ...(o.issued ? { issued: o.issued } : {}) } };
}
// The company on a permit: name and phone when it passes the company test, nothing otherwise.
function onPermit(value, o = {}) {
  if (!decode(value)) return {};
  if (isOwnerBuilder(value)) return { ownerBuilder: true, nameBy: 'owner' };
  const { name, by } = companyBy(value);
  return name ? { contacts: [{ org: proper(name), phone: phone(o.phone), ...o.extra }], nameBy: by } : { nameBy: 'hidden' };
}
// A source asked twice (issued, then finished): trouble with the second question keeps the first.
async function second(w, rows, ask, what) {
  if (w.status.partial) return rows;
  try { return rows.concat(await ask()); } catch (e) {
    if (!e.kind || !rows.length) throw e;
    Object.assign(w.status, { partial: true, retryAt: e.retryAt || null }); w.status.deferred.set('rows', what);
    w.status.notes.push(`The ${what} could not be read: ${e.message}. Earlier ones are shown and the next scan asks again.`);
    return rows;
  }
}

// ------------------------------------------------------------ LA County Assessor
const la_sales = {
  core: true, kind: 'sale', days: 60, fresh: 45,
  // LastSaleDate is text (YYYYMMDD), so the range is a string comparison.
  fetch: (w) => layer(county(), w, URLS.parcels, { where: `LastSaleDate >= '${w.FROM.replace(/-/g, '')}' AND LastSaleDate <= '${w.AS_OF.replace(/-/g, '')}'`, outFields: PARCEL_FIELDS, orderBy: 'AIN' }),
  map: (r) => { const p = parcelOf(r); return p.ain && p.sale ? { id: `S${p.ain}`, date: p.sale, title: '', address: p.address, city: p.city, zip: p.zip, lat: p.lat, lon: p.lon, f: { dateKind: 'sale', ain: p.ain, county: LA, parcel: p } } : null; },
};

// ------------------------------------------------------------ City of Los Angeles (Socrata)
const LA_PERMIT = 'permit_nbr,primary_address,zip_code,lat,lon,apn,permit_type,permit_sub_type,status_desc,work_desc,valuation';
const laPermit = (r, date, kind, stage) => permit(`${stage === 'plan' ? 'P' : ''}${r.permit_nbr}`, iso(date), kind, { pid: r.permit_nbr, stage, raw: r.work_desc, valuation: r.valuation, county: LA, city: 'Los Angeles', zip: r.zip_code, lat: r.lat, lon: r.lon, apn: r.apn, ...addr(r.primary_address),
  types: { permit_type: r.permit_type, permit_sub_type: r.permit_sub_type, use_desc: r.use_desc || '' } });
const span = (f, w) => `${f} between '${w.FROM}' and '${w.AS_OF}T23:59:59'`;
const la_permits = {
  core: true, kind: 'permit', days: 30, fresh: 14,
  fetch: (w) => la(w, 'pi9x-tg5x', { select: `${LA_PERMIT},use_desc,issue_date`, where: span('issue_date', w), order: 'permit_nbr' }),
  map: (r) => laPermit(r, r.issue_date, 'issued', 'issued'),
};
const la_submitted = {
  kind: 'permit', days: 30, fresh: 14,
  fetch: (w) => la(w, 'gwh9-jnip', { select: `${LA_PERMIT},submitted_date`, where: `${span('submitted_date', w)} AND permit_type in ('Bldg-Alter/Repair','Bldg-Addition','Bldg-New','Swimming-Pool/Spa','Nonbldg-New','Nonbldg-Alter/Repair')`, order: 'permit_nbr' }),
  map: (r) => laPermit(r, r.submitted_date, 'plan', 'plan'),
};
const la_cofo = {
  kind: 'permit', days: 30, fresh: 14,
  // principal_* and applicant_* are people: never asked for.
  fetch: (w) => la(w, '3f9m-afei', { select: 'cofo_number,cofo_issue_date,pcis_permit,assessor_book,assessor_page,assessor_parcel,permit_type,permit_sub_type,address_start,street_direction,street_name,street_suffix,zip_code,work_description,valuation,contractors_business_name,contractor_address,contractor_city,contractor_state,license_type,license,license_expiration_date,latitude_longitude', where: span('cofo_issue_date', w), order: 'cofo_number' }),
  map: (r) => {
    const lic = /^0*[1-9]\d{3,7}$/.test(t(r.license)) ? t(r.license) : '', c = onPermit(r.contractors_business_name, { extra: { license: lic, licenseUrl: lic ? CSLB_LOOKUP : '', address: [street(t(r.contractor_address)), place(r.contractor_city), t(r.contractor_state)].filter(Boolean).join(', ') } });
    return permit(`C${r.cofo_number}-${r.pcis_permit}`, iso(r.cofo_issue_date), 'signed_off', { pid: r.pcis_permit, stage: 'done', raw: r.work_description, valuation: r.valuation, county: LA, city: 'Los Angeles', zip: r.zip_code, lat: r.latitude_longitude?.latitude, lon: r.latitude_longitude?.longitude,
      apn: `${t(r.assessor_book).padStart(4, '0')}${t(r.assessor_page).padStart(3, '0')}${t(r.assessor_parcel).padStart(3, '0')}`, address: street([r.address_start, r.street_direction, r.street_name, r.street_suffix].map(t).filter(Boolean).join(' ')), ...c,
      types: { permit_type: r.permit_type, permit_sub_type: r.permit_sub_type, use_desc: '' } });
  },
};

// ------------------------------------------------------------ EPIC-LA
// LIKE, because one case name carries a trailing space.
const EPIC_CASES = "MODULENAME = 'PermitManagement' AND (CASENAME LIKE '%Building%' OR CASENAME LIKE '%Pool/Spa%' OR CASENAME LIKE 'County Disaster Recovery Permit%')";
const epic = {
  core: true, kind: 'permit', days: 30, fresh: 10,
  async fetch(w) {
    const outFields = 'CASENUMBER,MAIN_ADDRESS,MAIN_AIN,CASENAME,WORKCLASS_NAME,STATUS,DISASTER_TYPE,DESCRIPTION,PERMIT_VALUATION,ISSUANCE_DATE,COMPLETE_DATE';
    const get = (f, more = '') => layer(county(), w, URLS.epic, { where: `${EPIC_CASES} AND ${f} >= ${day(w.FROM)} AND ${f} < ${day(w.AS_OF, 1)}${more}`, outFields, orderBy: 'CASENUMBER' });
    const issued = (await get('ISSUANCE_DATE')).map((r) => ({ ...r, on: 'issued' }));
    return second(w, issued, async () => (await get('COMPLETE_DATE', " AND STATUS = 'Finaled'")).map((r) => ({ ...r, on: 'done' })), 'finished cases');
  },
  map: (r) => {
    const a = parse(r.MAIN_ADDRESS), done = r.on === 'done';
    return permit(`${r.CASENUMBER}${done ? '-done' : ''}`, fromEpoch(done ? r.COMPLETE_DATE : r.ISSUANCE_DATE), done ? 'signed_off' : 'issued', { pid: r.CASENUMBER, stage: done ? 'done' : 'issued', issued: done ? fromEpoch(r.ISSUANCE_DATE) : '', raw: r.DESCRIPTION, fire: !!t(r.DISASTER_TYPE) || /Disaster/.test(r.CASENAME || ''), valuation: r.PERMIT_VALUATION, county: LA, address: street(a.street), unit: a.unit, city: a.city, zip: a.zip, apn: r.MAIN_AIN,
      types: { CASENAME: t(r.CASENAME), WORKCLASS_NAME: t(r.WORKCLASS_NAME) } });
  },
};

// ------------------------------------------------------------ Orange County
const anaheim_permits = {
  core: true, kind: 'permit', days: 30, fresh: 7,
  async fetch(w) {
    const outFields = 'casenumber,casestatus,address,description,permitissued,permitfinalized,censuscode,comres,jobvaluation,ownerbuilder,typeofwork,contractorsname,contractorsphone';
    const get = (f) => layer(esri('Anaheim map service'), w, URLS.anaheim, { where: `${f} >= ${day(w.FROM)} AND ${f} < ${day(w.AS_OF, 1)}`, outFields, orderBy: 'casenumber' });
    const issued = (await get('permitissued')).map((r) => ({ ...r, on: 'issued' }));
    return second(w, issued, async () => (await get('permitfinalized')).map((r) => ({ ...r, on: 'done' })), 'finalized permits');
  },
  map: (r) => {
    const a = parse(r.address, 'Anaheim'), done = r.on === 'done';
    return permit(`${r.casenumber}${done ? '-done' : ''}`, fromEpoch(done ? r.permitfinalized : r.permitissued), done ? 'signed_off' : 'issued', { pid: r.casenumber, stage: done ? 'done' : 'issued', issued: done ? fromEpoch(r.permitissued) : '', raw: r.description, valuation: r.jobvaluation, county: OC, address: street(a.street), unit: a.unit, city: 'Anaheim', zip: a.zip, ...onPermit(r.contractorsname, { phone: r.contractorsphone }), ...(/^y/i.test(t(r.ownerbuilder)) ? { ownerBuilder: true } : {}),
      types: { casenumber: t(r.casenumber).slice(0, 3), comres: t(r.comres), typeofwork: t(r.typeofwork) } });
  },
};
const placentia = {
  kind: 'permit', days: 30, fresh: 14,
  fetch: (w) => layer(esri('Placentia map service'), w, URLS.placentia, { where: `date_issued >= ${day(w.FROM)} AND date_issued < ${day(w.AS_OF, 1)}`, outFields: 'OBJECTID,date_issued,permit_number,type,owner_contractor,valuation,address', orderBy: 'OBJECTID' }),
  map: (r) => {
    const a = parse(r.address);
    // Two jobs can share a permit number in this sheet, so the address and the work are part of the id.
    return permit(`${t(r.permit_number)}-${hash(`${a.street}|${r.type}`).toString(36)}`, fromEpoch(r.date_issued), 'issued', { pid: t(r.permit_number), raw: r.type, valuation: r.valuation, county: OC, address: street(a.street), unit: a.unit, city: 'Placentia', zip: a.zip, ...onPermit(r.owner_contractor), types: {} });
  },
};

// ------------------------------------------------------------ Santa Monica, Beverly Hills, Pasadena
const santa_monica = {
  kind: 'permit', days: 30, fresh: 14,
  async fetch(w) {
    const page = await charge(w.status, client('data.santamonica.gov', 10e3, { tries: 3 }), (a) => a.text(URLS.santaMonica));
    const rows = page ? parseCSV(page.text) : [];
    if (!rows.length || !('permit_number' in rows[0]) || !('date_issued' in rows[0])) throw trouble('down', page ? 'The permit file did not have the expected columns' : 'The permit file is missing (HTTP 404)');
    return rows.filter((r) => iso(r.date_issued) >= w.FROM && iso(r.date_issued) <= w.AS_OF);
  },
  map: (r) => {
    const a = parse(String(r.address || '').replace(/ SANTA MONICA,/i, ', SANTA MONICA,'));
    return permit(r.permit_number, iso(r.date_issued), 'issued', { raw: r.description, valuation: r.valuation, county: LA, address: street(a.street), unit: a.unit, city: 'Santa Monica', zip: a.zip, apn: r.parcel_no,
      types: { permit_type: r.permit_type, permit_sub_type: r.permit_sub_type, class_code: r.class_code, class_code_description: r.class_code_description, number_of_units: r.number_of_units } });
  },
};
const monthBack = (d, n) => { const x = new Date(`${d.slice(0, 7)}-01T00:00:00Z`); x.setUTCMonth(x.getUTCMonth() - n); return x.toISOString().slice(0, 7); };
const BH_TYPES = /^(Building|Pool\/Spa|Roofing|Accessory Dwelling Unit|Demolition|Solar Panel \(PV\)|Fence \/ Wall|Grading|Shoring|Sign) \(BS\)/;
const beverly_hills = {
  kind: 'permit', days: 30, months: 2, // this month and last; the city gives no day
  fetch: (w) => layer(esri('Beverly Hills map service'), w, URLS.beverlyHills, { where: [0, 1].map((n) => monthBack(w.AS_OF, n).split('-')).map(([y, m]) => `(ISSUED_YEAR = '${y}' AND ISSUED_MONTH IN ('${m}','${+m}'))`).join(' OR '), outFields: 'PERMIT_NUMBER,PERMIT_TYPE,PERMIT_DESCRIPTION,VALUATION,ADDRESS,ISSUED_MONTH,ISSUED_YEAR,Derived_APN', orderBy: 'PERMIT_NUMBER' }),
  map: (r) => (BH_TYPES.test(t(r.PERMIT_TYPE)) ? permit(r.PERMIT_NUMBER, `${r.ISSUED_YEAR}-${String(r.ISSUED_MONTH).padStart(2, '0')}-01`, 'month', { raw: r.PERMIT_DESCRIPTION, valuation: r.VALUATION, county: LA, city: 'Beverly Hills', apn: r.Derived_APN, ...addr(r.ADDRESS), types: { permit_type: t(r.PERMIT_TYPE) } }) : null),
};
const pasadena = {
  kind: 'permit', days: 30, fresh: 7,
  fetch: (w) => layer(esri('Pasadena map service'), w, URLS.pasadena, { where: `LATEST_ACTIVITY >= ${day(w.FROM)} AND LATEST_ACTIVITY < ${day(w.AS_OF, 2)}`, outFields: 'PARCEL_NO,ADDRESS,CASE_NUMBER,DESCRIPTION,LATEST_ACTIVITY', orderBy: 'CASE_NUMBER' }),
  map: (r) => { // the address carries the kind of building at its end: "2300 E SAMPLE ST 2 ADU"
    const a = splitUnit(t(r.ADDRESS).replace(/\s+(ADU|SFR|JADU|DUPLEX|APARTMENTS?|CONDOMINIUM|MIXED USE|TOWNHOME).*$/i, ''));
    return permit(r.CASE_NUMBER, pacific(r.LATEST_ACTIVITY), 'activity', { raw: String(r.DESCRIPTION || '').replace(/^\s*online\s*:?\s*/i, ''), county: LA, city: 'Pasadena', address: street(noBuildingKind(a.street.replace(/\s+\d+(\/\d+)?$/, ''))), apn: r.PARCEL_NO, types: { case: String(r.CASE_NUMBER || '').replace(/-.*$/, '') } });
  },
};

// ------------------------------------------------------------ business registrations
const biz = (id, date, dateKind, o) => ({ id, kind: 'business', date, title: o.name || '', address: street(o.address), city: o.city, zip: t(o.zip).slice(0, 5), lat: num(o.lat), lon: num(o.lon), contacts: o.contacts || [], f: { dateKind, ...(o.unit ? { unit: o.unit } : {}), county: countyOf(o.zip), ...o.f } });
// Which name a registration may show: a trade name first, then a company name, never a person.
function bizName(dba, legal) {
  // With no owner name to compare, two or three plain words may be a person, so they are hidden.
  const unsure = !decode(legal) && !companyBy(dba, { shop: true }).by && [2, 3].includes(decode(dba).split(' ').length);
  const org = company(legal, { shop: true }), named = decode(dba) && !unsure ? tradeName(dba, legal) : null;
  // Two plain words and no company behind them read as a person's name: never stored (model.mjs leaves the record out).
  const trade = named && !org && /^[^\d\s]+ [^\d\s]+$/.test(named) && !companyBy(named, { shop: true }).by ? null : named;
  return { name: trade || org, org, trade: !!trade, hidden: !trade && !org && !!(decode(dba) || decode(legal)) };
}
const la_newbiz = {
  kind: 'business', days: 30, fresh: 45,
  fetch: (w) => la(w, '6rrh-rzua', { select: 'location_account,business_name,dba_name,street_address,city,zip_code,location_description,mailing_address,mailing_city,mailing_zip_code,naics,primary_naics_description,location_start_date,location_1', where: span('location_start_date', w), order: 'location_account' }),
  map: (r) => {
    // location_description repeats the address with the suite, which street_address leaves out.
    const n = bizName(r.dba_name, r.business_name), full = t(r.location_description), m = /(?:\b(?:STE|SUITE|UNIT|SPC|SPACE|RM|FL|BLDG)\b|#)\s*#?\s*([\w-]+)/i.exec(full.slice(t(r.street_address).length));
    const mail = n.org && t(r.mailing_address) && t(r.mailing_address).slice(0, 12) !== t(r.street_address).slice(0, 12) ? [{ role: 'Mailing address on the business record', org: n.org, address: `${street(r.mailing_address)}, ${place(r.mailing_city)} ${t(r.mailing_zip_code).slice(0, 5)}`.trim() }] : [];
    return biz(`B${r.location_account}`, iso(r.location_start_date), 'started', { name: n.name, address: r.street_address, unit: m ? m[1] : '', city: place(r.city), zip: r.zip_code, lat: r.location_1?.latitude, lon: r.location_1?.longitude, contacts: mail,
      f: { naics: t(r.naics), naicsLabel: t(r.primary_naics_description), hidden: n.hidden, tradeName: n.trade, home: /\b(APT|APARTMENT)\b/i.test(full) } });
  },
};
const long_beach_biz = {
  kind: 'business', days: 30, fresh: 10,
  // ISSDTTM holds dates far in the future, so the date is the day the license reached "Issued".
  fetch: (w) => layer(esri('Long Beach map service'), w, URLS.longBeach, { where: `MILESTONE = 'Issued' AND MILESTONEDATE >= ${day(w.FROM)} AND MILESTONEDATE < ${day(w.AS_OF, 1)}`, outFields: 'LICENSENO,LICCATDESC,CLASSDESC,LICSTATUS,DBANAME,FULLNAME,SITELOCATION,ZIP,COMPANYTYPE,HOMEBASED,OUTSIDECITY,MILESTONE,MILESTONEDATE', orderBy: 'LICENSENO' }),
  map: (r) => {
    const n = bizName(r.DBANAME, r.FULLNAME), a = splitUnit(r.SITELOCATION), yes = (v) => /^y/i.test(t(v));
    return biz(`L${r.LICENSENO}`, fromEpoch(r.MILESTONEDATE), 'issued', { name: n.name, address: a.street, unit: a.unit, city: 'Long Beach', zip: r.ZIP, f: { words: `${t(r.CLASSDESC)} / ${t(r.LICCATDESC)}`, naicsLabel: t(r.LICCATDESC), hidden: n.hidden, tradeName: n.trade, home: yes(r.HOMEBASED), outside: yes(r.OUTSIDECITY) } });
  },
};

// ------------------------------------------------------------ ABC: one report page per business day
const ABC_COUNTY = { 19: LA, 30: OC }, ABC_DAYS = '.cache/abc-days.json';
const cellText = (h) => decode(String(h || '').replace(/<[^>]+>/g, ' '));
const ABC_COLS = ['license number', 'status', 'type', 'primary owner', 'action', 'prem street', 'city', 'county', 'zip code', 'mailing street', 'mailing city', 'mailing zip', 'mailing state'];
// The rows of one report for our two counties, with private owners already left out, so this is
// what may be saved. null when the table is not on the page.
export function abcRows(html) {
  const table = (/<table[^>]*id="license_report"[\s\S]*?<\/table>/i.exec(html || '') || [])[0];
  if (!table) return /no new applications taken/i.test(html || '') ? [] : null; // the page says so when a day has none
  const cut = table.search(/<tbody/i), heads = [...table.slice(0, cut).matchAll(/<th\b[^>]*>([\s\S]*?)<\/th>/gi)].map((m) => cellText(m[1]).toLowerCase());
  const col = Object.fromEntries(ABC_COLS.map((n) => [n, heads.findIndex((h) => h.startsWith(n))]));
  if (cut < 0 || ['type', 'primary owner', 'action', 'prem street', 'county'].some((n) => col[n] < 0)) return null;
  const out = [];
  for (const tr of table.slice(cut).split(/<tr\b/i).slice(1)) {
    const cells = [...tr.matchAll(/<t[hd]\b[^>]*>([\s\S]*?)<\/t[hd]>/gi)].map((m) => m[1]); if (cells.length < heads.length) continue;
    const v = (n) => cellText(cells[col[n]]), county = ABC_COUNTY[v('county')]; if (!county) continue;
    // "DBA: name <br> owner <br> street <br> city": the lines above the premises street are the names.
    const lines = cells[col['primary owner']].split(/<br\s*\/?>/i).map(cellText).filter(Boolean), premises = v('prem street');
    const end = lines.findIndex((l) => /^\d/.test(l) && l.startsWith(premises.slice(0, 10))), names = lines.slice(0, end < 0 ? Math.max(0, lines.length - 2) : end);
    const dba = /^DBA:\s*(.*)$/i.exec(names[0] || ''), owner = (dba ? names.slice(1) : names).join(' '), org = company(owner);
    const trade = dba && dba[1] ? tradeName(dba[1], owner) : null;
    out.push({ lic: v('license number'), type: (v('type').match(/^\d+/) || [''])[0].padStart(2, '0'), action: v('action').toUpperCase(), street: premises, city: v('city'), zip: v('zip code').slice(0, 5), county, trade: trade || '', org: org || '', hidden: !!owner && !org, dba: !!(dba && dba[1]),
      mail: org && v('mailing street') ? `${street(v('mailing street'))}, ${place(v('mailing city'))}, ${v('mailing state')} ${v('mailing zip').slice(0, 5)}` : '' });
  }
  return out;
}
export const ABC_TYPES = Object.fromEntries(JSON.parse(await readFile(new URL('../sources/abc-types.json', import.meta.url), 'utf8')).types.map((x) => [x.code, x]));
const abc = {
  kind: 'business', days: 30, fresh: 7,
  async fetch(w) {
    const saved = await readFile(ABC_DAYS, 'utf8').then(JSON.parse, () => ({})), api = client('www.abc.ca.gov', 1500, { tries: 4 }), rows = [], keep = {}, days = [];
    for (let d = Date.parse(w.AS_OF); d >= Date.parse(w.FROM); d -= 864e5) if (new Date(d).getUTCDay() % 6) days.push(new Date(d).toISOString().slice(0, 10));
    let left = 0, stop = null, kept = 0;
    for (const d of days) {
      // The state sometimes adds a filing to a past day. A fixed data set is made once, so it asks for every
      // day again and uses the saved one only when the site does not answer.
      const old = saved[d] && saved[d].rows; let r = w.FIXED ? null : old; if (r) kept++;
      if (!r && stop && old) { r = old; kept++; }
      if (!r) {
        if (stop) { left++; continue; }
        try {
          const [y, m, dd] = d.split('-'), page = await charge(w.status, api, (a) => a.text(`${URLS.abc}?RPTTYPE=2&RPTDATE=${m}%2F${dd}%2F${y}`));
          r = page ? abcRows(page.text) : null;
          if (!r) throw trouble('down', page ? 'The report table was not found on the page; its layout may have changed' : 'The report page is missing (HTTP 404)');
        } catch (e) { if (!e.kind) throw e; stop = e; if (!old) { left++; continue; } r = old; kept++; }
      }
      // A past day's report seldom changes. A recent empty one may only be late, so it is asked for again.
      const age = (Date.parse(w.AS_OF) - Date.parse(d)) / 864e5; if (r.length ? age >= 2 : age >= 7) keep[d] = { rows: r };
      rows.push(...r.map((x) => ({ ...x, date: d })));
    }
    await mkdir('.cache', { recursive: true }); await writeFile(ABC_DAYS, JSON.stringify(keep)); // days that left the window fall away
    console.log(`abc: ${days.length} report days, ${kept} from the saved archive, ${left} not read, ${rows.length} filings`);
    if (stop && !rows.length) throw stop;
    if (stop) { Object.assign(w.status, { partial: true, retryAt: stop.retryAt || null }); w.status.deferred.set('rows', 'daily reports'); w.status.notes.push(`${left || kept} of ${days.length} daily reports could not be read${left ? '' : ' again'}: ${stop.message}. Earlier filings for those days are shown and the next scan asks again.`); }
    return rows;
  },
  map: (r) => {
    const a = splitUnit(r.street), k = ABC_TYPES[r.type];
    return { ...biz(`V${r.lic}-${r.type}`, r.date, 'applied', { name: r.trade || r.org, address: a.street, unit: a.unit, city: place(r.city), zip: r.zip, contacts: r.org ? [{ role: 'License applicant', org: r.org, ...(r.mail ? { address: r.mail, addressNote: 'Mailing address on the license record' } : {}) }] : [],
      f: { county: r.county, abcType: r.type, licenseLabel: k ? k.label : '', abcSegment: k ? k.segment : '', action: r.action, actionKind: /ORI|PRM/.test(r.action) ? 'new' : /PER/.test(r.action) ? 'owner_change' : 'other', tradeName: !!r.trade, dba: r.dba, hidden: r.hidden } }),
    links: [{ label: 'License record at ABC', url: `https://www.abc.ca.gov/licensing/license-lookup/single-license/?RPTTYPE=12&LICENSE=${r.lic}` }] };
  },
};

export const ADAPTERS = Object.entries({ la_sales, la_permits, epic, la_cofo, anaheim_permits, abc, santa_monica, la_newbiz, long_beach_biz, placentia, beverly_hills, pasadena, la_submitted }).map(([key, a]) => ({ key, ...INFO[key], ...a }));
