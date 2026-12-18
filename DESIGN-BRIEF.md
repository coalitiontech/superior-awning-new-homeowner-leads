# Design brief: Superior Awning

Rolled 2026-12-17 by lead-gen-demo/scripts/design-roll.mjs (seed 777582027). Demo number 4 in this machine's history.

| Axis | Pick | What it means |
|---|---|---|
| Layout archetype | `board-pipeline` | Columns by outreach status (New, Contacted, Quote sent, Won, Not now), compact lead cards, filters in a drawer, record in a side panel. |
| Surface | `ink` | Dark UI: near-black ground, off-white text, accent lifted for contrast. No pure #000. |
| Density | `comfortable` | Rows about 52 px, 14 to 15 px text, more air between groups. |
| Grade treatment | `heat-cell` | Grade column filled with a 4-step tint ramp of the accent, letter on top. |
| Figures | `stack` | Figures stacked in the top of the filter rail or a narrow left column. |
| Detail view | `drawer` | Right drawer over the list, 520 to 560 px. |
| Charts | `none` | No charts. Tables and counts only. |
| Corner radius | `4` | 4 px corners. |
| Signature element | `trigger-strip` | A 30-cell strip of the window with the lead's trigger day marked, on every row or in the record. |
| Fallback type | `Bricolage Grotesque / Atkinson Hyperlegible` | Bricolage for headings, Atkinson for dense data. |

## Apply it

1. Pull the client's fonts and colors from their site (references/design.md, section 2). They replace the fallback type and tint the surface. Log each value in DESIGN-AUDIT.md.
2. Rewrite web/view.js for the `board-pipeline` archetype. web/core.js stays as it is.
3. Write app.css tokens first (ink, text, muted, accent, accent-ink, rules, surfaces, fonts, radius 4 px, row height for `comfortable`), then components.
4. Spend boldness only on the signature element: A 30-cell strip of the window with the lead's trigger day marked, on every row or in the record.
5. Run slop-check, render at 1440, 1100 and 390 px, run impeccable critique, fix, look again.

If the brief fights the client's brand or the user's request, the brand and the request win. Note the override in DESIGN-AUDIT.md.

## Overrides for this client (these win over the table above)

| Axis | Change | Why |
|---|---|---|
| Surface | Light, not `ink`: the site's #EBEFF1 as the ground, white where data sits | The client's only usable logo has navy lettering and cannot sit on a dark page. The site itself is light |
| Type | Droid Sans (the site's only face), or Noto Sans, its successor, if it does not load. No fallback pairing | Brand type beats the roll |
| Accent | Brand red #B31F17, white text on it. Never red text on a dark fill | BRAND.md contrast table |
| Board columns | By lead group (from LEAD-MODEL.md), not by outreach status | Every lead starts as New, so a status board would open with one full column and four empty ones. Status stays as a mark on the card, a control in the record and a filter |
| Long columns | Best leads first, a limited number per column with the full count shown and a way to see all; also a way to see one group as a plain list | There can be thousands of leads |
| Trigger strip | Covers the lead's own window (30 days for permits, 60 for sales), from the data | Sources have different windows |
