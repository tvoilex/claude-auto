# CBRE Design System

A design system for producing **Offering Memoranda (OMs)**, **Property/Listing Microsites**, and **Property Brochures** — plus decks, signage, and tombstone ads — in CBRE's brand voice.

> **Source of truth:** `uploads/CBRE-Brand-Style-Guide.pdf` — *CB Richard Ellis Brand Style Guide, August 2011* (Adobe InDesign CS5, 29 pp., Letter).
> This is the **CB Richard Ellis era**, before the 2012 corporate rebrand. Every color, font, and device below is transcribed from that guide: **PMS 342** deep green, **PMS 368** lime accent, **Futura BT** typography, the **Cropped C** graphic device, and the wide-tracked all-caps Capital Markets template style. We built the system to that spec. See **Caveats** for how the current CBRE brand differs.

---

## Index

| Path | What it is |
|---|---|
| `colors_and_type.css` | All design tokens (color, type, spacing, shadows) + semantic styles |
| `assets/` | CBRE + CB Richard Ellis wordmarks, the Cropped C device, deck engine |
| `preview/` | ~20 card-sized swatches and specimens that populate the **Design System** tab |
| `ui_kits/om/` | Offering Memorandum — multi-page document recreation |
| `ui_kits/microsite/` | Property/Listing Microsite — interactive single-page web prototype |
| `ui_kits/brochure/` | Property Flyer / Brochure — 8.5×11 print piece |
| `ui_kits/deck/` | Investment-advisory pitch deck (1920×1080) |
| `ui_kits/signage/` | For-lease / for-sale property boards |
| `ui_kits/tombstone/` | Transaction announcement ads |
| `SKILL.md` | Manifest so this folder works as an Agent Skill in Claude Code |
| `_ds_manifest.json` · `_adherence.oxlintrc.json` · `_ds_bundle.js` | **Generated** — do not hand-edit |

---

## Company / Product Context

**CBRE** (formerly *CB Richard Ellis*) is the world's largest commercial real estate services & investment firm, operating in 100+ countries. They sell, lease, value, manage, and finance commercial real estate. The 2011 guide is authored by Corporate Communications & Marketing (contacts: Ron Houghtaling, Sr. Director, Brand Management; Jena Hollensteiner, VP Marketing, Americas).

**The three primary deliverables this system targets:**

1. **Offering Memorandum (OM)** — A formal multi-page sales document used by the **Capital Markets** division to market an investment property to qualified institutional buyers. Cover, executive summary, property facts, financial pro forma, rent roll, market overview, team, disclaimer. Print-first, distributed as PDF, often square or landscape with a tab-divider system.
2. **Property/Listing Microsite** — A single-page website per active listing: hero, key facts, gallery, location, brokers, downloadable OM. The web counterpart of the brochure.
3. **Property Brochure / Flyer** — 8.5×11 single sheet used by the **Brokerage** division for individual listings. Photo, fact block, amenities, broker contacts. Lighter and faster than an OM.

