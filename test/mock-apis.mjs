// A stand-in for every host the collector reads, for the tests. LEADGEN_MOCK points the
// collector here, with the real host as the first path part. Every name, street and person is
// invented; the field names and the odd shapes are the ones the real hosts use. Like the real
// hosts, the mock returns only the fields that were asked for, so a private field that
// slipped into a query would show up in the tests.
import { createServer } from 'node:http';
import { spawn } from 'node:child_process';
import { mkdtempSync, cpSync, mkdirSync, readFileSync, writeFileSync, existsSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

export const ROOT = fileURLToPath(new URL('../', import.meta.url));
export const GUARD = `--import ${new URL('./no-network.mjs', import.meta.url).href}`;
export const AS_OF = '2026-12-16', NOW = '2026-12-16T20:00:00Z';
export const PW = 'test-password-for-state';
export const KEYS = ['la_sales', 'la_permits', 'epic', 'la_cofo', 'anaheim_permits', 'abc', 'santa_monica', 'la_newbiz', 'long_beach_biz', 'placentia', 'beverly_hills', 'pasadena', 'la_submitted'];
export const CORE = ['la_sales', 'la_permits', 'epic', 'anaheim_permits'];
// Private people in the mock answers. None may be stored, shown or logged.
export const PEOPLE = ['Quillfeather', 'Oakstead', 'Marrowby', 'Tindlewick', 'Brackenshaw', 'Hollowell'];
// Companies and shops. They may be shown, never logged.
export const FIRMS = ['Glimmer Pools', 'Fernwhistle', 'Larkspur', 'Saffron', 'Wexmoor', 'Pellbrook', 'Thistledown', 'Beaconreed'];

// ------------------------------------------------------------ rows
const ms = (d) => Date.parse(`${d}T00:00:00Z`);
const parcel = (AIN, street, sale, x = {}) => ({ AIN, SitusHouseNo: street.split(' ')[0], SitusFraction: ' ', SitusDirection: ' ', SitusStreet: street.split(' ').slice(1).join(' '), SitusUnit: x.unit || ' ', SitusCity: x.city || 'LOS ANGELES CA', SitusZIP: x.zip || '90001-1234', UseCode: x.code || '0100', UseType: x.type || 'Residential', UseDescription: 'Single', Units1: 1, LegalDescription: x.legal || 'TRACT NO 1 LOT 1', YearBuilt1: '1951', Bedrooms1: 3, Bathrooms1: 2, SQFTmain1: x.sqft === undefined ? 1800 : x.sqft, Roll_Year: '2026', Roll_ImpValue: x.imp === undefined ? 210000 : x.imp, Roll_HomeOwnersExemp: x.exempt ? 7000 : null, LastSaleDate: sale, CENTER_LAT: 34.01, CENTER_LON: -118.2, AgencyName: null });
export const SALES = [
  parcel('4000000001', '101 EXAMPLE AVE', '20261120', { code: '0101' }), // a pool on the roll
  parcel('4000000002', '102 EXAMPLE AVE', '20261105', { code: '010C', legal: 'LOT 1 CONDOMINIUM UNIT 4' }),
  parcel('4000000003', '103 EXAMPLE AVE', '20261101'), // a permit follows the sale
  parcel('4000000004', '104 EXAMPLE AVE', '20261102', { code: '1100', type: 'Commercial' }),
  parcel('4000000005', '105 EXAMPLE AVE', '20261214'), // a permit came before the sale
  parcel('4000000006', '106 EXAMPLE AVE', '20261103', { code: '010V', sqft: null, imp: 0 })];
export const PARCELS = [...SALES,
  parcel('5000000001', '201 SAMPLE ST', '20260701', { city: 'ALTADENA CA', zip: '91001' }), parcel('5000000002', '202 SAMPLE ST', '19990104', { exempt: true }),
  parcel('5000000003', '203 SAMPLE ST', '20150203', { city: 'SANTA MONICA CA', zip: '90402' }), parcel('5000000004', '204 SAMPLE DR', '20190203', { city: 'BEVERLY HILLS CA', zip: '90210' }),
  parcel('5000000005', '205 SAMPLE ST', '20100203', { city: 'PASADENA CA', zip: '91104' }), parcel('5000000006', '206 SAMPLE ST', '20110203'), parcel('5000000007', '207 SAMPLE ST', '20110203')];
const la = (permit_nbr, primary_address, apn, permit_type, work_desc, x = {}) => ({ permit_nbr, primary_address, zip_code: '90001', lat: '34.01', lon: '-118.2', apn, permit_type, permit_sub_type: x.sub || '1 or 2 Family Dwelling', use_desc: x.use || 'Dwelling - Single Family', status_desc: 'Issued', work_desc, valuation: x.value || '20000', business_unit: 'Regular' });
export const LA_ISSUED = [
  la('26016-10000-00001', '103 N EXAMPLE AVE', '4000000003', 'Bldg-Alter/Repair', 'NEW 400 SQ FT WOOD DECK AT REAR. *EMAILED PAT QUILLFEATHER* CHANGE FROM OWNER-BUILDER TO CONTRACTOR, SAM OAKSTEAD LICENSE # 1.'),
  la('26016-10000-00002', '105 N EXAMPLE AVE', '4000000005', 'Bldg-Alter/Repair', 'Kitchen remodel and (8) window change-out'),
  la('26016-10000-00003', '9 OFFICE WAY', '', 'Bldg-Alter/Repair', 'Office tenant improvement', { sub: 'Commercial', use: 'Office' }),
  la('26016-10000-00004', '12 DINER BLVD', '', 'Bldg-Alter/Repair', 'CHANGE OF USE FROM RETAIL TO RESTAURANT WITH NEW PATIO SEATING', { sub: 'Commercial', use: 'Restaurant', value: '90000' }),
].map((r, i) => ({ ...r, issue_date: `2026-12-${10 + i}T00:00:00.000` }));
export const LA_PLANS = [la('26047-10000-00005', '206 N SAMPLE ST', '5000000006', 'Swimming-Pool/Spa', 'NEW POOL AND SPA PER STANDARD PLAN'), la('26016-10000-00006', '206 N SAMPLE ST', '5000000006', 'Bldg-Alter/Repair', 'Bathroom remodel')].map(({ use_desc, ...r }) => ({ ...r, submitted_date: '2026-12-09T00:00:00.000' }));
const cofo = (cofo_number, pcis_permit, assessor_parcel, work_description, contractors_business_name, license, no) => ({ cofo_number, cofo_issue_date: '2026-12-08T00:00:00.000', pcis_permit, assessor_book: '5000', assessor_page: '0', assessor_parcel, permit_type: 'Swimming-Pool/Spa', permit_sub_type: '1 or 2 Family Dwelling', address_start: no, street_direction: 'N', street_name: 'SAMPLE', street_suffix: 'ST', zip_code: '90001', work_description, valuation: '45000', contractors_business_name, contractor_address: '1 CONTRACTOR WAY', contractor_city: 'VAN NUYS', contractor_state: 'CA', license_type: 'C53', license, latitude_longitude: { latitude: '34.01', longitude: '-118.2' }, principal_last_name: 'TINDLEWICK', applicant_last_name: 'BRACKENSHAW' });
export const COFOS = [cofo('900001', '26047-10000-00007', '2', 'NEW SWIMMING POOL AND SPA', 'GLIMMER POOLS INC', '123456', '202'), cofo('900002', '26047-10000-00008', '7', 'NEW SWIMMING POOL', 'OWNER-BUILDER', '0', '207')];
const casE = (CASENUMBER, CASENAME, DESCRIPTION, x = {}) => ({ MODULENAME: 'PermitManagement', PROJECT_NAME: 'PAT HOLLOWELL POOL', CASENUMBER, CASENAME, DESCRIPTION, MAIN_ADDRESS: x.address || ' 201 Sample St, Altadena CA 91001', MAIN_AIN: x.ain === undefined ? '5000000001' : x.ain, WORKCLASS_NAME: x.work || 'Pool/Spa', STATUS: x.done ? 'Finaled' : 'Issued', DISASTER_TYPE: x.fire || null, PERMIT_VALUATION: 80000, ISSUANCE_DATE: ms(x.issued || '2026-12-05'), COMPLETE_DATE: x.done ? ms(x.done) : null });
export const EPIC = [casE('UNC-POOL1', 'Pool/Spa - Residential', 'NEW GUNITE POOL AT HOLLOWELL RESIDENCE'), casE('UNC-BLDR2', 'Building - Residential ', 'RE-ROOF 20 SQS', { work: 'Repair/Replacement', ain: '5000000099', address: ' 9 Other St, Altadena CA 91001' }), casE('UNC-BLDR3', 'Building - Residential', 'NEW SFD', { work: 'New', fire: 'Eaton', ain: '5000000098', address: ' 10 Other St, Altadena CA 91001' })];
export const EPIC_DONE = [casE('UNC-BLDR4', 'Building - Residential', 'ADDITION OF 400 SF FAMILY ROOM', { work: 'Addition/Alteration', done: '2026-12-11', issued: '2025-11-02', ain: '', address: ' 44 Finished Rd, Altadena CA 91001' })];
const ana = (casenumber, address, description, x = {}) => ({ casenumber, casestatus: 'Issued', address: `${address} Anaheim, Ca 92805`, description, permitissued: ms(x.issued || '2026-12-14'), permitfinalized: x.done ? ms(x.done) : null, censuscode: '', comres: 'Residential - Single Family', jobvaluation: '35000', ownerbuilder: x.ob ? 'Yes' : 'No', typeofwork: x.work || 'New Pool and / or Spa', contractorsname: x.firm || null, contractorsphone: x.phone || null });
export const ANAHEIM = [
  ana('SWI2026-00001', '301 W Orange Grove Ave', 'New 16 X 32 pool &amp; spa', { firm: 'Fernwhistle Pools &amp; Spas Inc', phone: '(714) 202 0123' }),
  ana('BLD2026-00002', '302 W Orange Grove Ave', 'Patio Cover: 200 Sq Ft Attached', { work: 'Patio Cover', firm: 'Pat Marrowby', phone: '(714) 202 0199' }),
  ana('BLD2026-00003', '303 W Orange Grove Ave', 'Patio Cover: 300 Sq Ft', { work: 'Patio Cover', firm: 'Sunny Patio Covers Inc', phone: '(714) 202 0198' })];
export const ANAHEIM_DONE = [ana('BLD2026-00004', '304 W Orange Grove Ave', 'Residential Addition: 400 Sq Ft', { work: 'Residential Addition', issued: '2026-06-01', done: '2026-12-10', ob: true })];
export const PLACENTIA = [ // two jobs under one permit number, as the sheet has them
  { OBJECTID: 1, date_issued: ms('2026-12-11'), permit_number: 'B26-1', type: 'Building-New 300 sqft wood deck', owner_contractor: 'O/B', valuation: 9000, address: '401 Kraemer Blvd, Placentia, CA 92870', notes: 'call Sam Oakstead' },
  { OBJECTID: 2, date_issued: ms('2026-12-10'), permit_number: 'B26-1', type: 'Building-Pool and spa, new gunite pool', owner_contractor: 'Sam Oakstead', valuation: 60000, address: '402 Kraemer Blvd, Placentia, CA 92870', notes: null }];
const bh = (PERMIT_NUMBER, PERMIT_TYPE, PERMIT_DESCRIPTION) => ({ PERMIT_NUMBER, PERMIT_TYPE, PERMIT_DESCRIPTION, VALUATION: '170,000', ADDRESS: '204 SAMPLE DR N', ISSUED_MONTH: '12', ISSUED_YEAR: '2026', Derived_APN: '5000000004' });
export const BEVERLY = [bh('BS1', 'Building (BS)', 'NEW REAR YARD DECK 300 SF'), bh('BS2', 'Electrical (BS)', 'PANEL')];
export const PASADENA = [{ PARCEL_NO: '5000-000-005', ADDRESS: '205 SAMPLE ST SFR', CASE_NUMBER: 'BLDSFR2026-00001', DESCRIPTION: 'ONLINE: NEW 400 SQ/FT RAISED WOOD DECK', LATEST_ACTIVITY: Date.parse('2026-12-15T03:00:00Z') }]; // the evening of the 14th in California
export const SM = ['permit_number,permit_type_desc,permit_sub_type,status,valuation,parcel_no,date_entered,date_issued,class_code,class_code_description,number_of_units,permit_type,description,address',
  '26BLD-1,,Addition,Issued,30000.0,5000000003,2026-12-01,2026-12-12,434,,1,Residential,"New 300 sf rear deck, with stairs","203 SAMPLE ST SANTA MONICA, CA 90402"',
  '24BLD-9,,Addition,Issued,1.0,5000000003,2024-12-01,2024-12-12,434,,1,Residential,Old job,"203 SAMPLE ST SANTA MONICA, CA 90402"', ''].join('\r\n');
const nb = (location_account, business_name, dba_name, street_address, naics, x = {}) => ({ location_account, business_name, dba_name, street_address, city: 'LOS ANGELES', zip_code: '900011234', location_description: `${street_address} ${x.suite || ''} LOS ANGELES CA 90001-1234`, mailing_address: x.mail || street_address, mailing_city: 'TORRANCE', mailing_zip_code: '905040000', naics, primary_naics_description: 'Shops', location_start_date: '2026-12-04T00:00:00.000', location_1: { latitude: '34.05', longitude: '-118.4' } });
export const LA_BIZ = [nb('0001-1', 'SAFFRON NAIL SALON LLC', '', '501 WILSHIRE BLVD', '812113', { suite: 'STE 100', mail: '2 MAIL ST' }), nb('0001-2', 'PAT QUILLFEATHER', '', '502 WILSHIRE BLVD', '448140'), nb('0001-3', 'PAT QUILLFEATHER', 'TBD', '503 WILSHIRE BLVD', '722511'), nb('0001-4', 'WEXMOOR CONSULTING LLC', '', '504 WILSHIRE BLVD', '541611')];
const lb = (LICENSENO, kind, DBANAME, FULLNAME, SITELOCATION, ZIP, out) => ({ LICENSENO, LICCATDESC: kind, CLASSDESC: kind, LICSTATUS: 'Active', DBANAME, FULLNAME, SITELOCATION, ZIP, COMPANYTYPE: 'Individual', HOMEBASED: 'No', OUTSIDECITY: out, MILESTONE: 'Issued', MILESTONEDATE: ms('2026-12-09'), ISSDTTM: 4307414400000 });
export const LB_BIZ = [lb('BU1', 'Restaurant', 'PELLBROOK GRILL', 'SAM OAKSTEAD', '601 PINE AVE ', '90802', 'No'), lb('BU1', 'Restaurant', 'PELLBROOK GRILL', 'SAM OAKSTEAD', '601 PINE AVE ', '90802', 'No'), lb('BU2', 'Contractor', null, 'WEXMOOR PAINTING INC', '9 FAR ST', '92101', 'Yes'), lb('BU3', 'Retail', 'QUILL MARROWBY', 'SAM OAKSTEAD', '602 PINE AVE', '90802', 'No')];

// ------------------------------------------------------------ the ABC report page
const HEADS = ['License Number', 'Status', 'Type| Dup', 'Expir. Date', 'Primary Owner and Premises Addr.', 'Mailing Addr.', 'Action', 'Conditions', 'Escrow', 'District Code', 'Geo Code', 'Prem Street', 'City', 'County', 'Zip Code', 'Mailing Street', 'Mailing City', 'Mailing Zip Code', 'Mailing State'];
const abcRow = (lic, type, names, street, city, county, zip, action, mail = ['', '', '', '']) => [lic, 'PEND', `${type} | 0`, '07/31/2027', `${names.join('<br />')}<br />${street}<br />${city}, CA ${zip}`, mail[0], action, '', '', '2', '1901', street, city, county, zip, ...mail];
export const abcPage = (rows, heads = HEADS) => `<html><body><p>on the selected report date.</p>${rows.length ? `<table id="license_report" class="display"><thead><tr>${heads.map((h) => `<th>${h}</th>`).join('')}</tr></thead><tbody>${rows.map((r) => `<tr>${r.map((c) => `<td>${c}</td>`).join('')}</tr>`).join('\n')}</tbody></table>` : '<p>There were no new applications taken on the selected report date.</p>'}</body></html>`;
export const ABC_DAY = {
  '12/14/2026': [abcRow('700001', 47, ['DBA: THISTLEDOWN TAVERN', 'TINDLEWICK, SAM'], '701 W MAIN ST', 'ALHAMBRA', '19', '91801', 'ORI', ['9 PRIVATE HOME LN', 'ALHAMBRA', '91801', 'CA']), abcRow('700002', 41, ['DBA: PENDING', 'BRACKENSHAW, PAT'], '702 W MAIN ST', 'ALHAMBRA', '19', '91801', 'PER')],
  '12/10/2026': [abcRow('700003', 20, ['DBA: BEACONREED MARKET', 'BEACONREED MARKET INC'], '703 E 1ST ST', 'SANTA ANA', '30', '92701', 'ORI'), abcRow('700004', 47, ['DBA: FAR AWAY GRILL', 'FAR AWAY INC'], '1 BAY ST', 'SAN DIEGO', '37', '92101', 'ORI')],
};

// ------------------------------------------------------------ the hosts
const ARC = [['LA_County_Parcels', 'la_sales'], ['EPIC-LA_Case', 'epic'], ['Accela_Building_Permits', 'anaheim_permits'], ['NewBusinessLicenses', 'anaheim_newbiz'], /* not used: any call is counted and fails the test */ ['Building_Permit_Points', 'placentia'], ['Business_Licenses_Public_View', 'long_beach_biz'], ['Permit_Issued_All', 'beverly_hills'], ['Active_Building_Permits', 'pasadena']];
export const SODA = { 'pi9x-tg5x': 'la_permits', 'gwh9-jnip': 'la_submitted', '3f9m-afei': 'la_cofo', '6rrh-rzua': 'la_newbiz' };
// Which source a request is for. The parcel lookup has its own name: 'parcels'.
export function which(host, path, q) {
  if (host === 'www.abc.ca.gov') return 'abc';
  if (host === 'data.santamonica.gov') return 'santa_monica';
  if (host === 'data.lacity.org') return SODA[(/resource\/([\w-]+)\.json/.exec(path) || [])[1]];
  const k = (ARC.find(([p]) => path.includes(p)) || [])[1];
  return k === 'la_sales' && /^AIN IN/.test(q.get('where') || '') ? 'parcels' : k;
}
const asked = (rows, fields) => rows.map((r) => Object.fromEntries(String(fields || '').split(',').map((f) => [f, r[f] ?? null])));
const features = (rows, q) => ({ body: { features: asked(rows, q.get('outFields')).map((attributes) => ({ attributes })) } });
export function healthy(key, q) {
  const where = q.get('where') || '', soda = (rows) => ({ body: asked(rows, q.get('$select')) });
  switch (key) {
    case 'la_sales': { const at = +q.get('resultOffset'); return { body: { ...features(SALES.slice(at, at + 4), q).body, exceededTransferLimit: at + 4 < SALES.length } }; } // two pages
    case 'parcels': return features(PARCELS.filter((p) => where.includes(`'${p.AIN}'`)), q);
    case 'epic': return features(/COMPLETE_DATE/.test(where) ? EPIC_DONE : EPIC, q);
    case 'anaheim_permits': return features(/permitfinalized/.test(where) ? ANAHEIM_DONE : ANAHEIM, q);
    case 'placentia': return features(PLACENTIA, q);
    case 'long_beach_biz': return features(LB_BIZ, q);
    case 'beverly_hills': return features(BEVERLY, q);
    case 'pasadena': return features(PASADENA, q);
    case 'la_permits': return soda(LA_ISSUED);
    case 'la_submitted': return soda(LA_PLANS);
    case 'la_cofo': return soda(COFOS);
    case 'la_newbiz': return soda(LA_BIZ);
    case 'santa_monica': return { text: SM, headers: { 'Content-Type': 'text/csv' } };
    case 'abc': return { text: abcPage(ABC_DAY[q.get('RPTDATE')] || []) };
    default: return { status: 404 };
  }
}
// route(key, n, q) overrides the healthy answer for the nth request for that source:
// { status, headers }, { body }, { text } or { reset: true }.
export async function mock(route) {
  const hits = {}, requests = [];
  const srv = createServer((req, res) => {
    let raw = ''; req.on('data', (d) => (raw += d));
    req.on('end', () => {
      const [, host, rest = ''] = req.url.match(/^\/([^/]+)(\/.*)?$/), url = new URL(`https://${host}${rest}`), q = req.method === 'POST' ? new URLSearchParams(raw) : url.searchParams;
      const key = which(host, url.pathname, q) || `${host}${url.pathname}`, n = (hits[key] = (hits[key] || 0) + 1); requests.push({ key, q: q.toString(), headers: req.headers });
      const a = (route && route(key, n, q)) || healthy(key, q);
      if (a.reset) return req.socket.destroy();
      res.writeHead(a.status || 200, { 'Content-Type': a.body ? 'application/json' : 'text/html', ...(a.headers || {}) });
      res.end(a.body ? JSON.stringify(a.body) : a.text || '');
    });
  });
  await new Promise((r) => srv.listen(0, '127.0.0.1', r));
  srv.unref(); // a failed assertion before close() must not keep the test run alive
  return { hits, requests, url: `http://127.0.0.1:${srv.address().port}`, close: () => new Promise((r) => { srv.closeAllConnections(); srv.close(r); }) };
}

// ------------------------------------------------------------ running the collector
const made = []; process.on('exit', () => { for (const d of made) try { rmSync(d, { recursive: true, force: true }); } catch { /* left for the system to clear */ } });
export function workspace() {
  const ws = mkdtempSync(join(tmpdir(), 'leadgen-src-')); made.push(ws);
  for (const d of ['scripts', 'sources']) cpSync(join(ROOT, d), join(ws, d), { recursive: true }); // the collector reads nothing from web/
  writeFileSync(join(ws, 'package.json'), '{"type":"module"}'); mkdirSync(join(ws, '.cache'));
  return ws;
}
export function run(ws, script, args = [], env = {}) {
  return new Promise((resolve, reject) => {
    const clean = { ...process.env }; for (const k of ['GITHUB_STEP_SUMMARY', 'GITHUB_ACTIONS', 'LEADGEN_RECORD_RUN', 'CI', 'SITE_PASSWORD', 'SOCRATA_APP_TOKEN', 'LEADGEN_NOW', 'LEADGEN_UA', 'LEADGEN_MOCK']) delete clean[k];
    const p = spawn(process.execPath, [join(ws, 'scripts', script), ...args], { cwd: ws, env: { ...clean, NODE_OPTIONS: GUARD, ...env } });
    let out = ''; p.stdout.on('data', (d) => (out += d)); p.stderr.on('data', (d) => (out += d));
    p.on('close', (code) => (out.includes('REAL-REQUEST') ? reject(new Error(`a test tried to reach a real host: ${/REAL-REQUEST (.*)/.exec(out)[1]}`)) : resolve({ code, out })));
  });
}
export const json = (ws, f) => (existsSync(join(ws, f)) ? JSON.parse(readFileSync(join(ws, f), 'utf8')) : null);
// One scan against a mock. only: source keys to keep (the rest go to --without).
export async function scan(ws, m, { only, now = NOW, args = [], env = {} } = {}) {
  const without = only ? ['--without', KEYS.filter((k) => !only.includes(k)).join(',')] : [];
  const r = await run(ws, 'collect.mjs', ['--as-of', now.slice(0, 10), ...without, ...args], { LEADGEN_MOCK: m.url, LEADGEN_NOW: now, LEADGEN_MAX_WAIT: '3', LEADGEN_TRIES: '3', LEADGEN_BACKOFF_MS: '5', LEADGEN_SOME: '1', ...env });
  const data = json(ws, 'data/leads.json');
  return { ...r, data,
    src: (k) => data && data.meta.health.sources.find((s) => s.key === k), lead: (re) => data && data.leads.find((l) => re.test(`${l.title} ${l.address}`)),
    drop: (why, k) => { const d = data && data.meta.dropped.find((x) => x.why === why); return d ? (k ? d.by[k] || 0 : d.n) : 0; },
    // The count in the log line: what was read, or what was restored from the saved pull.
    records: (k) => +((new RegExp(`^${k}: .*?(\\d+) records in the window`, 'm').exec(r.out) || [])[1] ?? NaN) };
}
