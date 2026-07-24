# CBRE — Property / Listing Microsite

A single-page website for one active listing — the web counterpart of the brochure and OM. Full-viewport hero, an at-a-glance facts band, an editorial gallery mosaic, a dark location band, and a contact/CTA close. This is the one kit that adopts (restrained) motion: a scroll-reactive nav with the brand's only sanctioned `backdrop-filter: blur`.

## Files
- `index.html` — Composes the full scrolling microsite
- `MicroNav.jsx` — Fixed nav, transparent-over-hero → blurred white on scroll
- `MicroHero.jsx` — Full-bleed photo hero with :: kicker + oversized name
- `MicroFacts.jsx` — Four-cell at-a-glance facts band
- `MicroGallery.jsx` — Borderless photo mosaic (lead image + strip)
- `MicroLocation.jsx` — Rich-black location band with schematic map + Cropped C
- `MicroContact.jsx` — Broker grid, CTA, and the reliability disclaimer foot

## Vibe
White-dominant with one rich-black "flip" section for drama. Green is the only accent surface; lime appears only in `::` markers and thin rules. Photography carries the page. Motion is fade/opacity only, 150–200ms, `cubic-bezier(.2,.7,.2,1)` — no bounce. Corners stay square except 2–4px on interactive controls.
