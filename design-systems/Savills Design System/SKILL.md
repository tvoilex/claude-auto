---
name: savills-design
description: Use this skill to generate well-branded interfaces and assets for Savills (Savills plc / Savills North America), either for production or throwaway prototypes/mocks. Specialised for property brochures, investment/offering documents, property microsites, pitch decks, signage and deal tombstones. Contains essential design guidelines, colors, type, fonts, assets, and UI kit components.
user-invocable: true
---

Read the `README.md` file within this skill, and explore the other available files
(`colors_and_type.css`, `assets/`, `preview/`, `ui_kits/`).

If creating visual artifacts (brochures, microsites, investment documents, pitch decks, signage,
tombstones, mocks), copy assets out and create static HTML files for the user to view. The Savills
brand is rectilinear, restrained and confident; default to generous white space, square corners,
navy ink (`#25273A`) with Gotham/Montserrat type, a serif (FreightText Pro / Domine) for editorial
copy, and Savills Yellow (`#FFDF00`) used only as a pointing accent — never as body text.

If working on production code, copy assets and read the rules in `README.md` to become an expert in
designing with this brand. Pay particular attention to:
- The iconic **yellow square + red lowercase "savills"** logo — always square, never recoloured or restretched, never bottom-left, min 40×40 px digital
- Full-bleed **yellow section covers** with a white Gotham Bold headline
- Wide-tracked all-caps eyebrows (`letter-spacing: 0.18em`), usually steel-blue
- The short yellow rule beneath headlines and the yellow highlight marker
- The yellow site-outline device over aerial imagery ("a 2pt line in Savills yellow")
- Voice: **Savills** is singular, always an uppercase S, never all-caps in body, no possessive apostrophe; figures as `$87,500,000` / `64,200 SF`; taglines like *"We speak your language"* and *"Real estate decisions depend on accurate insights"*

If the user invokes this skill without other guidance, ask them what they want to build (property
brochure, investment/offering document, microsite, pitch deck, signage, deal tombstone), the
property details, and the target audience (institutional investor, occupier, tenant, vendor). Then
act as an expert designer who outputs HTML artifacts or production code, depending on the need.
