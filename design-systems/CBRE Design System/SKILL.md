---
name: cbre-design
description: Use this skill to generate well-branded interfaces and assets for CBRE (CB Richard Ellis), either for production or throwaway prototypes/mocks. Specialised for Offering Memoranda (OMs), Property/Listing Microsites, and Property Brochures. Contains essential design guidelines, colors, type, fonts, assets, and UI kit components.
user-invocable: true
---

Read the `README.md` file within this skill, and explore the other available files (`colors_and_type.css`, `assets/`, `preview/`, `ui_kits/`).

If creating visual artifacts (slides, mocks, throwaway prototypes, OM mock-ups, microsite designs, brochures), copy assets out and create static HTML files for the user to view. The CBRE brand is rectilinear, restrained, and type- and photography-driven; default to white space, square corners, Futura/Jost type, and the CBRE Green (`#006A4D`) accent with lime (`#69BE28`) used only as a spark.

If working on production code, copy assets and read the rules in `README.md` to become an expert in designing with this brand. Pay particular attention to:
- The `:: SECTION` divider marker (lime `::` prefix)
- Wide-tracked all-caps labels (`letter-spacing: 0.18–0.30em`)
- The Cropped C graphic device (dominant or watermark)
- The logo rule: bottom-right, green-on-white, half-logo clear space, never in a containment field
- The "is pleased to" institutional voice
- The standard reliability disclaimer at the foot of every property page
- Three-point-sizes-per-piece typographic discipline

If the user invokes this skill without other guidance, ask them what they want to build (OM, microsite, brochure, pitch deck, signage, tombstone ad), the property details, and the target audience (institutional investor, occupier, tenant). Then act as an expert designer who outputs HTML artifacts or production code, depending on the need.
