# Savills Design System

A design system for producing property brochures, investment/offering documents, microsites, pitch decks, signage and deal tombstones in Savills' brand voice.

> **Source of truth:** `uploads/Savills-NA-Brand-Guidelines-2022.pdf` — *Savills North America Brand Guidelines, April 2022 (32 pp, A4 landscape).*
> This is the North America edition of the Savills brand. The identity is anchored by the iconic **yellow square with the lowercase red "savills" wordmark**, a deep **navy** (PMS 289C) used as the primary ink and dark surface, **Gotham** as the primary typeface and **FreightText Pro** (Domine on digital) as the editorial serif. Savills Yellow is a pointing accent, never body text. The palette and typography below are taken from the guide's printed Pantone / CMYK / RGB / HEX values, so the color facts are exact; the fonts are licensed and substituted (see Caveats).

---

## Index

| Path | What it is |
|---|---|
| `colors_and_type.css` | All design tokens (color, type, spacing, shadows) + semantic type classes |
| `assets/` | Logo variants, the yellow site-outline device, and the deck engine |
| `preview/` | ~20 card-sized swatches and specimens that populate the Design System tab |
| `ui_kits/brochure/` | Two-page property flyer spread (JSX) |
| `ui_kits/om/` | Multi-page investment / offering document (JSX) |
| `ui_kits/microsite/` | Single-page interactive listing site (JSX) |
| `ui_kits/deck/` | Eight-slide 1920×1080 pitch deck (deck-stage engine) |
| `ui_kits/signage/` | For-lease / for-sale B2B signboards (self-contained HTML) |
| `ui_kits/tombstone/` | Deal announcement, light + dark (self-contained HTML) |
| `SKILL.md` | Manifest so this folder works as an Agent Skill |

---

## Company / Product Context

Savills is a global real estate advisor listed on the London Stock Exchange, advising on commercial, residential and rural property across investment, leasing, valuation, research and management. This package targets the North America business and the deliverables it produces day to day:

- **Property brochure** — the photo-led leave-behind for a specific instruction (sale or letting).
- **Investment / offering document** — the long-form, confidential memorandum that underwrites an asset for institutional investors.
- **Microsite** — a single-page interactive site for a marquee listing.
- **Pitch deck** — the boardroom presentation used to win and present mandates.
- **Signage** — B2B for-lease / for-sale signboards on and around a building.
- **Deal tombstone** — the "Savills is pleased to announce…" transaction announcement.

Shared brand vocabulary: **the yellow square**, **the wordmark**, **the eyebrow** (wide-tracked all-caps label), **the yellow marker / rule**, **the site outline**, and the running signature **"Savills · Capital Markets / Research"**.

## CONTENT FUNDAMENTALS

**Voice & tone.** Professional, precise, quietly confident. Savills sells expertise and accuracy, not hype. Signature phrases from the guide and campaigns: *"We speak your language."*, *"Real estate decisions depend on accurate insights."*, *"Global knowledge, local expertise, world class advice."*

**The name — non-negotiable rules (guide p10):**
- **Savills is singular** — "Savills is a company", never "Savills are".
- Always written **Savills** with an uppercase S; **never in block capitals** within running text.
- **No possessive apostrophe** — write "Savills properties are", never "Savills's".
- Refer to the firm as **Savills**, not "Savills Ltd" or a trading name.

**Casing & punctuation.**
- Body copy is **left-aligned, ragged right — never justified**. Headlines and short pull-out text may be centred.
- **No full stops** in headlines or strap-lines. No hyphenation splitting words at line ends.
- Bullet points use **small circular bullets**, an initial capital, and a full stop **only after the final bullet**.
- Exclamation marks only for genuine exclaiming. Ampersands avoided in copy but fine in company names, property descriptions and charts.
- Divisions, disciplines and job titles are **lower case** in body copy; only names and places are capitalised ("John works in the Manchester rural team as a surveyor").

**Numbers, dates & money.**
- **10 and over** in numerals; **nine and under** in words.
- **%** in headlines, bullets and advertising; write **"percent"** in body copy.
- Currency: residential/rural in full — **"$10 million"**; editorial and B2B — **"$10m"** (no space when abbreviated, applied consistently).
- Dates as **"Tuesday, March 19, 2019"** — no *th / st / nd*.
- Telephone numbers include the country code: **"US +1 212 326 1000"**.
- Websites in lower case with **no "www"** — **savills.us**, and the discipline extension where relevant, **savills.us/research**.

**Standard disclaimer** (foot of property material): *"Savills is a company. Particulars are produced in good faith and set out as a general guide only; they do not constitute any part of a contract."*

## VISUAL FOUNDATIONS

