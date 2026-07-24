# Plan — turn generator-sections into a real LangGraph agent

Status: **proposal, awaiting review.** Nothing below is implemented yet.

## Goal

Today the agent is a one-tool ReAct loop: the LLM reads a sentence, calls `compose_smart` with two
fuzzy hints, and narrates whatever came back. All real decisions are made by the deterministic
planner. The README's own TODO says as much.

The target flow:

1. **Intake** — the user drops an arbitrary pile of files (direct upload, or pulled through a
   Salesforce MCP). The agent reads every one of them, uses vision on images, and distills the
   pile into *our* canonical record format.
2. **Compose** — run the existing scripted pipeline (library of sections) to build the HTML.
3. **Validate** — re-read the finished HTML *without* vision and prove every fact landed in an
   appropriate section, every page is full, and there are no large blank areas. Repair and
   recompose when it isn't true.
4. **Store** — the accepted artifact lands in `artifacts/`.

Three tools, as you specified: `inspect_content`, `run_sections_pipeline`, `validate_artifact`.

## Why not just add two tools to the existing ReAct loop

A single flat loop would work for a demo and rot in production:

- 40 uploaded files means 40 tool results in one message list. Extraction noise (raw OCR text, page
  dumps) would crowd out the compose context and blow the token budget.
- Per-file inspection is embarrassingly parallel; a ReAct loop serializes it.
- `RECURSION_LIMIT = 13` exists to stop runaway loops. A repair cycle needs its own bounded
  counter, not a shared step budget the model can burn on retries.
- Intake is expensive. If the process dies at compose, re-reading every PDF is unacceptable.

So: a **deterministic backbone with LLM nodes at the decision points**, built from subgraphs, with a
checkpointer. LangGraph's own guidance is the same — keep state minimal and explicit, use reducers
only where you genuinely accumulate, isolate phases in subgraphs, and put hard stops on every loop.

## Graph shape

```
                    ┌──────────────── intake subgraph ────────────────┐
START ──▶ triage ──▶│ Send(file) ⇄ inspect_content  (parallel, N files)│
                    │              ▼                                   │
                    │           reconcile ──▶ [interrupt: ask user]     │
                    └──────────────┬──────────────────────────────────┘
                                   ▼
                             persist_dossier   → data/<record>.json (canonical)
                                   ▼
                    ┌──────────── compose subgraph ────────────┐
                    │  select_content ──▶ run_sections_pipeline │
                    │        ▲                    ▼             │
                    │        └── repair ◀── validate_artifact   │
                    └──────────────────┬───────────────────────┘
                                       ▼
                                    report ──▶ END
```

- **`triage`** (LLM, structured out) — one look at the file manifest (names, mime, size, a cheap
  text head). Assigns each file a `role`: `record | financials | rentroll | image | brand | noise`,
  and picks an extraction strategy. No content read yet, so it stays cheap.
- **`inspect_content`** (tool, fanned out with `Send`) — one file per branch, bounded concurrency.
  Text formats parse deterministically; images go to a vision call that returns a structured
  `ImageFacet` (subject, orientation, crop-safety, suitability for hero/gallery/map, alt text) —
  this is the one place vision is allowed. Returns a `ContentFragment[]`, never prose.
- **`reconcile`** (LLM, structured out) — merges fragments into one canonical record, resolves
  conflicts (three files disagree on RSF), and records provenance per field. Emits
  `needsInput` when something load-bearing is missing or genuinely ambiguous → `interrupt()`.
- **`persist_dossier`** (code) — validates against `spec/data.schema.json` via the existing
  `lib-spec.mjs` rules and writes the canonical `data.json`. Hard gate: a malformed record fails
  here with a field name, exactly as `normalize.mjs` does today.
- **`select_content`** (LLM, structured out) — the missing content-decision step from the README
  TODO: given the canonical record + the catalog's section vocabulary, choose which sections and
  fields matter for *this* property and what to emphasize. Output is a `ContentBrief`, a set of
  constraints handed to the deterministic planner — **not** a plan. Capacity scoring, packing and
  variant choice stay deterministic.
- **`run_sections_pipeline`** (tool) — thin wrapper over today's `runSmart`; the scripted pipeline
  is unchanged.
- **`validate_artifact`** (tool, **no vision**) — reads `brochure.html` + `quality.json`, and
  audits: every high-value field from the dossier appears in the artifact and in a *type-appropriate*
  section (a rent figure inside `facts` is fine, inside `amenities` is a finding); page fill ratio;
  contiguous blank runs; orphaned headings; clipping; broken images. Returns structured
  `Finding[]` with severity and a machine-actionable `fix` hint.
- **`repair`** (LLM, structured out, bounded) — turns findings into a *diff against the brief or the
  plan* (swap variant, move section, split rows, drop a low-value fact), then re-enters compose.
  Hard cap `maxRepairRounds = 2`, and it must not regress: keep the better of the two runs, the same
  rule `reflow.ts` already follows.
- **`report`** (LLM, structured out) — the existing `ComposeReport` plus `intake` and `validation`
  blocks, authoritative fields merged in code.

