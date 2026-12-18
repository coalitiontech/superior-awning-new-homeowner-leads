// What the page says about the client and each source. Everything here reaches the page, so
// nothing may go stale: no fixed years, counts or prices. How a source is read is in adapters.mjs.
export const CLIENT = {
  name: 'Superior Awning',
  title: 'New homeowner and project leads',
  subtitle: 'Homes that changed hands, homes with outdoor projects, and new restaurants and shops in Los Angeles and Orange counties',
  site: 'https://superiorawning.com',
  region: 'CA',
  schedule: 'Twice a day, at 6:17 am and 6:17 pm Pacific (7:17 in summer).', // the two cron lines in .github/workflows/refresh.yml
  currency: 'USD', locale: 'en-US',
};

const CITY_LA = 'City of Los Angeles open data, CC BY 4.0';
const NO_NAME = 'None. The property address and its parcel number.';
export const INFO = {
  la_sales: { name: 'LA County home sales', short: 'LA County sales', publisher: 'Los Angeles County Assessor', area: 'Los Angeles County', url: 'https://data.lacounty.gov/datasets/3e17b755529b4a36bd21e9ab90dfd794',
    provides: 'Last sale date, use, building size, rooms, year built and whether the home has a pool. It also tells us when a home with a permit last sold.', contact: 'None. The property address only. No owner names and no sale price.', lag: 'Loaded weekly. Sales appear about four weeks after the sale date and keep filling in for a few weeks more.' },
  la_permits: { name: 'City of Los Angeles building permits', short: 'LA City permits', publisher: 'Los Angeles Department of Building and Safety', area: 'City of Los Angeles', url: 'https://data.lacity.org/d/pi9x-tg5x',
    provides: 'Issued permits with the work described, the value of the job and a map point.', contact: NO_NAME, lag: 'Loaded weekly.', credit: CITY_LA },
  epic: { name: 'LA County permits (EPIC-LA)', short: 'EPIC-LA', publisher: 'Los Angeles County Public Works', area: 'Unincorporated Los Angeles County and Westlake Village', url: 'https://data.lacounty.gov/datasets/b2a835d49c194029a525fb60cf24aa59',
    provides: 'Building and pool permits when they are issued, and again when the work is signed off.', contact: NO_NAME, lag: 'Updated each business day.' },
  la_cofo: { name: 'City of Los Angeles certificates of occupancy', short: 'LA City sign-offs', publisher: 'Los Angeles Department of Building and Safety', area: 'City of Los Angeles', url: 'https://data.lacity.org/d/3f9m-afei',
    provides: 'Finished work: new homes, additions and pools that have been signed off.', contact: "The contractor's business name, address and state license number, when the name is a company. No phone.", lag: 'Updated most business days.' },
  anaheim_permits: { name: 'Anaheim building permits', short: 'Anaheim permits', publisher: 'City of Anaheim', area: 'Anaheim, Orange County', url: 'https://www.arcgis.com/home/item.html?id=bc02b0c8c493471484c2fb93a0e71950',
    provides: 'Permits when they are issued and again when they are finalized, with the value of the job and whether the owner is the builder.', contact: "The contractor's name and phone, when the name is a company.", lag: 'Updated nightly.' },
  abc: { name: 'Liquor license applications', short: 'ABC filings', publisher: 'California Department of Alcoholic Beverage Control', area: 'Los Angeles and Orange counties', url: 'https://www.abc.ca.gov/licensing/licensing-reports/new-applications/',
    provides: 'New restaurants and bars, and licenses passing to a new owner.', contact: 'Trade name and premises address. The applicant and its mailing address only when the applicant is a company. No phone.', lag: 'One report each business day.' },
  santa_monica: { name: 'Santa Monica building permits', short: 'Santa Monica permits', publisher: 'City of Santa Monica', area: 'Santa Monica', url: 'https://data.santamonica.gov/dataset/active-building-and-safety-permits',
    provides: 'Active permits with the work described and the value of the job. A finished job drops off the list.', contact: NO_NAME, lag: 'Updated most days.', credit: 'City of Santa Monica open data, Open Data Commons Attribution' },
  la_newbiz: { name: 'City of Los Angeles new businesses', short: 'LA City new businesses', publisher: 'Los Angeles Office of Finance', area: 'City of Los Angeles', url: 'https://data.lacity.org/d/6rrh-rzua',
    provides: 'New business locations with an industry code and a start date.', contact: 'Business or trade name and address. A business registered under a private name is left out. No phone.', lag: 'Loaded monthly.' },
  long_beach_biz: { name: 'Long Beach business licenses', short: 'Long Beach licenses', publisher: 'City of Long Beach', area: 'Long Beach', url: 'https://www.arcgis.com/home/item.html?id=54d45ca9c4554062a02df49ec1ea2b2a',
    provides: 'Business licenses on the day they are issued.', contact: 'Business or trade name and address. A business registered under a private name is left out. No phone.', lag: 'Updated nightly.' },
  placentia: { name: 'Placentia building permits', short: 'Placentia permits', publisher: 'City of Placentia', area: 'Placentia, Orange County', url: 'https://www.arcgis.com/home/item.html?id=22fa9de61eb74493a3046fbb1841fa69',
    provides: 'Issued permits with a short description and the value of the job.', contact: 'A company name when the record has one. The same field also holds owners, who are never shown. No phone.', lag: 'Updated most business days.' },
  beverly_hills: { name: 'Beverly Hills building permits', short: 'Beverly Hills permits', publisher: 'City of Beverly Hills', area: 'Beverly Hills', url: 'https://www.arcgis.com/home/item.html?id=155382a864da4f10afb7d0d5eab7b68d',
    provides: 'Issued permits with the work described and the value of the job. The city gives the month, not the day.', contact: NO_NAME, lag: 'Updated nightly.' },
  pasadena: { name: 'Pasadena building permits', short: 'Pasadena permits', publisher: 'City of Pasadena', area: 'Pasadena', url: 'https://services2.arcgis.com/zNjnZafDYCAJAbN0/arcgis/rest/services/Active_Building_Permits_view/FeatureServer/0',
    provides: 'Active permits with the work described. The date is the last activity on the permit, not the day it was issued.', contact: NO_NAME, lag: 'Updated most business days.' },
  la_submitted: { name: 'City of Los Angeles permits in plan check', short: 'LA City plan check', publisher: 'Los Angeles Department of Building and Safety', area: 'City of Los Angeles', url: 'https://data.lacity.org/d/gwh9-jnip',
    provides: 'Plans filed but not yet approved. Only pools, decks, patios and shade structures are used from it.', contact: NO_NAME, lag: 'Loaded weekly.', credit: CITY_LA },
};