### Colors
The palette is **primary → secondary → accent**, and per the guide these are the only colors used in Savills communications. Values are the guide's printed figures.

**Primary**
| Role | Token | Hex | Reference |
|---|---|---|---|
| Yellow (signature) | `--savills-yellow` | `#FFDF00` | PMS 108C · C2 M8 Y100 K0 · R255 G223 B0 |
| Red | `--savills-red` | `#CE181E` | PMS 7626C · C10 M100 Y100 K18 · R206 G24 B30 |
| Navy (ink / dark) | `--savills-navy` | `#25273A` | PMS 289C · digital-optimized · R37 G39 B58 |

**Logo colors — distinct values, artwork only.** The guide is explicit (p4/p9): *the logo uses different yellow and red values to the brand palette.* Use these **only** inside the logo:
| Token | Hex | Reference |
|---|---|---|
| `--savills-logo-yellow` | `#FFE843` | PMS 113C · C0 M5 Y80 K0 |
| `--savills-logo-red` | `#C90C0F` | PMS 1797C · C0 M100 Y100 K15 |

**Secondary** — support and extend the primary palette.
| Role | Token | Hex |
|---|---|---|
| Steel Blue | `--savills-steel-blue` | `#6A769F` (digital-optimized) |
| Cream | `--savills-cream` | `#EEE8E3` — neutral background tone, **never used for text** |
| Steel Grey | `--savills-steel-grey` | `#79828C` (digital-optimized) |

**Accent** — charts, tables, graphs, infographics and maps **only**, used **one at a time**, tints allowed: Green `#6C9173`, Teal `#6499A2`, Purple `#6B2E50`, Orange `#DD5713`, Pink `#B55896`. Accent colors are interchangeable and never assigned to a division or service.

**Roles.** Navy is the ink and the dark surface; white and cream carry the page; steel grey/blue handle secondary text and labels. Yellow is the *pointing* accent — a marker behind a word, a rule under a headline, a full-bleed section cover, a chart highlight, a status tag — but never text on white. Red carries links and small rules where yellow lacks contrast.

### Typography
Two families, per the guide (p7): **a sans and a serif**, with Gotham the primary in almost all cases and the serif the accent.

- **Gotham** (primary) → substituted with **Montserrat** on the web. Weights used: Thin, Light, Book, Medium, Bold, Black, Ultra → mapped to `--w-thin/light/book/medium/bold/black/ultra`. Gotham Black is signage/large-format only; Bold for headlines and signage; Medium is the preferred weight for URLs/labels; Book for body; Light for print collateral and B2B body.
- **FreightText Pro** (accent serif, print) → the guide names **Domine** as its own digital serif, and Domine is free on Google Fonts, so it ships outright. Used for introductory statements, call-outs, pull-quotes and long-form body (research, residential). **Never set the serif in all caps.**
- **Substitute faces** the guide mandates for email / MS Office: **Arial** (sans) and **Palatino Linotype** (serif). Exposed as `--font-arial` / `--font-palatino`.
- **Minimums:** 8 pt Gotham / 9 pt serif for body; never below 5 pt, even for disclaimers.

The signature typographic gesture is the **wide-tracked all-caps eyebrow** (`--tracking-wide: 0.18em`), usually in steel-blue, sitting above a Gotham Bold title with a short yellow rule beneath it.

### Spacing & layout
Geometric 4→128 px scale (`--sp-1`…`--sp-10`). Generous white space; content sits on a left-aligned grid. Logo clear space is ¼× the logo width (exclusion zone) with a ½× margin where space allows.

### Backgrounds
White is default. **Cream** (`#EEE8E3`) is the brand's neutral panel tone for side columns, pull-out boxes and infographic grounds. **Navy** is the full dark surface (covers, footers, closing slides). The **full-bleed yellow section cover** (white Gotham Bold headline, navy kicker) is a signature layout — see the deck section slides and `OMSectionDivider`.

### Borders, rules & dividers
- `.rule-yellow` — 4 px Savills-yellow, the primary divider / headline underline.
- `.rule-red` — 2 px red; `.rule-navy` — 1 px navy; `.rule-hair` — subtle hairline.
- `.title-underline` — a headline with a short (64 px) yellow bar beneath it.
- `.note-box` — cream panel with a thick colored left rule (yellow default; `--red` / `--navy` variants) and an uppercase `.note-label` — the guide's "PLEASE NOTE:" pattern.

### Shadows & corner radii
Print-influenced and restrained (`--shadow-1..3`, `--shadow-print`), tinted with the navy rather than pure black. The brand is **rectilinear** — the logo is a hard square, keylines are sharp — so **radius is 0 by default** (`--radius-1/2` exist for incidental UI only).

