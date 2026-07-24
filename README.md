# claude-auto

Workspace for the brochure composition pipeline: a file-based section library, mock property
records, design-system packages, and the LangGraph agent that composes print-ready brochures
from them.

```
library/                        section library — sections/<type>/{section.json, styles.css, variants/*}
                                plus the compiled catalog.json + contract.css (build_catalog.mjs)
mock-data/<property>/           raw property.json + images/ (Salesforce-shaped records)
design-systems/<Brand>/         _ds_manifest.json, colors_and_type.css, assets/, ui_kits/
apps/agents/generator-sections/ the agent: smart TS planner (src/) + vendored v4 compose
                                and quality scripts (scripts/), spawned in place
artifacts/                      compose output (gitignored) — brochure.html, plan.json,
                                quality.json, check-p*.png
tools/chrome                    headless-Chrome shim for the measurement stages
```

The package resolves everything relative to this directory: `src/config.ts` derives the repo
root three levels up from `apps/agents/generator-sections`, and the `.mjs` scripts anchor
`library/`, `mock-data/`, `design-systems/` and jsdom off that same root. Moving the package
breaks those anchors.

## Setup

```bash
pnpm install                                  # Node >= 22, pnpm 10
export CHROME="$PWD/tools/chrome"             # or put CHROME= in the package's .env
```

`CHROME` is required: the quality gate, render check, measure and calibrate stages spawn
headless Chrome with a fixed argv, so `tools/chrome` injects `--no-sandbox`
(Chrome will not start as root) and `--disable-dev-shm-usage`. It auto-detects a Chromium —
override with `CHROME_BIN=/path/to/chrome`.

An API key is needed only for the LLM paths (`agent`, `facets --llm`, the candidates judge);
copy `apps/agents/generator-sections/.env.example` to `.env` there and fill it in.

## Running

```bash
pnpm smoke "dallas parkway" cbre    # LLM-free full pipeline, no API key
pnpm agent "smart CBRE brochure for the Colonnade"
pnpm typecheck
pnpm test
pnpm catalog                        # rebuild library/catalog.json after editing library/
```

`pnpm smoke <data hint> <ds hint>` takes fuzzy hints — matched against `mock-data/**` folder
names and record fields, and against `design-systems/**` folder names. Both must resolve to
exactly one directory.

## Regenerating measurement data

`data/calibration.json` (per-variant height models) and `data/facets.json` (style tags) are
checked in and record the catalog's sha256. When that hash stops matching `library/catalog.json`,
planning degrades to heuristic weights with a report warning instead of failing — regenerate with:

```bash
pnpm --filter @composer/generator-sections calibrate   # needs Chrome
pnpm --filter @composer/generator-sections facets      # add --llm for the vision pass
```

After any edit under `library/`, run `pnpm catalog` first, then recalibrate.
