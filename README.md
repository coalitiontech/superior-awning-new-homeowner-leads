# Superior Awning: new homeowner and project leads

A password-protected lead page for [Superior Awning](https://superiorawning.com/), a family-owned awning and patio cover manufacturer in Van Nuys. It finds homes in Los Angeles and Orange counties that have just changed hands or have an outdoor project under way, and new restaurants, bars and shops, then scores each one and matches it to the company's awnings, patio covers, cabanas, shade sails and commercial work.

A new owner sets up a house in the first months, and a new pool, deck or addition changes where people sit and where the sun comes in. Home sales, building permits, sign-offs, liquor license filings and new business registrations are public, so each one becomes a lead with a date, an address, a grade, the services that fit and a drafted letter.

**Live site:** https://coalitiontech.github.io/superior-awning-new-homeowner-leads/ (password required)

**A fixed data set.** The page covers one 30-day period and does not refresh: permits, license filings and new businesses from Nov 30 to Dec 30, 2026, and homes sold from Oct 31 to Nov 25, 2026. The Los Angeles County Assessor posts sales about 4 weeks late, so those were the latest sales it had. The data holds 2,944 leads from 13 public sources: 420 grade A, 1,073 B, 1,245 C and 206 D. Another 10,879 records were read and left out, each for a stated reason (apartment work, condos, fire rebuilds, roof-only permits on homes with no recent sale, and so on).

Orange County home sales are not in any free public record. Of the 90 Orange County leads, the 58 homes come from Anaheim and Placentia building permits, and the 32 businesses from state liquor license filings and Anaheim building permits. Dated Orange County sales need a paid data feed.

## Lead types

| Group | What it is | Dates | Leads | Letter goes to |
|---|---|---|---|---|
| New owners with a project | A home sold within the last year, then a permit or sign-off in the period | Nov 30 to Dec 30 for the permit | 418 | The Homeowner, at the address |
| Sold Oct 31 to Nov 25 | A Los Angeles County home sale on the Assessor's record | The latest sales the Assessor had posted | 1,206 | The New Homeowner |
| Home projects | A pool, deck, patio, patio cover, addition, ADU or finished new home, with no recent sale | Nov 30 to Dec 30 | 1,019 | The Homeowner, and the company on the permit when one is named |
| Restaurants and bars | A new liquor license, a license changing hands, a new registration or a build-out for a place with seating | Nov 30 to Dec 30 | 175 | Owner or Manager, by trade name |
| Shops and other businesses | New shop fronts, hotels, child care and other street-front businesses | Nov 30 to Dec 30 | 126 | Owner or Manager |

Homes come first: the board opens on the three home groups, and businesses are one click away.

## Tabs

- **Leads**: a board with one column per group, best first or newest first. Each card shows the grade, the address, what happened, and a strip of the period with the trigger day marked. Filter by grade, county, phone or company on file, pool, owner as builder, how recently the home sold, what happened, stage, property type, kind of business, city, source and outreach status; search any address, ZIP, company or permit number. "See as a list" opens a sortable table for one group. Click a lead for who to contact, why now, what to check before writing, the services to offer, a drafted letter (to the property, and to the company on the permit when there is one), status and notes, the permits on file, the record and the score breakdown. When a permit names the owner as builder, or a company, the card and the record say which permit. The counts on the left follow the filters and the outreach status, so a lead set to "Do not contact" leaves them too. Tick addresses, or take the best 40 of a column in one click, and download a mailing list; a record with no ZIP stays off the mailing list, and its letter shows "[ZIP]" for the sender to fill. Status, notes, picks and sender details are saved in your own browser.
- **Companies to call**: every builder or pool company named on the permits behind these leads, listed once with its latest job, phone or state license number, and its jobs one click away. A license number has a Copy button and a link to the state's license lookup page.
- **Services**: the company's services from its website, with how many leads each was matched to. The site prints no prices, so none are shown.
- **Sources**: every source, its publisher, what it gives, contact fields and dates covered, the records left out and why, and the sources checked and not used.
- **Scoring**: grade bands, every rule with its points and how many leads match, grades by group, and a worked example. Written from `scripts/rules.mjs`, so it always agrees with the board.

## Where the data comes from

| Source | Publisher | Area | Cost | Contact fields |
|---|---|---|---|---|
| Parcels with last sale date | Los Angeles County Assessor | Los Angeles County | Free, no key | Property address only. No owner name, no sale price |
| Building permits issued | Los Angeles Department of Building and Safety | City of Los Angeles | Free, no key | Property address and parcel number |
| Permits in plan check | Los Angeles Department of Building and Safety | City of Los Angeles | Free, no key | Property address and parcel number. Only pools, decks, patios and shade structures are used |
| Certificates of occupancy (sign-offs) | Los Angeles Department of Building and Safety | City of Los Angeles | Free, no key | Contractor's business name, address and state license number, when the name is a company |
| EPIC-LA case history | Los Angeles County Public Works | Unincorporated areas and Westlake Village | Free, no key | Property address and parcel number |
| Building permits | Cities of Santa Monica and Pasadena | Those cities | Free, no key | Property address. Pasadena gives the date of last activity |
| Building permits | City of Beverly Hills | Beverly Hills | Free, no key | Property address. The city gives the month of issue, not the day, so only December permits are used, and each lead says it is dated by month |
| Building permits | City of Anaheim | Anaheim | Free, no key | Contractor's name and phone, when the name is a company |
| Building permits | City of Placentia | Placentia | Free, no key | A company name when the record has one |
| New license applications | California Department of Alcoholic Beverage Control | Both counties | Free, no key | Trade name and premises address |
| New business registrations | City of Los Angeles Office of Finance, City of Long Beach | Those cities | Free, no key | Business or trade name and address |

**Checked and not used:** the Orange County Assessor's roll products (paid, by written request); the Orange County Clerk-Recorder index (party names without property addresses); the Orange County parcel layer (shows that a document was recorded, not what or when); the Los Angeles County Assessor portal (not a published data service, behind bot protection); Anaheim new business licenses (the layer publishes no terms of use, while the city's building permit layer allows commercial use); the CSLB contractor list (needs a person to submit a form); Burbank, Glendale, Hermosa Beach, Laguna Beach, Newport Beach, Huntington Beach and Costa Mesa permit reports (their sites block scripts; some may work as monthly hand downloads); Torrance permits (quarterly); older city permit layers that stopped updating; listing sites such as Zillow and Redfin (their terms forbid automated collection); and paid property and permit feeds (PropertyRadar, ATTOM, DataTree, ParcelQuest, Regrid, Shovels). The full list, with reasons, is on the Sources tab.

