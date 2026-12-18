# Brand and business: Superior Awning

Read from the client's own site on 2026-12-17. Nothing was signed in to or submitted. The cookie banner was declined (Deny).

Site: https://superiorawning.com/ (WordPress, Enfold theme, Yoast sitemap, 68 pages and 154 blog posts).

Pages read: home, about-us, contact-us, landing-page-2, residential-awnings, commercial-awnings, all 31 product and service pages in `sources/services.json`, 16 city and region pages, the materials and color chart pages (sunbrella-colors, awntex-70, awntex-120, textilene, textilene-nano-95, standard-aluminum, alumawood-colors, solara-patio-cover-colors, equinox-colors, aluminum-awning-colors, fixed-louver-awning-colors, valance-options, retractable-awning-hardware, stationary-canvas-awning-frame-paint, shade-sail-fabric-color-chart), sitemap and blog index. Computed styles were measured in the browser on the home page.

## 1. Logo

| Item | Value |
|---|---|
| File | `web/logo.png`, 265 x 156 px, transparent PNG |
| Source | https://superiorawning.com/wp-content/uploads/2018/01/logo_withspace2.png (the logo named in the site's own schema data), 265 x 200 px |
| Edit | Only the empty transparent rows above and below were trimmed. Pixels are unchanged. |
| Header file | The header shows `sa_logo-min.png` at 150 x 90 px. It is the same artwork at lower resolution, so the larger file was used. |
| No SVG | The site has no SVG logo, no apple-touch-icon and no srcset. The og:image is a storefront photo, not the logo. The favicon is `favicon.ico`. |
| Reversed version | The footer uses `footerlogo.png` (120 x 72, white lettering, for the dark footer). It is too small to use. The main logo is full color with navy lettering, so it works on a light page as is. Do not place it on a dark background. |
| Logo colors | Red #B32017 (canopy stripes) and very dark navy #000020 (lettering). |

Artwork: a red and white striped awning dome over the word SUPERIOR in heavy navy capitals, with "Awning" in a thin script below.

## 2. Theme

All values were measured on https://superiorawning.com/ on 2026-12-17 unless the page is named.

### Type

| Role | Family | Where measured | Source |
|---|---|---|---|
| Headings | Droid Sans, then Helvetica, Arial, sans-serif | h1, h2 (34 px), h3 (15 to 18 px) on the home page. Declared weight is 100, which renders as the regular face. Letter spacing 1 px on section h2s. | Google Fonts file `fonts.gstatic.com/s/droidsans/v19/...woff2`, loaded from `fonts.googleapis.com/css?family=Open+Sans:400,600|Droid+Sans` |
| Body | Droid Sans, 16 px, weight 400 | body, paragraphs, buttons, nav (nav is 14 px, weight 600) | same file |
| Unused | Open Sans is requested but did not load | document.fonts | n/a |

Droid Sans is the older Android face. If it will not load for the demo, use Noto Sans, its direct successor with the same structure, as the closest Google Font. The design roll should treat the brand pairing as one humanist sans family. A serif display face would not match the site. Do not use the banned defaults from `design.md`.

### Colors

| Role | Hex | Where measured |
|---|---|---|
| Accent (brand red) | #B31F17 | "Schedule a free consultation" button fill and link text on the home page. The red band section and the top phone bar use #B32017. The logo stripes are #B32017. |
| Darkest ink | #1A1E21 | Footer and socket bar background (`#footer`, `#socket`) |
| Heading text | #222222 | h2 and h3 on the home page |
| Body text | #444444 | body on the home page |
| Nav text | #555555 | Main menu links |
| Light surface 1 | #FFFFFF | Most home page sections |
| Light surface 2 | #EBEFF1 | Alternating home page sections (cool light grey) |
| Input surface | #F8F8F8 | Form fields on the contact form |
| Rule color | Not distinct on the site | Borders measure #F9F9F9 at 0.6 px, too faint to use. The only visible rule is an hr at #666666. For the demo, derive a rule of #D5DADD from surface 2, and say it is derived. |
| Navy (logo only) | #000020 | Logo lettering. Never measured as a site color. |

