# @composer/generator-sections

A LangGraph JS agent that composes editor-ready, brand-true HTML brochures from property data +
a design system, with a smart planning brain:

| Goal | Mechanism |
| --- | --- |
| Fit all the data | Variants scored by real capacity vs content cardinality; availability/tenants rows split into "(continued)" sections instead of silent trims |
| No empty page space | Measured per-variant height models (`data/calibration.json`) + exact DP page-breaking + a post-render reflow round on real measured heights |
| Cohesive look | Per-variant style facets (`data/facets.json`) + a document theme + adjacency penalties; seeded jitter keeps runs deterministic |

The v4 skill's compose/quality scripts do the rendering and gating, spawned in place; this
package owns planning, packing, and the reflow loop. An optional candidates judge
(`candidates: 2-4` tool arg or `CANDIDATES=` env, default off) composes several seeds and has
the LLM pick the most cohesive from rendered pages.

## Quick start

```bash
pnpm install                                               # repo root
cp apps/api/agents/from-section/.env.example apps/api/agents/from-section/.env  # add a key

pnpm --filter @composer/generator-sections smoke         # LLM-free full pipeline
pnpm --filter @composer/generator-sections agent "smart CBRE brochure for rock creek village"
```

Exit codes: 0 pass · 1 fail · 2 error · 3 needs_input. Stdout carries exactly one JSON
`ComposeReport`; progress streams on stderr.

## ComposeReport

The sibling agent's report shape plus:

```jsonc
{
  // … status / summary / sections / cover / dataNotes / repairs / warnings / timing / artifact …
  "dataCoverage": {
    "fullyPlaced": ["availability", "facts"],
    "split": [{ "section": "availability", "into": 2, "rows": 15 }],
    "trimmed": [{ "section": "amenities", "shown": 8, "of": 11, "reason": "chip layout capacity" }]
  },
  "theme": { "tone": "light", "structure": "rule-led", "note": "dark accents budgeted to 1 section" },
  "candidates": { "count": 3, "winnerSeed": 12007, "rationale": "…" }  // null when the judge is off
}
```

## Regenerating measurement data

```bash
pnpm --filter @composer/generator-sections calibrate   # renders every variant at several
                                                         # content volumes, fits height models
pnpm --filter @composer/generator-sections facets      # heuristic tags; --llm refines
                                                         # density/structure from rendered sheets
```

Both files record the library catalog's sha256; a mismatch (library changed since generation)
degrades planning gracefully and surfaces a warning in the report.

## TODO / Roadmap

- [ ] **The agent should decide which data to include in the pipeline.** Today the LLM agent
      (`runAgent`) only *orchestrates*: it calls `compose_smart` with the given paths and narrates
      the result — the deterministic planner (`planSmart`) is what actually selects sections/content
      from the record via capacity heuristics. In the future the agent should own that content
      decision: read the raw data record and choose what to feed the pipeline (which sections/fields
      matter, what to emphasize or drop for this property), then hand that selection to the planner.
      This is the missing "LLM data-selection step" — an analysis pass in front of `planSmart`, with
      a graceful fallback to the current heuristic selection when no model/key is available.