### Cards, transparency & blur
Cards are flat white or cream with a hairline or a light print shadow and a small yellow accent bar. No glassmorphism, no heavy blur. On photographs, use a navy gradient scrim for legibility rather than a blur.

### Imagery (guide p11)
Curated photography of *"Savills at work"* and *"space as the subject"* — professional, active, human, authentic. **Select frames that carry a splash of yellow.** On aerials, mark the site with the **yellow site-outline** (`assets/savills-site-outline.svg`) — a 2 pt line in print, 8 px on digital.

### Layout rules
Logo placement is **bottom-right, upper-right or upper-left — never bottom-left**; minimum 0.5 in in print smaller than Letter, 40 × 40 px digital. Always keep the logo in its **square** form; on busy/similar-toned backgrounds add a thin white keyline.

## ICONOGRAPHY

The guide defines no proprietary icon set (icons live in the Savills Digital Assets folder and are used "consistent and part of a set"). For new work, **adopt Lucide thin-stroke line icons**, drawn in navy with at most a single yellow accent, matching the brand's clean line style. **Never use emoji as icons.** The Unicode glyphs that *are* part of the vocabulary: the small circular bullet (`•`), the middot separator (`·`), and the yellow highlight marker. Prefer photography and big-number infographics over decorative icons.

## Caveats & Open Questions

1. **Edition.** This is the **April 2022 North America** guide. The global Savills brand is consistent with it (yellow square + navy + Gotham), but regional teams and later refreshes may vary; verify against current Savills brand assets before production.
2. **Fonts are substituted.** **Gotham** is licensed and only subset-embedded in the PDF, so it is **not** shipped — the stack leads with `'Gotham'` then falls back to **Montserrat** (Google). The serif leads with `'FreightText Pro'` then **Domine** — Domine is the guide's *own* named digital serif and is bundled via `@import`, so on screen the serif is authentic to the brand's digital spec even though FreightText Pro itself is licensed. To restore the exact print faces, install licensed Gotham and FreightText Pro; the stacks will pick them up automatically.
3. **Logo is a typographic recreation.** `assets/savills-logo.svg` is a stand-in built from a rounded font stack, **not** the trademarked Savills artwork. Colors and proportions are correct; the wordmark letterforms are approximate (the real mark is a proprietary VAG-Rounded-style face). Replace with the official logo files from the Savills CMS for anything client-facing.
4. **Icon set is a placeholder.** Lucide stands in for the internal Savills icon library.
5. **Derived greys & tints.** The cool-grey ramp (`--savills-grey-*`) and the 50% tints are derived toward the brand navy/steel for UI use; only the primary/secondary/accent hexes are printed in the guide.
6. **Placeholder photography.** All imagery is from Unsplash for demonstration; swap in real, rights-cleared Savills photography (with a splash of yellow) for production.

## Preview Manifest

| Card | Path | Shows |
|---|---|---|
| Color · Primary Brand | `preview/color-primary.html` | Yellow / Red / Navy with PMS refs |
| Color · Neutrals | `preview/color-neutrals.html` | Navy · steel grey · steel blue · cream · white |
| Color · Chart Accents | `preview/color-accents.html` | The five chart-only accents + tints |
| Color · In Use | `preview/color-in-use.html` | Navy surface, cream page, yellow marker |
| Logo | `preview/logo.html` | Yellow square on light / navy / imagery (+keyline) |
| Site Outline Device | `preview/site-outline.html` | The yellow site boundary, light + reverse |
| Iconography | `preview/iconography.html` | Navy Lucide line icons with a yellow accent |
| Photography | `preview/photography.html` | Direction: Savills at work, a splash of yellow |
| Type · Display Scale | `preview/type-display.html` | Display / H1 / H2 / H3 in Gotham Bold |
| Type · Body & Caption | `preview/type-body.html` | Serif lead · body · small · micro |
| Type · Families | `preview/type-families.html` | Gotham (Montserrat) · FreightText Pro (Domine) · subs |
| Type · Eyebrow, Marker & Note | `preview/type-labels.html` | Wide-tracked caps · yellow highlight · note box |
| Buttons | `preview/buttons.html` | Navy primary · yellow · ghost · link |
| Form Inputs | `preview/form-inputs.html` | Text · select · checkbox, navy focus |
| Adviser Card | `preview/broker-card.html` | Headshot + contact for a Savills adviser |
| Property Card | `preview/property-card.html` | Listing tile with photo, yellow tag, facts |
| Property Facts Table | `preview/facts-table.html` | Two-column specification table |
| Spacing Scale | `preview/spacing-scale.html` | 4 → 128 px geometric rhythm |
| Radii & Borders | `preview/radii-borders.html` | 0 default · yellow / red / hairline rules |
| Elevation | `preview/elevation.html` | Restrained navy-tinted print shadows |
