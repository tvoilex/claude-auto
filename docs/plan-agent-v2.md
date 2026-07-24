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
                    ┌──────────────────── intake subgraph ─────────────────────┐
                    │  ┌─ text lane ────────────────────────────┐              │
START ──▶ triage ──▶│  │ Send(file) ⇄ inspect_content  ──▶ fold │──┐           │
                    │  └────────────────────────────────────────┘  │           │
                    │  ┌─ image lane ───────────────────────────┐  ▼           │
                    │  │ Send(image) ⇄ inspect_content ──▶ fold │─▶ reconcile   │
                    │  └────────────────────────────────────────┘     │        │
                    └─────────────────────────────────────────────────┼────────┘
                                   ┌─────────────────────────────────┘
                                   ▼           └──▶ [interrupt: ask user]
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
  and routes it to a lane. No content read yet, so it stays cheap.
- **Two specialist lanes**, isolated from the orchestrator and from each other. The split is by
  modality, not just for context size — each lane is a different job:

  | | text lane | image lane |
  | --- | --- | --- |
  | Reads | pdf, docx, xlsx, csv, json, txt | jpg, png, webp, heic |
  | Method | deterministic parsers first, LLM only for ambiguity | one vision call per image |
  | Returns | `FieldFragment[]` — value + unit + provenance + confidence | `ImageFacet[]` — subject, orientation, crop-safety, hero/gallery/map suitability, alt text |
  | Model | cheap text tier | vision-capable tier |

  Each lane **fans out per file** with `Send` (bounded concurrency) rather than holding every file in
  one context — 40 text files in a single lane context is the same problem at half scale. The lane's
  `fold` step reduces its own fragments before anything goes up.
- **`inspect_content`** (one tool, two modes — `text` | `image`) — invoked once per file inside a
  lane. Returns fragments, **never prose and never page dumps**. This return contract is what
  actually protects the orchestrator's context; the lane split alone doesn't, since a lane free to
  return raw text leaks straight through it.
- **`fold`** (per lane) — reduces that lane's fragments and, in the text lane, is the one place that
  sees *all* text fragments at once: cross-file conflicts (a rent roll says 12,582 SF, a flyer says
  14,000) are invisible to any per-file worker, so `fold` flags disagreements with provenance
  instead of silently picking. The image lane's `fold` dedupes near-identical shots and ranks
  candidates per role.
- **`reconcile`** (LLM, structured out) — the orchestrator's own step: merges the two lanes' folded
  output into one canonical record, adjudicates the conflicts `fold` flagged, and records provenance
  per field. It never sees raw file content. Emits `needsInput` when something load-bearing is
  missing or genuinely ambiguous → `interrupt()`.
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
  textFrags:  withReducer(z.array(FieldFragment), concat),  // text lane fan-in
  imageFrags: withReducer(z.array(ImageFacet), concat),     // image lane fan-in
  conflicts: z.array(Conflict).default([]),     // raised by fold, adjudicated by reconcile
  dossier:  z.custom<Dossier | null>().default(null),  // canonical record + provenance
  brief:    z.custom<ContentBrief | null>().default(null),
  run:      z.custom<SmartComposeResult | null>().default(null),
  findings: z.array(Finding).default([]),
  rounds:   z.number().default(0),              // repair counter, incremented in code
  result:   z.custom<ComposeReport | null>().default(null),
});
```

The two fragment channels are the only accumulating ones and the only ones written by parallel
branches — explicit concat reducers, so nothing is silently overwritten when the lanes fan in. They
are separate channels because the lanes run concurrently and carry different shapes; merging them
into one array would need a discriminated union for no benefit. Each lane is a compiled subgraph
with its own `messages`, so extraction chatter never reaches the orchestrator or the compose scope —
the orchestrator's context holds folded fragments and nothing else.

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
intake/{graph,triage,reconcile,types}.ts
intake/text/{lane,parse,fold}.ts      intake/image/{lane,vision,fold}.ts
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
| 3 | `inspect_content` + both intake lanes (text lane first, then image) | A folder of mixed files becomes a valid canonical record; neither lane's raw content reaches the orchestrator |
| 4 | `select_content` brief + interrupts + checkpointer | Content decisions are the agent's; runs resume; ambiguity asks |
| 5 | Tests + docs | Deterministic fixtures per node, keyless smoke, updated CLAUDE.md |

Each phase ends green on `typecheck`, `test`, and a `smoke` run.

## Open questions for you

1. **Where do uploads arrive?** A drop directory the agent scans, or a list of paths passed in? And
   is the Salesforce MCP in scope now, or should intake just take files for the moment?
2. **Vision budget** — one call per image, or batch a contact sheet? 6 images is cheap, 60 is not.
   The image lane's fan-out makes either possible; it's a cost decision, not a structural one.
3. **Section-appropriateness ground truth** — I can derive the field→section-type mapping from the
   catalog's slot roles (mechanical, no drift), or write an explicit policy table (more control,
   needs maintenance). I lean on deriving it.
4. **Repair aggressiveness** — is dropping a low-value fact to fix a clipped page acceptable, or
   must every extracted fact ship even at the cost of an extra page?
5. **Interrupts** — does `apps/api` have a UI to answer a mid-run question, or should ambiguity
   always resolve to a best guess with a warning in the report?
