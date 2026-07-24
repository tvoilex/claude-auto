# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## What this package is

`@composer/generator-sections` — a LangGraph JS agent with one tool (`compose_smart`) that
composes print brochures with the v4 skill's seeded-random planner (`plan_auto.mjs`) replaced
by a **smart TypeScript planner** living in this package:

1. **Fit all the data** — variants are scored by capacity vs the actual content cardinality;
   hard data rows (availability, tenants) split into "(continued)" sections instead of trimming.
2. **No empty page space** — per-variant height models measured offline (`pnpm calibrate` →
   `data/calibration.json`), an exact DP page-breaker over those heights, and a bounded
   post-render reflow round against `measure_sections.mjs` numbers.
3. **Cohesive look** — style facets per variant (`pnpm facets` → `data/facets.json`), a
   document theme, and adjacency penalties; a seeded jitter breaks ties so the same inputs
   always produce the same plan.

The v4 compose/quality machinery is REUSED by spawning its scripts in place:
`normalize.mjs`, `emit_plan_context.mjs` (JSON seam added for this package), `compose.mjs`,
`verify_artifact.mjs`, `quality_check.mjs`, `plan_repair.mjs`, `render_check.mjs`,
`measure_sections.mjs` (added for this package).

## Commands

```bash
pnpm install    # at the REPO ROOT (workspace member via apps/api/agents/*)

# Run the agent (needs .env with an API key — see .env.example)
pnpm --filter @composer/generator-sections agent "smart CBRE brochure for rock creek village"

# LLM-free smoke test — full pipeline without an API key
pnpm --filter @composer/generator-sections smoke

# Regenerate the checked-in data files (after library changes — see staleness below)
pnpm --filter @composer/generator-sections calibrate   # → data/calibration.json (needs Chrome)
pnpm --filter @composer/generator-sections facets      # → data/facets.json (add --llm for the vision pass)

pnpm --filter @composer/generator-sections typecheck
pnpm --filter @composer/generator-sections test        # vitest — planner unit tests
```

## Key invariants and gotchas

- **v4 scripts are spawned IN PLACE, never imported or copied** — they resolve jsdom relative
  to their own location (apps/web/node_modules). The TS planner reads only the BUILT catalog
  (`<repo root>/library/catalog.json`); after any library edit run `build_catalog.mjs` then `pnpm calibrate`.
- **`data/calibration.json` and `data/facets.json` are checked in** and carry the catalog's
  sha256. A hash mismatch degrades the planner (plan_auto-style weight guesses, no cohesion
  scoring) with a report warning — it never hard-fails. Facet entries with `"source":"hand"`
  survive regeneration.
- **plan.json contract**: content pre-trimmed to the chosen variant's real capacity (counted
  from `data-slot-role` markers); `many` roles are arrays, `one` roles scalars; bleed only on
  BLEED_CAPABLE variants and alone on its page; kit-front hero only from
  hero-stat/hero-spotlight/hero-band (compose.mjs kit-cover CSS couples to that list);
  `grow: true` is this package's one plan extension (compose.mjs stamps `size-generous`).
- **ok-vs-pass split** (same as the sibling agent): `ok:false` ONLY for env/usage/spawn/timeout;
  a quality-gate FAIL is `ok:true, pass:false` and still ships the artifact. compose.mjs
  exit 4 (unresolvable media) is a stage failure, not a gate verdict.
- **Determinism**: same data + ds + kind + seed → byte-identical plan.json. No Date/random in
  the planner; the seeded jitter is fnv1a-derived. The candidates judge (default OFF) is the
  only LLM inside the pipeline and is injectable so smoke stays keyless.
- **Reflow never fights repair**: plan_repair clip rounds finish first; reflow runs only on a
  passing gate and reverts plan+html when its re-measure regresses.
- Keep stdout pure: the CLI prints ONE ComposeReport JSON; everything else goes to stderr.