Secondary deliverables covered by the kits: **pitch decks** (the guide's PowerPoint template), **signage**, and **tombstone ads**.

All share the same brand vocabulary: **CBRE Green**, **Futura**, **the Cropped C**, and the **`:: SECTION`** marker.

---

## CONTENT FUNDAMENTALS

CBRE writes in the voice of a **trusted institutional advisor**: precise, restrained, formally polite. Never breezy. The guide's own mantra — *"less is more."*

**Voice & tone**
- **Third-person and corporate-first** — *"CBRE is pleased to present…"*, *"CB Richard Ellis represented the tenant…"*. No "I". In marketing copy use "the investor", "qualified buyers", "prospective tenants" rather than "you".
- **Polite-formal openers** — *"We are pleased to announce…"*, *"For more information, please contact…"*. The phrase *"is pleased to"* recurs in tombstones, announcement cards, and press releases.
- **No exclamation points. No emoji. No contractions in formal/legal copy** ("do not", not "don't", in disclaimers).
- **Hedged, lawyered factuality** — Fact statements carry the standard reliability disclaimer (below). It appears at the foot of every brochure and OM page.

**Casing**
- **Title Case** for property names, headlines, broker titles ("Senior Managing Director", "Capital Markets | Private Client Group").
- **lowercase** for the guide's own quiet navigation labels ("logo placement", "the Cropped C").
- **ALL CAPS, wide-tracked** for the divisional strap (`C O M M E R C I A L   R E A L   E S T A T E   S E R V I C E S`) and OM section dividers (`:: OFFERING MEMORANDUM`). Letter-spacing is the signature gesture. On the templates even property names and addresses are tracked out: `1 2 3   A N Y W H E R E   S T R E E T`, `C I T Y ,   S T A T E`.

**Numbers & facts**
- Square footage written *"62,356 SF"* (space, capital SF), never "sf" or "sq ft".
- Years in full: *"1998"*, *"Year Built 1998"*.
- OM money uses *"$87,500,000"*, *"$467 PSF"* (per square foot), cap rates as *"5.85%"*.
- Dates: *"August 2011"*, *"Month, Day Year"* in template placeholders.

**Sample copy patterns**
- Tombstone: *"CB Richard Ellis is pleased to announce L'Oreal USA has leased 28,106 square feet at 565 Fifth Avenue, New York, NY. William Hedman represented L'Oreal in this transaction."* (verbatim from p.23)
- OM cover: *":: OFFERING MEMORANDUM"* / Property Name / *":: A CLASS A LUXURY MULTI-HOUSING INVESTMENT OPPORTUNITY"* / *"Capital Markets | Institutional Group"*.
- Business-line moniker: *"Retail Services • Urban Retail Group"* (LOB black, SSL 30% grey, Futura Bold; "Group" reserved for Specialty Service Lines).
- Broker signature: *"John Smith / Senior Managing Director / T 212.555.0142 / john.smith@cbre.com / www.cbre.com"*.

**The standard reliability disclaimer** (foot of every property page):
> *"©2011 CB Richard Ellis, Inc. The information above has been obtained from sources believed reliable. While we do not doubt its accuracy, we have not verified it and make no guarantee, warranty or representation about it. It is your responsibility to independently confirm its accuracy and completeness."*

**Vibe**: **understated, premium, institutional**. Says less, in better type, on more white space, than its competitors.

---

## VISUAL FOUNDATIONS

A rectilinear, restrained, print-influenced system. Strength is in the discipline — large quiet white areas, a single deep green, confident wide type.

**Colors** (all transcribed from the guide, p.9 — printed values are exact)
- **Primary:** CBRE Green `#006A4D` (PMS 342 · CMYK 100/0/69/43 · RGB 0/106/77). The corporate color, on most headers, logos, dividers, CTAs. 50% tint `#66A796`.
- **Accent:** CBRE Lime `#69BE28` (PMS 368 · CMYK 65/0/100/0 · RGB 105/190/40). *"Used sparingly with the CB Richard Ellis Green to accentuate style."* Section markers (`::`), thin rules, numerals. Never a flood color. 50% tint `#B2DE94`.
- **Neutrals:** Rich Black `#00011F` (CMYK 100/35/0/100 — deliberately not pure #000), mid grey `#818A8F` (50% black), white. Derived UI greys (`#F5F5F5`→`#2A2A2A`) are ours, not the guide's.
- **Chart accents** (tables & graphs only, four colors): Orange `#DD8E18`, Blue `#005596`, Red `#CE152C`, Purple `#65146F`. **Do not** use as decorative colors — reserved for data visualization.
- **Metallic:** PMS 877 metallic silver is specified for high-end specialty logo treatments (not reproducible on screen).

**Typography**
- **Primary:** Futura BT — Light, Book, Medium, Heavy, Bold, Extra Black + Italics + Condensed cuts (the embedded PDF faces confirm the full family). Geometric, mid-century, slightly aristocratic.
- **Web substitution:** **Jost** (Google Fonts), a Futura-alike. *Flagged for swap when licensed Futura is available.* The stack leads with `'Futura'`/`'Futura BT'` so a machine that has the licensed face uses it.
- **Secondary:** Arial (electronic / PowerPoint when Futura isn't installed), Times New Roman (long-form correspondence only).
- **Discipline rules from the guide (p.10):** *"Limit the size of fonts to only three different point sizes per piece."* Body 8.5–12pt; headers only ~3pt larger than body (or same size, different color/weight); PowerPoint ≥24pt. Never scale to fake a weight — use the real cut, or a condensed/extended face.
- **Letter-spacing is a hero element** — all-caps section labels tracked at 0.18–0.30em.

**Spacing & layout**
- Generous white space on a wide-margin grid.
- **Logo placement (fixed):** bottom-right corner whenever possible, green-on-white whenever possible, with clear space equal to **half the logo's height** on every side. Never in a containment field (arch/oval/box/circle). No tagline.
- OM section labels use the lime `:: ` prefix as a stable visual hook.
- Print formats seen in the guide: 8.5×11 portrait flyers, 11×8.5 landscape executive summaries, 11.5×6 super-jumbo postcards, square + landscape OM covers.

**Backgrounds**
- **White and rich black** are the two primary surfaces. The "Black Dominant" executive-summary template flips to white-on-black for premium drama.
- **Full-bleed photography** — the OM cover is typically a full-bleed architectural exterior with the wordmark reversed lower-right.
- **The Cropped C** — a giant green/black/white "C" cropped tight against a corner, from a dominant graphic to a subtle watermark. The brand's signature non-photo device.
- No gradients, textures, patterns, or hand illustration.

**Animation, hover, press** (print brand has no motion; for web we adopt restraint)
- Hover: 100–150ms color/opacity shift toward lime on links, +5% darken on buttons.
- Press: brief `scale(0.98)`, no bounce/spring. Page transitions: fade only, ~200ms.
- Default easing `cubic-bezier(0.2, 0.7, 0.2, 1)`. Subtle hero parallax acceptable (≤30% speed).

**Borders, rules, dividers**
- Hairline rules at **1px** (`#EAEAEA`) or **2px lime/green** for section breaks. Landscape OMs use a thin green vertical tab bar.
- Tables: minimal — header row in a Futura Medium (Condensed) cut, one 2px rule under the header, no zebra striping, tabular figures.

**Shadows** — print provenance → barely-there: `--shadow-1` for cards, `--shadow-2` for hover, `--shadow-print` (`0 12px 32px rgba(0,0,0,.18)`) for "document on a desk" presentation cards. No inner shadows, no colored glows.

**Corner radii** — **0px default.** Rectilinear brand; squares only. 2–4px permitted on small interactive UI (form fields, buttons) where pure-square reads as broken. Cards, photos, OM containers, signage — square.

**Cards** — square corners, 1px hairline border, white background; photo cards have no border (image is the edge); document cards carry `--shadow-print`. No gradients, tinted backgrounds, or colored left borders.

**Transparency & blur** — only two uses: (1) nav chrome over a hero photo (`backdrop-filter: blur(8px)`, `rgba(255,255,255,.92)`); (2) the protection scrim (black gradient 0→60% behind reversed text on photos). No frosted-glass body cards.

**Imagery** — architectural exteriors, clear-blue-sky or golden-hour daylight, cool tonality, never warm-filtered or grainy. Head-on or three-quarter elevations; no drone top-downs. Headshots in business attire, neutral backdrop, b&w preferred in OMs.

---

## ICONOGRAPHY

The 2011 CBRE brand has **no defined icon system** — it is type- and photo-driven, with no decorative pictograms. The only graphic devices are:

1. **The Cropped C** (`assets/cropped-c.svg`) — the dominant non-photo brand graphic.
2. **Program marks** — the *CBRE Cares* logo and the *Toward A Greener Tomorrow* sustainability icon. Used only on philanthropy/sustainability collateral; not relevant to OMs/brochures.

For modern web/microsite use we adopt **Lucide** (`https://lucide.dev/`) as a stand-in — thin-stroke geometric line icons matching Futura's character. 1.5px stroke, `currentColor`, sized 16/20/24px. Used sparingly.

> **Substitution flag:** Lucide is a placeholder. Swap your internal icon set and re-document if you have one.

**Emoji:** Never, in any context.

**Unicode glyphs as vocabulary:** Yes — the `:: ` section marker, the `|` separator (`Capital Markets | Private Client Group`), and the `•` bullet (`Retail Services • Urban Retail Group`) all come from the guide and are part of the typographic vocabulary.

**Photography over icons:** CBRE prefers a photo over an icon wherever possible. Property type? Show the building. Location? Show the skyline. Icons are filler when no photo is available.

---

## Preview Manifest

| Card | Path | Shows |
|---|---|---|
| Logo | `preview/logo.html` | Wordmark on white / green / black |
| The Cropped C | `preview/cropped-c.html` | Signature device — dominant, watermark, over photo |
| Iconography | `preview/iconography.html` | No brand icon set; Lucide sub; type glyphs |
| Photography | `preview/photography.html` | Architectural, cool daylight direction |
| Color · Primary Brand | `preview/color-primary.html` | Green & Lime — PMS 342 / 368 + tints |
| Color · Neutrals | `preview/color-neutrals.html` | Rich Black, 50% grey, derived greys, white |
| Color · Chart Accents | `preview/color-accents.html` | Orange/Blue/Red/Purple — tables & graphs only |
| Color · In Use | `preview/color-in-use.html` | Dominant white/black, green surface, lime spark |
| Buttons | `preview/buttons.html` | Primary / secondary / ghost / link |
| Form Inputs | `preview/form-inputs.html` | Text / select / checkbox — square, hairline |
| Broker Card | `preview/broker-card.html` | Contact tile — headshot, title, direct line |
| Property Card | `preview/property-card.html` | Listing tile — photo, :: marker, facts |
| Facts Table | `preview/facts-table.html` | Two-column property facts, tabular nums |
| Spacing Scale | `preview/spacing-scale.html` | 4 → 96 px geometric scale |
| Radii & Rules | `preview/radii-borders.html` | Square-default radii + lime/green rules |
| Elevation | `preview/elevation.html` | Print-subtle shadow levels |
| Type · Display | `preview/type-display.html` | Display / H1 / H2 / H3 specimens |
| Type · Body | `preview/type-body.html` | Lead / body / small / micro / fineprint |
| Type · Families | `preview/type-families.html` | Futura(Jost) / Arial / Times |
| Type · Labels | `preview/type-labels.html` | Wide-tracked all-caps + :: marker |
| UI Kit · OM | `ui_kits/om/index.html` | Multi-page Offering Memorandum |
| UI Kit · Microsite | `ui_kits/microsite/index.html` | Single-page listing site |
| UI Kit · Brochure | `ui_kits/brochure/index.html` | 8.5×11 two-up flyer spread |
| UI Kit · Deck | `ui_kits/deck/index.html` | 8-slide 1920×1080 deck |
| UI Kit · Signage | `ui_kits/signage/index.html` | For-lease / for-sale boards |
| UI Kit · Tombstone | `ui_kits/tombstone/index.html` | Transaction announcements |

---

## Caveats & Open Questions

1. **This is the 2011 CB Richard Ellis edition.** The modern CBRE brand (post-2012 rebrand by Siegel+Gale) uses a **darker green** (`#003F2D`) and different typefaces (**Financier Display** for headlines, **Calibre** for text). If your work targets *current* CBRE, share the modern brand book and we will revise the tokens and logo.
2. **Futura BT is a licensed face** and is substituted with **Jost** (Google Fonts) for screen rendering. The stack leads with `'Futura'`/`'Futura BT'`, so a machine with the licensed font uses it; drop licensed Futura `.woff2` files in and the substitution disappears. Recorded because screen type will differ subtly from print.
3. **The wordmark SVGs are typographic recreations**, not the trademarked artwork. `assets/cbre-logo.svg` and `assets/cb-richard-ellis-logo.svg` are set in the substituted webfont; the **Cropped C** is a hand-built geometric ring (not the exact licensed artwork). Replace all three with licensed CBRE artwork before any production use.
4. **The chart-accent hexes are exact** (printed in the guide), but their *rendered* appearance on screen is sRGB, while the guide specifies spot/CMYK — expect a slight hue shift versus a printed piece. PMS 877 metallic silver has no screen equivalent and is omitted from the palette.
5. **Derived UI greys and the dark-mode surfaces are ours**, inferred to make a usable web system; only Rich Black, its 50% (`#818A8F`), and white are printed neutrals.
6. **Icon set is a placeholder** (Lucide) — the source guide defines none.
7. **No real property photography** ships here. Kits use Unsplash placeholders and `i.pravatar.cc` headshots; swap real, rights-cleared imagery for production.