## Phones and email

Homeowner names, phones and emails are not in any of these records and are not collected. Homes are mailed by role ("The Homeowner") at the property address.

A company is shown only when the permit names one and the name reads as a company. Anaheim permits carry the contractor's phone; Los Angeles sign-offs carry the contractor's state license number and, on most, a business address, with no phone. Many of those addresses have no ZIP: the page marks them "No ZIP on file", and the company letter leaves "[ZIP]" for the sender to fill. New restaurants and shops have no phone in the records: look up the business listing. Check any phone number against the National Do Not Call Registry before calling.

## Privacy

- Homeowners and private people are never named. A record whose only name is a private person's is left out, and the name is not stored.
- Companies, trade names and contractors are shown as the record publishes them.
- Homeowner letters do not mention the sale date, the permit or a contractor. One line at the foot says that sales and permits are public record and how to stop the mail.
- Homes being rebuilt after a fire are left out at every stage.
- Set a lead to "Do not contact" when someone asks. It leaves the board and every mailing list made in that browser.

## How a lead is scored

Points for timing (a permit, sign-off or filing in the last 7, 14 or 30 days; a sale in the last 45 or 60 days), the event (a sale; a permit within 6, 12 or 24 months of a sale; a new pool, deck, patio or outdoor kitchen; a patio cover planned with no builder named; a new home signed off; a new liquor license, a license changing hands, a restaurant or shop being fitted out, a new business location), fit (a single-family house, a pool, a restaurant or bar, a shop front; minus points for an upper-floor unit, a cover someone else is building, a rebuild that empties the house, or several homes on one lot), budget (the size of the job or the home) and contact (full address and ZIP, a trade name, a company, its phone and license). **A** is 75 and up, **B** 60 to 74, **C** 45 to 59, **D** under 45. Every rule and its points are on the Scoring tab. Days are counted back from Dec 30, 2026.

Among businesses, liquor licenses and restaurants weigh the most: a new liquor license is worth 32 points, a restaurant or bar being fitted out 24 and a license changing hands 22, against 16 for a shop or hotel being fitted out and 15 for a new business location. Being a restaurant or a bar adds 20 more, against 7 to 12 for other kinds of business.

## Fixed period, and how to refresh again

Nothing collects data on a timer. The Refresh data job in GitHub Actions has no schedule and is turned off. `--fixed 2026-12-30` in `.github/workflows/refresh.yml` and in `package.json` sets the last day of the period; the page takes its dates and wording from it.

To move the period, change that date in both files, turn the job on and run it once. To go back to a page that refreshes, remove `--fixed` and the date in both files, add a `schedule` with cron lines to the job, set `schedule` in `CLIENT` (`scripts/source-info.mjs`) to the text the Sources tab should show, and turn the job on. The source status table, recent scans and "days ago" come back on their own.

## How a scan handles trouble

None of the sources needs a key. Public sites limit how often a program may ask, and a pause for that is normal: the page keeps the records from the last good pull and says when the next try is.