### Contrast checks

| Pair | Ratio | Result |
|---|---|---|
| #B31F17 text on white | 6.72:1 | Passes 4.5:1. No darker shade needed for links. |
| #B31F17 text on #EBEFF1 | 5.81:1 | Passes. |
| White text on #B31F17 fill | 6.72:1 | Passes for buttons and chips. |
| #444444 on white | 9.74:1 | Passes. |
| #222222 on white | 15.91:1 | Passes. |
| White on #1A1E21 | 16.78:1 | Passes. |
| #B31F17 on #1A1E21 | 2.50:1 | Fails. Never set red text on the dark footer color. Use white text with a red rule or fill. |

No contrast fix is needed on a light page.

### Buttons and corners

| Element | Style | Measured on |
|---|---|---|
| Primary button | Fill #B31F17, white text, 13 to 16 px, no uppercase transform in CSS (the label is typed in capitals), 1.7 px white border | "Schedule a free consultation" on the home page |
| Form submit | Same fill, radius 5 px, 1.7 px white border | Consultation form, home page |
| Secondary button | Transparent fill, #B31F17 text and 0.6 px #B31F17 border, radius 0 | "About Superior Awning" on the home page |
| Form fields | #F8F8F8 fill, 5 px radius | Contact form |
| Links | #B31F17, no underline at rest, 16 px | Body links on the home page |
| Corner radius | 0 px on buttons and cards, 5 px on form fields and the form button | Home page |

For the demo use a corner of 0 or 2 px. Both sit inside the site's range.

## 3. Branding

### Imagery

Photography leads. The home hero is a full-width photo of a stucco shopping arcade with tan dome awnings and palm trees, with a translucent black bar behind the white headline. Inner pages carry a gallery of project photos ("Featured Projects") and a strip of 88 client logos on the home page. Color chart pages show fabric swatches. There are no illustrations, icons or charts. Photos are warm, sunny, Southern California exteriors. A dashboard should stay flat and quiet beside them: white and cool grey surfaces, one red accent, no imagery of its own.

### Density

Low density and marketing-led: wide white sections, large 34 px section headings, short blocks of three features, long single-column product text. Inner product pages are long text with a hero strip and a color chart link list. The nav is a seven-item top bar with a mega menu.

### Tone

Third person company voice ("Superior Awning is..."), plain and confident, with superlatives and trade phrases ("custom", "premium", "built to order"). Product pages are written in complete sentences with some second person ("your windows"). City pages are templated and repeat the same blocks. Letters can be warm and direct, but should avoid the site's superlatives because they are claims that need a source (see section 5).

Two short quotes:

- "A family-owned business for over 40 years" (about-us, https://superiorawning.com/about-us/)
- "All projects are built to order and custom fit to your specifications." (city and residential pages, for example https://superiorawning.com/los-angeles-ca-awning-services/)

## 4. Business

### Who they are

Superior Awning is a custom awning and shade manufacturer headquartered in Van Nuys, California. The about page calls it Southern California's largest manufacturer of custom awnings and canopies for residential, commercial and industrial properties, family owned, with American-made products. It designs, engineers, builds and installs.

### Who they serve

Homeowners, businesses and industrial and institutional sites (schools, parks, hotels, restaurants, office parks, apartment buildings). The retractable page names homeowners, architects and commercial builders. Several pages name architects, home builders, remodelers, landscape designers and contractors. A testimonial from a customer says they use Superior for an office, rental properties and a residence.

The site never mentions new homeowners, home sales, remodeling permits or any lead program.

### Products and services

The full list is in `sources/services.json` (31 pages: 7 residential, 8 commercial, 16 both). Audience was set from the page text where it says who it is for. Where the page text does not say, the audience follows the site menu group and is noted in the summary.

| Group | Pages | Audience |
|---|---|---|
| Awnings | residential-awnings (hub), canvas-window-or-door-awnings, aluminum-awnings, spear-awnings, retractable-awnings, hanger-rod-standing-seam-awning | residential hub, rest both |
| Patio covers | patio-covers (hub), canvas-patio-covers, aluminum-patio-covers, alumawood-patio-covers, louvered-patio-cover, slide-wire-patio-covers, modern-pergola-patio-covers, patio-shade-tarps-patio-rooftops, mobile-home-awnings | mostly both or residential |
| Cabanas, carports, sails | cabanas, carports, shade-sails-tension-structures | both |
| Curtains, covers, tarps | outdoor-curtains-shades-drapes, fence-covers-fence-screens-gate-covers, flat-tarps, shades-covers-tarps-and-replacements, awning-fabric-replacement | both |
| Commercial | commercial-awnings (hub), storefront-awnings, entrance-canopies, restaurant-awnings, industrial-awnings, school-and-playground-shade-covers, all_commercial_shade, tension-canopies | commercial |

Motorized: there is no motorized page. Motorization is named on the retractable awnings page (manual crank or Somfy tubular motor, with wall switch, remote or phone app), the roller shades page (manual or motorized) and the restaurant awnings page. City pages list "Motorized Awnings" as a service line.

Not products: the materials and color chart pages (Sunbrella, Awntex 70 and 120, Textilene 90 and 95, Solamesh sail fabric, Standard, Alumawood, Solara and Equinox aluminum, fixed louver and solid deck aluminum, valance options, retractable hardware, frame paint).

### Materials and fabrics named

- Sunbrella solution-dyed acrylic canvas, with a ten-year mill-backed warranty (asterisk on the page, details on a warranty PDF)
- Gore Tenara lifetime thread, galvanized steel awning frames, American-made galvanized steel with commercial enamel (about-us, frame paint page)
- Aluminum: Standard (white, cream, neutral, light oak, dark oak; smooth or wood-grain), Alumawood (wood-grain embossed, Aluma-Shield paint, five colors), Equinox (louvered roof), Solara (adjustable roof), fixed louver, solid deck
- Solar screen fabrics: Textilene 90 (blocks up to 90 percent) and 95, Awntex 70 (up to 70 percent) and 120
- Sail fabrics: Solamesh, Polyfab, shade factor up to 90 percent on the shade sail page
- Serge Ferrari Soltis screen fabric (pergolas), industrial vinyl (fence covers), Somfy motors and German-engineered retractable hardware (white, ivory, beige, bronze)

### Service area

The site names four counties: Los Angeles, Orange, Ventura and Santa Barbara. See section 6.

### Current offers

No price list, discount, rebate or financing offer appears on the main site. The only standing offer is a free consultation. A pop-up on the landing page offers "Free On-Site Consultation & Estimate" with a professional shade designer. See section 5 for the price-match line, which is on one landing page only.

There is no catalog, no cart and no Shopify or WooCommerce endpoint. Prices are not published.

## 5. Claims a letter might repeat

Quotes are short and exact. Each has the page it came from. Conflicts between pages are flagged because a letter must not repeat a number the site contradicts.

| Claim | Exact wording | Page | Status |
|---|---|---|---|
| Years in business | "A family-owned business for over 40 years" | https://superiorawning.com/about-us/ | Also "for more than 40 years" on the Long Beach, Beverly Hills, Glendale, West Hollywood and Thousand Oaks pages. |
| Years in business (conflict) | "since 1984" | https://superiorawning.com/retractable-awnings/ | Matches 40 plus. Dec 2026 minus 1984 is 42 years. |
| Years in business (conflict) | "Serving Southern California for 35 years" | Meta descriptions of retractable-awnings, spear-awnings, cabanas, carports, mobile-home-awnings, school pages | Older text. Contradicts 40 plus. |
| Years in business (conflict) | "With more than 20 years of experience" | https://superiorawning.com/aluminum-awnings/ and canvas, spear pages | Contradicts 40 plus. |
| Years in business (conflict) | "for more than 30 years" | https://superiorawning.com/mobile-home-awnings/ | Mobile home line only. |
| Recommended wording | Use "over 40 years", the about page claim. Put "[confirm years in business]" in the sender hand-off list. | n/a | |
| Family owned | "A family-owned manufacturer of American-made products" | https://superiorawning.com/about-us/ | Clear. |
| Largest manufacturer | "Southern California's largest manufacturer of fine custom awnings and canopies" | Home page and about-us | Self-described superlative. |
| License | "Our company is licensed and insured" | https://superiorawning.com/patio-covers/ | No license number is printed anywhere on the site. Leave "[license number]" as a placeholder. |
| LADBS | "Our LADBS certification" | https://superiorawning.com/all_commercial_shade/ | Commercial page only. |
| Free estimate | "Call Us Today For A Free On-Site Consultation & Estimate" | https://superiorawning.com/ | Free consultation is on every page. Free written estimate is on pergola and tension canopy pages. |
| Warranty (aluminum patio covers) | "a 20-year limited warranty" | https://superiorawning.com/aluminum-patio-covers/ | Standard aluminum line only. |
| Warranty (retractables) | "Limited lifetime coverage on the frame and arms" and "Ten-year coverage on Sunbrella fabric" | https://superiorawning.com/retractable-awnings/ | Qualified as "limited". |
| Warranty (canvas window awnings) | "5 to 10-Year Fabric Warranties depending on your material selection" and "Limited Lifetime Warranty on structural frames" | https://superiorawning.com/canvas-window-or-door-awnings/ | Varies by material. |
| Warranty (general) | "the best warranties in the industry" | Many product pages | Superlative, not a measurable claim. |
| Manufacturing in-house | "Every awning is built from scratch in our own facility" | https://superiorawning.com/canvas-window-or-door-awnings/ | Also "Frames are cut, welded, and powder-coated in-house" on the retractable page. |
| Design included | "our design services are included" | https://superiorawning.com/about-us/ | |
| Installation time | "Most residential installations are completed in a single day" and lead times "averaging four to six weeks" | https://superiorawning.com/retractable-awnings/ | Retractables only. |
| Price match | "We will match any legitimate competing quote." | https://superiorawning.com/landing-page-2/ | Paid-ad landing page only, not linked from the site menu. Do not repeat without sender sign-off. |
| Permits | None | n/a | The site never says it handles permits. It says structures are "engineered to meet building code requirements" (canvas patio covers, louvered patio covers). Do not claim permits are handled. |
| Financing | None | n/a | No financing on the site. Do not mention it. |
| Offers | None beyond the free consultation | n/a | |
| Service crews | "local sales representatives in all areas and dedicated installation crews" | https://superiorawning.com/contact-us/ | |

## 6. Limits and qualifiers on the site

- Retractable awnings: "widths up to fifty (50) feet and projections up to sixteen (16) feet". Pitch adjusts 5 to 40 degrees. Lead times depend on fabric availability.
- Warranties are "limited" (frames and arms) and the Sunbrella ten-year coverage carries an asterisk pointing to the mill warranty. Fabric warranty length depends on material.
- Standard aluminum 20-year warranty applies to the standard line only, not Alumawood or Equinox.
- Shade and UV figures are "up to": up to 98 percent UV (canvas window awnings), shade factor up to 90 percent (sails) and up to 95 percent (Los Angeles page), Awntex 70 blocks up to 70 percent.
- Energy claim: "20 - 25 percent in many Southern-California homes" on retractable awnings. Qualified as "many", so do not state it as a promise.
- "Residential and commercial styles available" on the hero of most pages. Aluminum awnings are "suitable for windows and doors in both residential and commercial spaces."
- Everything is "built to order" and "custom". There is no off-the-shelf product and no published price.
- Tension canopies, school covers, industrial covers and the commercial group are written for commercial and institutional buyers only.
- Slide wire and pergola pages are aimed at architects, landscape designers, builders and remodelers as well as owners.
- The home page cookie banner offers Accept or Deny. No other gate or sign-in was met.

## 7. Contact details as printed

The site prints three different phone numbers.

| Item | Value | Where |
|---|---|---|
| Phone (header bar and footer, home, about, blog) | (866) 524-0142 | https://superiorawning.com/ and https://superiorawning.com/about-us/ |
| Phone (product, city and contact pages, landing page) | (833) 609-4900 | https://superiorawning.com/contact-us/ and every product page header |
| Phone (meta descriptions only) | (800) 780-02-01 | Meta text on spear, retractable, cabana, carport, restaurant and other product pages. Not shown on the page itself. |
| Fax | (818) 780-7993 | Footer and contact page |
| Main address and factory showroom | 14555 Titus St., Van Nuys, CA 91402 | Footer and contact page |
| Second office | 300 East Esplanade Drive, 9th Floor, Oxnard, CA 93036 | Contact page |
| Third office | 200 Spectrum Center Dr #300, Unit Number 3101, Irvine, CA 92618 | Contact page |
| Hours | "Monday to Friday 8:00 am to 4:00 pm (excluding major holidays)" | https://superiorawning.com/contact-us/ (product pages: Mon - Fri: 8 am - 4 pm) |
| Email | None printed. Contact is by form only. | Contact and home page |
| Social | LinkedIn only | Footer |

Recommendation for the sender block: use (833) 609-4900, the number on the contact page and every product page, and put "[confirm phone]" in the hand-off because (866) 524-0142 is on the home header.

## 8. Service area and city pages

Yes, there are city and region pages (category https://superiorawning.com/category/locations/, listed on https://superiorawning.com/sitemap/). They are templated: each has a short history of the city, then the same service blocks (aluminum, canvas, retractable, motorized, cabanas, patio covers, sail shades). They do not carry local project lists or permit information.

Stated service area on the about page: "the counties of Los Angeles, Orange, Ventura and Santa Barbara for over 40 years". The contact page says crews serve "from Santa Barbara to San Juan Capistrano". The home and contact pages show four tiles: Los Angeles, Orange, Ventura, Santa Barbara. One product page (aluminum awnings) also says "Los Angeles, Orange County, Riverside, and surrounding areas".

| County | Place pages |
|---|---|
| Los Angeles County | Los Angeles (/los-angeles-ca-awning-services/), Beverly Hills (/beverly-hills-awning/), Culver City (/culver-city-ca-awning-services/), Glendale (/glendale-awning-service/), Long Beach (/long-beach-awning-service/), Malibu (/malibu-ca-awning-services/), Pasadena (/pasadena-ca-awning-services/), Santa Monica (/santa-monica-ca-awning-services/), Torrance (/torrance-ca-awning-services/), West Hollywood (/west-hollywood-awning-services/), Sherman Oaks (shares a page with Thousand Oaks, /thousands-oaks-sherman-oaks-awning/) |
| Orange County | Orange County overview (/orange-county-ca-awning-services/), Anaheim (/anaheim-ca-awning-services/), Irvine (/irvine-ca-awning-services/), Laguna Beach (/laguna-beach-ca-awning-services/) |
| Ventura County | Thousand Oaks (same shared page) |
| Santa Barbara County | Santa Barbara (/santa-barbara-ca-awning-services/) |

The Orange County page also names Santa Ana, Huntington Beach, Newport Beach, Dana Point and San Clemente, but only as background facts about the county, with no page of their own. Testimonials name Laguna Beach and Hermosa Beach (Los Angeles County). Only 10 Los Angeles County cities, Anaheim, Irvine and Laguna Beach in Orange County, and the Sherman Oaks neighborhood have a page, out of roughly 120 cities in the two target counties. Letters should say "Los Angeles and Orange County" and not name a city as a service area unless it is in the table above.

## 9. Things not found

- A license number (CSLB or other).
- Any statement about permits, permit handling or remodeling.
- Financing, rebates, seasonal sales or a published price.
- A published email address.
- A catalog endpoint (this is a WordPress marketing site with no store).
- An SVG logo, a reversed logo of usable size, an apple-touch-icon.
- Which phone number is current (three appear).
- Which years-in-business claim is current (20, 30, 35, 40 and "since 1984" all appear).
- The details of the Sunbrella, standard aluminum, Solara and Equinox warranties (they are linked as documents and were not opened).
