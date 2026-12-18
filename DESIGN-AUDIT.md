# UI audit

Baseline: a stock dashboard would open with a row of number cards, a left menu, one long table in Inter or Roboto, a status board with four empty columns, and a red, amber and green badge on every row. Each line below is one decision and the reason. Brand values are in `BRAND.md`; the rolled direction and its overrides are in `DESIGN-BRIEF.md`.

## Structure

| # | Decision | Why |
|---|---|---|
| 1 | A board whose columns are lead groups | Every lead starts as New, so columns by outreach status would open with one full and the rest empty (override in `DESIGN-BRIEF.md`). The groups also decide which letter goes out |
| 2 | The three home columns open first, in order of value. Businesses sit one click away in a two-way switch that shows both counts | New homeowners are the request; businesses were added as a separate group |
| 3 | Each column draws 12 leads, shows its full count, and adds 12 at a time. "See as a list" opens the same group as a sortable table, 60 rows at a time | There are thousands of leads. The page stays fast and the count stays honest |
| 4 | Cards are ruled rows in one white sheet, not floating tiles. The grade sits in a small tile inset in each card, with a gap above and below | More leads fit on a screen. Full-height cells joined into one solid red bar when several A leads sat together, and the column stopped reading as separate cards |
| 5 | Counts are stacked in a narrow left column, and each is a button: it filters the board or opens a group. They count the list on screen (Homes, Businesses or one group), filters and status included, so they match the toggle and Export | The roll asked for stacked figures. A number the user cannot act on would be decoration. Counting what the board shows keeps them in step with the tabs and columns. The phone and contractor counts say they include every company, because the Scoring rules count a narrower set |
| 6 | Filters open in place of the counts and push the board aside. At 1200 px and under the page moves over for them and the board shows one column with a switch | The result of a tick stays in view while ticking, and the switch shows how it changed each group |
| 7 | Nothing ticked means no limit. The first tick in a group narrows to that value | With about a hundred cities, a list that starts fully ticked cannot be used |
| 8 | The record opens in a 560 px drawer with Previous and Next. The page makes room for it: the board drops to the open lead's column and a list turns into cards | The roll asked for a drawer. Laid over the board, it hid the third column and often the very lead that was clicked |
| 9 | Status is a select in the record, a dark mark on the card, and a filter | It is a fact about a lead, not its place on the board |
| 10 | Companies have their own tab, each listed once, latest activity first. A date column says what happened and how long ago. Opening a company lists its jobs, newest first | A builder with several jobs gets one call, and the caller sees who is active now |
| 11 | Phone and license share one column on that tab | Each is missing on many rows. Two half-empty columns would push the last one off a small screen |
| 12 | A state license shows the number, a Copy button, and a link that reads "Look up license N at CSLB" | The state's direct record link opens a blank form, so the link goes to the search page and the number has to be pasted in |
| 13 | The two tables that count leads by source name the count differently: "Leads with its records" and "Leads it dated", each with a sentence above | A lead with a sale and a permit belongs to both sources in one table and to one in the other. Without the words, the numbers look wrong |
| 14 | A source at its request limit reads "paused", with the time of the next try, and an open square instead of a red one | A pause is normal. Red is kept for a source that does not answer |
| 15 | "Recent scans" lists only the sources that had trouble, then how many were fine | One column per source would run off the page with this many sources |

## The two weekly jobs

| # | Decision | Why |
|---|---|---|
| 16 | "Pick the best 40 to mail" on each column. It takes leads still marked New that have a street and a ZIP. The number is the user's to change | The weekly job is "these addresses, as a file". It takes two clicks: pick, download |
| 17 | A bar at the foot holds the count, the download and "Mark as contacted" | Marking the batch means the same button brings the next ones a week later |
| 18 | "Best first" and "Newest first" apply to every column | Mail goes by grade; calls go by freshness |
| 19 | The mailing file leaves out leads with no ZIP and leads marked Not now or Do not contact, and the bar says how many | A row that cannot be delivered, or should not be, must not go out unseen |

## Brand

| # | Decision | Why |
|---|---|---|
| 20 | Droid Sans for everything, two weights. Noto Sans loads only if it fails | The site's only face (`BRAND.md`, Type). One family is enough for a tool |
| 21 | The red bar at the top carries the source status and the dates covered | The site has the same bar with its phone number. Here it holds the fact a user checks first |
| 22 | Ground #EBEFF1, white sheets, ink #1A1E21, text #444444 | Site values (`BRAND.md`, Colors). Light, because the only usable logo has navy lettering |
| 23 | Brand red #B31F17 for links, the main button, the grade ramp and the trigger day. Black for switches and status | 6.7:1 on white and 5.8:1 on the ground, so no darker shade was needed. Black keeps "selected" apart from "grade A" |
| 24 | Rule #D5DADD is derived, and #7D868C outlines fields and buttons | The site has no visible rule. Control outlines need 3:1 |
| 25 | Square sheets, 4 px corners on buttons and fields | The site has square blocks and softer form fields; the roll gave 4 px |
| 26 | The logo file is used as it is, on white | `BRAND.md`, Logo |

