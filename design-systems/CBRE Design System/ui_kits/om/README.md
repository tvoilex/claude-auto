# CBRE — Offering Memorandum (OM)

A multi-page institutional sales document used by **Capital Markets** to market an investment property to qualified buyers. This UI kit recreates the OM as a scrollable web document with a full-bleed cover, tab dividers, fact tables, a five-year pro forma, a rent roll, a market overview, and a transaction-team page — all carrying the signature `:: SECTION` markers and the standard reliability disclaimer at every page foot.

## Files
- `index.html` — Full OM rendered as a vertical stack of 11×8.5 landscape pages
- `OMCover.jsx` — Cover page (full-bleed photo, reversed wordmark, Cropped C)
- `OMSectionDivider.jsx` — Tab-divider page between sections (green bar + big lime numeral)
- `OMFactsPage.jsx` — Property facts + financial summary spread
- `OMFinancialPage.jsx` — Five-year net operating income pro forma
- `OMRentRollPage.jsx` — Tenant rent roll with totals row
- `OMMarketPage.jsx` — Submarket stats + asking-rent bar chart
- `OMTeamPage.jsx` — Transaction team headshots + contacts

## Vibe
Print-first; landscape 11×8.5 page format simulated. The cover dominates with a photo, the reversed wordmark lower-right, and the Cropped C; interior pages are heavily white-space with single-color (green) section headers, hairline-ruled tabular data, and tabular figures. Green is the only surface color; the chart-accent palette stays out of body design. Every page foot carries the reliability disclaimer.
