# claude-auto

Workspace for the brochure composition pipeline: drop a pile of files, get a print-ready,
brand-true HTML brochure — plus a report of what landed, what did not, and what the agent guessed.

```
apps/ui/                        the front door: drop zone, design-system picker, live log,
                                artifact preview. node:http, no dependencies
apps/agents/generator-sections/ the agent: a LangGraph backbone (src/) over the vendored v4
                                compose and quality scripts (scripts/), spawned in place
library/                        section library — sections/<type>/{section.json, styles.css, variants/*}
                                plus the compiled catalog.json + contract.css (build_catalog.mjs)
mock-data/<property>/           raw property.json + images/ (Salesforce-shaped records)
design-systems/<Brand>/         _ds_manifest.json, colors_and_type.css, assets/, ui_kits/
uploads/<runId>/                what you dropped (gitignored) — and what intake scans
artifacts/<runId>/              output (gitignored) — brochure.html, plan.json, data.json,
                                quality.json, check-p*.png, agent.jsonl
tools/chrome                    headless-Chrome shim for the measurement stages
docs/plan-agent-v2.md           the design, its reasoning, and an "As built" section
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

**No API key is required to run anything.** Every LLM decision node has a deterministic fallback,
so a keyless run drives the real graph rather than a shortcut around it — which is what makes the
smoke, golden-record and determinism checks meaningful. A key makes the decisions better; it does
not make them possible. Copy `apps/agents/generator-sections/.env.example` to `.env` there to add
one.

## Running

```bash
pnpm ui                             # → http://localhost:4321 · drop files, pick a brand, press Run
pnpm smoke                          # the deterministic pipeline end to end, keyless
pnpm smoke:graph                    # the whole agent backbone end to end, keyless
pnpm agent "smart CBRE brochure for the Colonnade"
pnpm typecheck
pnpm test
pnpm catalog                        # rebuild library/catalog.json after editing library/
```

`pnpm smoke [data hint] [ds hint]` takes fuzzy hints — matched against `mock-data/**` folder names
and record fields, and against `design-systems/**` folder names — and defaults to the first record
and design system it finds. Both must resolve to exactly one directory.

Deeper checks, in `apps/agents/generator-sections`:

```bash
pnpm --filter @composer/generator-sections determinism      # same pile + seed → identical bytes
pnpm --filter @composer/generator-sections fixture:golden   # the committed pile still reads the same
```

## Regenerating measurement data

`data/calibration.json` (per-variant height models) and `data/facets.json` (style tags) are
checked in and record the catalog's sha256. When that hash stops matching `library/catalog.json`,
planning degrades to heuristic weights with a report warning instead of failing — regenerate with:

```bash
pnpm --filter @composer/generator-sections calibrate   # needs Chrome
pnpm --filter @composer/generator-sections facets      # add --llm for the vision pass
```

After any edit under `library/`, run `pnpm catalog` first, then recalibrate.