## The memorable detail

| # | Decision | Why |
|---|---|---|
| 27 | The grade tile is filled with one of four steps of the brand red, with the letter and score on top. The three light steps get a thin red outline | One hue, light to dark, reads as more or less. The letter carries it without color. The outline keeps the lightest step visible on a selected card |
| 28 | The trigger strip: one cell per day of the lead's own window, the trigger day filled | Thirty days for permits and sixty for sales look different at a glance, and age can be compared down a column |
| 29 | A grey mark shows the sale when it falls inside a permit's window. A month-only date shades its whole month | The strip must not show a day the city did not publish |
| 30 | No other chart anywhere | The roll said none, and counts beside words answer the questions people ask here |

## Words

| # | Decision | Why |
|---|---|---|
| 31 | The date always says what it is: sold, permit issued, signed off, plans filed, last activity, location start | Sources date different things. One "Date" label would hide that |
| 32 | Orange County's missing sales are explained in three places: under the Sold heading, in the column the county filter empties, and on the Sources tab. The Sources sentence lists every source with Orange County leads and its count, homes and businesses apart | Those are the places a reader would wonder. Liquor licenses and business registrations reach Orange County too, so a sentence naming only permits was wrong |
| 33 | Cautions sit between "Why now" and the letter | They matter before writing, not after |
| 34 | Homeowner letters name no sale, date, permit or builder. The reason a service was matched stays on the page, and the letter carries a general line about the service instead | A letter must not read as if someone is watching the house (`LEAD-MODEL.md` 13.2). "Pool permit: shade for the pool deck" is for the sales team |
| 35 | Blanks such as [license number] stay in the letter, and a line under it counts them until they are filled in | `BRAND.md` marks these facts as unconfirmed |
| 36 | The opening line of a business letter follows the record: a new license, a license changing hands, a registration or a building permit | Saying "newly registered" about a permit would be false |
| 37 | "Any awning frames already there can be recovered" | The record does not say the place has an awning |

## Small screens, keyboard and print

| # | Decision | Why |
|---|---|---|
| 38 | At 820 px and under, one column at a time with a switch that shows each group's count | No sideways scrolling |
| 39 | Document tables stack when their own space is under 800 px, not when the window is | The same table has to fit a phone and the space beside an open record |
| 40 | On a phone the counts move below the leads, tables become stacked rows with their headings, and targets are 44 px | The leads come first; a wide table cannot be read on a phone |
| 41 | Focus ring in ink, white on the red bar and on dark switches, drawn inside the edge where a neighbor would cover it. Esc closes the record, then the filters. Focus returns to the lead that was open | 3:1 or better on every surface |
| 42 | Printing a list drops the controls and keeps the grade cells | A filtered list can go along on a call or a site visit |

## Left out

| # | Not used | Why |
|---|---|---|
| 43 | Dragging cards between columns | The columns are facts from the record, so there is nothing to drag |
| 44 | Awning stripes, photos and icons | The site's photos carry that look. A working page beside them should stay flat |
| 45 | Shadows, gradients and status colors | Rules and the one red do the work |
| 46 | The line about a patio cover follows the record's cover state: only a cover in plans or an open trellis may sound open to a quote; a taken job says another company has it | The page must agree with the points. Homeowner letters stay general and never say who has the job |
| 47 | When the owner builds one part of a job and a company is named on another, the card and the caution name both permits. Chips use a noun ("Owner as builder: patio cover removal", "Company on: new pool or spa"); cautions say "the sign-off for an addition" | "Owner as builder" beside a company chip read as a contradiction |
| 48 | Recent scans shows one plain line, built from the schedule, until the first scheduled scan writes rows. Before that the header gives the time of the last pull | An empty table, or "Checked never", reads as a fault |
| 49 | A letter to a place or a company with no ZIP on the record prints [ZIP] as a blank to fill, and the record and Companies tab say "No ZIP on file" beside the address | A city line that stops short looks broken, and the blank count under the letter flags it |
| 50 | Each source's window comes from the data and shows in a Window column on the Sources tab. A source that dates by month only is named in the header line, and its leads carry a short note under the date in the record | A lead dated by month can sit before the window start shown in the header. Without a word, the header looks wrong |
| 51 | When a lead names more than one company, each gets its own letter or call note, with the company's name on the tab; the ones with a phone or address come first. A note for a company with nothing on file names the other company that has something | A single note for the first company said "No phone or address" when the second had a P.O. Box |
