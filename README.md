# claude-auto

Drop a pile of files — documents, spreadsheets, photographs. Get a print-ready, brand-true HTML
brochure, plus a report of what landed, what did not, and what the agent guessed.

One LangGraph agent: a **deterministic backbone with LLM nodes at the decision points**. The model
decides what to compose *from*, what the piece is *about*, how to repair it and how to describe it.
It never decides layout — capacity scoring, page packing and variant choice stay in code, where they
are testable and byte-identical across runs.

## The flow

```mermaid
flowchart TD
  drop(["a pile of files"]) --> I["interpret<br/><i>brand · kind · what to read</i>"]
  I --> S["scan<br/><i>names · sizes · hashes</i>"] --> T["triage<br/><i>the manifest only, never content</i>"]

  subgraph LANES["intake · one worker per file, fanned out with Send, 6 at a time"]
    direction LR
    TW["text-worker ×N<br/><i>pdf docx xlsx csv txt md json</i>"] --> TF["text-fold<br/><i>dedupe · cross-file conflicts</i>"]
    IW["image-worker ×N<br/><i>one vision call each</i>"] --> IF["image-fold<br/><i>near-duplicates · rank per role</i>"]
  end

  T -->|"documents"| TW
  T -->|"photographs"| IW
  TF --> R["reconcile<br/><i>identity · merge · assumptions</i>"]
  IF --> R
  R --> P["persist_dossier<br/><b>hard gate</b> → data.json"]
  P --> SC["select_content<br/><i>emphasis + commitments</i>"]
  SC -->|"ContentBrief"| N

  subgraph SCRIPTS["run_sections_pipeline · deterministic scripts, spawned in place"]
    direction LR
    N["normalize<br/><i>spec</i>"] --> X["context<br/><i>design system</i>"] --> PL["planSmart<br/><i>capacity · packing</i>"] --> CM["compose<br/><i>the HTML</i>"] --> V[verify] --> Q["quality<br/><i>fill · clipping</i>"] --> RF["reflow<br/><i>keep-better</i>"] --> PN["PNGs"]
  end

  PN --> VA["validate_artifact<br/><b>vision-free audit</b> of the finished HTML"]
  VA -->|"a hard finding"| RP["repair<br/><i>model proposes a diff, code applies it</i>"]
  RP -->|"max 2 rounds, keep the better run"| N
  VA -->|"clean"| F["finalize<br/><i>restore the better plan if a round regressed</i>"]
  F --> RY["report<br/><i>model writes prose only; code fills every number</i>"]
  RY --> out(["brochure.html · plan.json · data.json · agent.jsonl · the report"])

  classDef llm fill:#0a6b4d,stroke:#064a35,color:#ffffff
  classDef code fill:#eef1f4,stroke:#9aa4b2,color:#15171c
  classDef script fill:#ffffff,stroke:#9aa4b2,color:#15171c,stroke-dasharray:4 3
  class I,T,TW,IW,R,SC,RP,RY llm
  class S,TF,IF,P,VA,F code
  class N,X,PL,CM,V,Q,RF,PN script
  style LANES fill:#f7f8fa,stroke:#c9ced6
  style SCRIPTS fill:#f7f8fa,stroke:#c9ced6
```

Green = a model is in the loop. **Every one of those has a deterministic fallback, so the whole graph
runs with no API key** — which is what makes the smoke, golden-record and determinism checks real
tests rather than integration theatre. A key makes the decisions better; it does not make them
possible.

## Tools

| | |
| --- | --- |
| `inspect_content` | read ONE source — `text` or `image` mode |
| `run_sections_pipeline` | the scripted compose pipeline above, unchanged |
| `validate_artifact` | the vision-free audit: every committed field present, in a type-appropriate section, no clipping, no blank bands, nothing invented |
| `submit_lane_result` | **a schema, not an action** — a worker's only way to finish (forced `tool_choice`, zod at the boundary). Prose from a worker is never read; that is what makes the context split real |

## Watching it run

`pnpm ui` → drop files → pick a brand → **Run**. Two views of one event stream:

- **the progress story** — five stages in plain words (looking at your files → reading every one →
  building one record → composing the pages → checking every fact), each settling into a real number.
  Nothing is on a timer: a stage advances because a worker closed or the record was written.
- **the Agents tab** — one bar per node and per per-file worker on a shared axis, with the
  concurrency ribbon and click-a-phase zoom. Every length on screen is a measured duration.

## Layout

```
apps/ui/                        the front door — node:http, one page, no dependencies
apps/agents/generator-sections/ the agent: LangGraph backbone (src/) over the v4 scripts (scripts/)
library/                        section library + compiled catalog.json (build_catalog.mjs)
mock-data/<property>/           raw property.json + images/ (Salesforce-shaped)
design-systems/<Brand>/         _ds_manifest.json, colors_and_type.css, assets/, ui_kits/
uploads/<runId>/                what you dropped (gitignored) — and what intake scans
artifacts/<runId>/              brochure.html, plan.json, data.json, quality.json, check-p*.png, agent.jsonl
tools/chrome                    headless-Chrome shim for every measurement stage
docs/plan-agent-v2.md           the design, its reasoning, and an "As built" section
```

Paths are anchored to this directory: `src/config.ts` derives the repo root three levels up, and the
`.mjs` scripts anchor `library/`, `mock-data/`, `design-systems/` and jsdom off the same root. Moving
the package breaks those anchors.

## Setup and running

```bash
pnpm install                        # Node >= 22, pnpm 10
export CHROME="$PWD/tools/chrome"   # required: every measurement stage spawns headless Chrome

pnpm ui                             # → http://localhost:4321
pnpm smoke                          # the scripted pipeline, keyless
pnpm smoke:graph                    # the whole backbone, keyless, with assertions
pnpm agent "smart CBRE brochure for the Colonnade"
```

`tools/chrome` finds a Chromium and injects `--no-sandbox` (Chrome will not start as root) and
`--disable-dev-shm-usage`; override with `CHROME_BIN=/path/to/chrome`. Add a key by copying
`apps/agents/generator-sections/.env.example` to `.env` there.

Exit codes: `0` pass · `1` fail · `2` error · `3` needs input. Stdout is exactly one JSON report;
progress goes to stderr; the durable record is `artifacts/<run>/agent.jsonl`.

## Checking it works

```bash
pnpm typecheck
pnpm test                                                   # 298 tests, keyless
pnpm determinism                                            # same pile + seed → identical bytes
pnpm --filter @composer/generator-sections fixture:golden    # the committed pile still reads the same
node apps/ui/e2e.mjs                                        # HTTP: upload, hostile names, SSE, spans
pnpm catalog                                                # after editing library/, then recalibrate
```

## Where to read next

- `docs/plan-agent-v2.md` — the design, and an "As built" section on where reality differed.
- `apps/agents/generator-sections/CLAUDE.md` — the invariants and contracts to preserve.
- `apps/ui/README.md` — the HTTP surface, the fd-3 event channel, two deliberate security choices.