| What happens | What the scan does | What a page that refreshes shows |
|---|---|---|
| A short wait (the site asks to wait up to 10 minutes) | Waits and carries on | Connected |
| A long rate limit | Stops calling that source, records when the limit clears, and skips it on later scans until then | "Paused, limit reached" or "Paused until its limit resets", with the time of the next try and the records from the last good pull |
| A source stops part way through | Keeps what it got and fills the rest from the last complete pull | "Connected, some lookups deferred" |
| Parcel lookups for permits cannot all be made | Uses earlier answers where it has them, asks again next scan | "Connected, some lookups deferred"; after four scans in a row, "Connected, lookups keep failing" |
| Site down, server errors, no connection | Retries with growing waits, then uses the last good pull | "Not responding", with the time of the pull shown |
| A main source answers with no records, or with far fewer than last time, or most rows cannot be read | Treated as an outage; a good pull is never replaced by an empty or broken one | "Not responding" |
| The newest record is older than the source usually is | Uses it, and says so | "Connected, may be delayed" |
| A site refuses the request, a source fails four scans in a row, or the fallback is over 3 days old | Publishes with the last good pull and marks the run failed, so GitHub emails the repository owner | "Request refused" or "Not responding" for that source, with what to do |
| No leads from any main source and nothing to fall back on, the tests fail, or the page check fails | Leaves the live page as it was and marks the run failed | The previous page |

On a page that refreshes, the Sources tab has a source status table and a row for each of the last 14 scans, and the header shows a one-line summary. A fixed page shows neither, because nothing is being checked. Each GitHub Actions run writes the status table to its run page. The repository is public, so logs and run summaries carry counts and statuses only, never a name or an address.

Between scans the collector keeps its history (each source's last good pull, cached parcel lookups and the status record) in `state/cache.enc`, encrypted with the site password. If main moved while a scan ran, `scripts/publish.sh` merges the two histories before pushing, so nothing either scan collected is lost.

`npm test` runs the failure tests against mock versions of the sources: short and long waits, scans during and after a limit, outages, empty and partial answers, a refused request, repeated failures, stale data, the encrypted history and the page check. Other tests cover the permit wording, privacy rules, what is left out and why, and that nothing on the page needs hand updates (no fixed years, prices or one-day summaries). The job runs them before every scan.

## Repository size

Each scan commits two encrypted files: the page (about 0.9 MB) and the saved history (about 1.4 MB). Git keeps every version, so the repository grows by about 2.3 MB a scan. If it grows too large to clone comfortably, the owner can squash the old scan commits into one and force-push; the site needs only the current page and history. The job never does this on its own.

## Password protection

`docs/index.html` holds the whole page encrypted with AES-256-GCM, using a key derived from the password (PBKDF2-SHA256, 310,000 rounds). The repository and site are public, but the lead data cannot be read without the password. No plain-text data is committed: `data/`, `.cache/` and `.env` are git-ignored, and `scripts/leak-check.mjs` looks for lead and contact names in every file git would publish.

## Rebuild locally

The job does all of this when it is run. To do it by hand: Node 20.12 or later, no packages, no keys. `SOCRATA_APP_TOKEN` in `.env` is optional and raises the City of Los Angeles limit.

```bash
npm run collect                                  # every source, for the fixed period -> data/leads.json
node scripts/collect.mjs --rescore               # re-score the last pull after changing points, no fetching
node scripts/collect.mjs --without placentia     # leave a source out
node scripts/build.mjs --preview                 # plain-text preview -> data/preview.html (never published)
SITE_PASSWORD='...' node scripts/build.mjs       # encrypted page -> docs/index.html
SITE_PASSWORD='...' node scripts/verify-page.mjs # check the page before publishing
node scripts/leak-check.mjs                      # no lead names in tracked files
npm test                                         # failure and rule tests
```

Before a local scan, pull the latest history so it does not start from scratch, and save it after:

```bash
git pull
SITE_PASSWORD='...' node scripts/state.mjs unpack
npm run collect
SITE_PASSWORD='...' node scripts/state.mjs pack
```

To run it on GitHub: Actions, Refresh data, Enable workflow, Run workflow. The dates stay the same.

## Files

```
web/app.html, app.css, view.js   the page: board, list, record panel and document tabs
web/config.js                    labels, filters, why-now lines, letters, CSV layouts
web/core.js                      filters, sorting, status, exports
web/gate.html                    password page
scripts/collect.mjs              runs every source, falls back on trouble, writes data/leads.json
scripts/adapters.mjs             how each source is read
scripts/source-info.mjs          what the Sources tab says about each source
scripts/permits.mjs              what a permit is about
scripts/privacy.mjs              names, notes and phones
scripts/model.mjs                records to leads, and what is left out
scripts/rules.mjs                points, grades and services
scripts/lib.mjs                  paced API client, waits and retries
scripts/state.mjs                encrypted history between scans
scripts/build.mjs                inlines and encrypts the page into docs/
scripts/verify-page.mjs          the check before publishing
scripts/publish.sh               pushes a scan, merging history if main moved
scripts/leak-check.mjs           looks for lead names in tracked files
sources/services.json            the company's services, from its website
test/                            failure tests against mock APIs, rule and privacy tests
.github/workflows/refresh.yml    the job that builds the page, started by hand
state/cache.enc                  encrypted collector history
BRAND.md                         brand, claims and limits from the company's website
DESIGN-BRIEF.md, DESIGN-AUDIT.md design direction and each visual decision
```