// Sources looked at and not used, with the reason. Shown on the Sources tab.
export const CHECKED = [
  { name: 'Burbank permits issued (monthly PDF)', url: 'https://www.burbankca.gov/', why: 'The city site refuses scripted requests. It would work as a monthly hand download, and it carries contractor phones.' },
  { name: 'CSLB contractor list', url: 'https://www.cslb.ca.gov/onlineservices/dataportal/ContractorList', why: 'A person has to submit a web form to download it. It would add phones for the contractors on City of Los Angeles sign-offs.' },
  { name: 'Orange County parcels (last document number)', url: 'https://www.arcgis.com/home/item.html?id=e2c8332606da4e51ad941cacfd2c24ed', why: 'It shows that a document was recorded, not what it was, and gives no date.' },
  { name: 'LA County Assessor portal, ownership history', url: 'https://portal.assessor.lacounty.gov', why: 'Not a published data service, and it sits behind bot protection.' },
  { name: 'City of Los Angeles electrical and mechanical permits', url: 'https://data.lacity.org/d/ysqd-apz7', why: 'A weak signal that adds noise, not leads.' },
  { name: 'Anaheim new business licenses', url: 'https://services3.arcgis.com/hPs600I3X0RTaaaq/arcgis/rest/services/NewBusinessLicenses_AGOL/FeatureServer/0', why: 'The layer publishes no terms of use. The city\'s building permit layer allows commercial use; this one says nothing.' },
  { name: 'Anaheim land use permits', why: 'Its contact names may be private people.' },
  { name: 'LA County restaurant and market inventory', url: 'https://data.lacounty.gov', why: 'A list with no date to act on.' },
  { name: 'Orange County Assessor roll products', url: 'https://www.ocassessor.gov/property', why: 'Paid, and sold by written request or in person.' },
  { name: 'Orange County Clerk-Recorder index', url: 'https://cr.occlerkrecorder.gov/RecorderWorksInternet/', why: 'Lists the people in each document without a property address.' },
  { name: 'LA County Registrar-Recorder index', why: 'Office visits only, and the Assessor layer already covers the county.' },
  { name: 'Glendale, Hermosa Beach, Laguna Beach, Newport Beach, Huntington Beach and Costa Mesa permit reports', why: 'These city sites block scripts. Some may work as monthly hand downloads; not every report has been confirmed to exist.' },
  { name: 'Property data feeds (PropertyRadar, ATTOM, DataTree, ParcelQuest, Regrid)', why: 'Paid. The dependable way to get dated Orange County sales.' },
  { name: 'Shovels permit data', url: 'https://www.shovels.ai', why: 'Paid.' },
  { name: 'Placentia parcel layer', why: 'It holds private owner, buyer and seller names and looks like licensed data posted by mistake. Never used.' },
  { name: 'Torrance quarterly permits', why: 'Published once a quarter, so most records are too old by the time they appear.' },
  { name: 'Long Beach inspection schedule', url: 'https://data.longbeach.gov', why: "The site's rules for automated reading do not allow it." },
  { name: 'LA County Assessor sales layer (PAIS)', why: 'No longer updated.' },
  { name: 'Older city permit layers (Pico Rivera, Manhattan Beach, Lancaster, Monterey Park, Burbank map)', why: 'No longer updated, or without a real permit date.' },
  { name: 'California housing progress reports', url: 'https://data.ca.gov', why: 'Published once a year: too late to act on.' },
  { name: 'Zillow, Redfin, Realtor.com', url: 'https://www.redfin.com', why: 'Their terms forbid automated collection.' },
];
export const NOTES = {
  orangeCounty: 'Orange County home sales are not in any free public record, so Orange County leads come from building permits and business filings only. Dated Orange County sales need a paid data feed.',
  saleDate: "The Assessor's record gives a sale date only. It does not say who bought the home or whether they live there. Some buyers are investors who renovate and resell.",
};