## State

```ts
const AgentState = new StateSchema({
  messages: MessagesValue,                      // supervisor-level conversation only
  sources:  z.array(SourceFile).default([]),    // manifest from triage
  fragments: withReducer(z.array(Fragment), concat),   // fan-in from inspect_content
  dossier:  z.custom<Dossier | null>().default(null),  // canonical record + provenance
  brief:    z.custom<ContentBrief | null>().default(null),
  run:      z.custom<SmartComposeResult | null>().default(null),
  findings: z.array(Finding).default([]),
  rounds:   z.number().default(0),              // repair counter, incremented in code
  result:   z.custom<ComposeReport | null>().default(null),
});
```

`fragments` is the only accumulating channel and the only one written by parallel branches — an
explicit concat reducer, so nothing is silently overwritten. Subgraphs keep their own `messages`, so
extraction chatter never reaches the compose scope.

## Production concerns, deliberately

- **Durability** — `checkpointer` keyed on thread = job id. `SqliteSaver` locally, `PostgresSaver`
  when `apps/api` runs more than one instance. A crash after intake resumes at compose; re-reading
  60 PDFs is the thing we most need never to repeat.
- **Human-in-the-loop** — `interrupt()` in `reconcile` replaces the current exit-code-3
  `needs_input` convention for the interactive path. The one-shot `run-once.ts` entry keeps exit
  code 3, so `apps/api` is unaffected.
- **Bounded everything** — per-node `retryPolicy` for spawn/API flakiness (idempotent nodes only),
  `recursionLimit` sized to the real worst case, `maxRepairRounds`, a wall-clock budget carried in
  state and reported.
- **Structured output everywhere** — every LLM node uses `withStructuredOutput` + zod. No prose
  parsing anywhere in the control flow.
- **Determinism preserved** — LLM decisions (brief, repair diffs, judge winner) are *recorded into
  `plan.json`*, so a re-run from that plan is byte-identical without any model call. The
  `planPath` re-entry we already support keeps working.
- **Streaming** — `streamMode: ["updates", "custom"]`; the ambient progress sink stays, so
  `apps/api` job steps and the CLI keep their live log. stdout stays exactly one JSON object.
- **Observability** — Langfuse callbacks already wired; add per-node spans and a token/cost line
  in the report.
- **Keyless core intact** — `smoke` must keep passing with no API key: `triage`/`reconcile`/
  `select_content` all get heuristic fallbacks (today's behaviour), same injectable-seam pattern as
  the candidates judge.

## Files

New under `apps/agents/generator-sections/src/`:

```
intake/{graph,triage,inspect,vision,reconcile,fragments,types}.ts
validate/{graph,audit,placement,whitespace,findings,types}.ts
brief/{select,types}.ts        repair/{diff,apply}.ts
tools/{inspect_content,run_sections_pipeline,validate_artifact}.ts
graph.ts (rewritten)  state.ts (new)  checkpoint.ts (new)
```

Touched: `run-agent.ts` (stream the new node set), `report.ts` (+`intake`, +`validation`),
`prompt.ts` (per-node prompts), `config.ts` (limits, concurrency, checkpointer). Unchanged:
everything in `scripts/`, `planner/`, `pipeline.ts`, `reflow.ts`.

New deps: a PDF text extractor, `mammoth`/`xlsx` for Office files, `@langgraph/checkpoint-sqlite`.
Vision reuses the configured provider.

## Phases

| # | Deliverable | Proves |
| --- | --- | --- |
| 1 | `state.ts`, rewritten `graph.ts` with today's single tool re-hosted on the new backbone | The skeleton runs; nothing regresses; smoke still green |
| 2 | `validate_artifact` + `repair` loop | Vision-free validation catches a real misplacement/blank page and fixes it |
| 3 | `inspect_content` + intake subgraph (text formats, then vision) | A folder of mixed files becomes a valid canonical record |
| 4 | `select_content` brief + interrupts + checkpointer | Content decisions are the agent's; runs resume; ambiguity asks |
| 5 | Tests + docs | Deterministic fixtures per node, keyless smoke, updated CLAUDE.md |

Each phase ends green on `typecheck`, `test`, and a `smoke` run.

## Open questions for you

1. **Where do uploads arrive?** A drop directory the agent scans, or a list of paths passed in? And
   is the Salesforce MCP in scope now, or should intake just take files for the moment?
2. **Vision budget** — one call per image, or batch a contact sheet? 6 images is cheap, 60 is not.
3. **Section-appropriateness ground truth** — I can derive the field→section-type mapping from the
   catalog's slot roles (mechanical, no drift), or write an explicit policy table (more control,
   needs maintenance). I lean on deriving it.
4. **Repair aggressiveness** — is dropping a low-value fact to fix a clipped page acceptable, or
   must every extracted fact ship even at the cost of an extra page?
5. **Interrupts** — does `apps/api` have a UI to answer a mid-run question, or should ambiguity
   always resolve to a best guess with a warning in the report?
