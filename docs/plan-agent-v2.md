# Plan — turn generator-sections into a real LangGraph agent

Status: **implemented.** Every phase below is built, tested and running; the plan is kept as
written so the design intent stays readable, with an "As built" section at the end recording where
reality differed and why. Start there if you are looking for the current state rather than the
original argument.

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
  lane; it *reads*. The worker then reports through `submit_lane_result` and nothing else, so what
  crosses the boundary is a validated envelope — **never prose and never page dumps**. That contract
  is what actually protects the orchestrator's context; the lane split alone doesn't, since a lane
  free to return raw text leaks straight through it. See "Lane return contract" below.
- **`fold`** (per lane) — reduces that lane's fragments and, in the text lane, is the one place that
  sees *all* text fragments at once: cross-file conflicts (a rent roll says 12,582 SF, a flyer says
  14,000) are invisible to any per-file worker, so `fold` flags disagreements with provenance
  instead of silently picking. The image lane's `fold` dedupes near-identical shots and ranks
  candidates per role.
- **`reconcile`** (LLM, structured out) — the orchestrator's own step: resolves property identity
  from the fragments (see "Property identity"), merges the two lanes' folded output into one
  canonical record — keeping everything, combining and rolling up where possible — adjudicates the
  conflicts `fold` flagged, and records provenance per field. It never sees raw file content. It
  **never pauses**: genuine ambiguity resolves to a best guess plus an `Assumption` record
  (what it chose, what it rejected, which sources disagreed), and those surface in the report.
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
  audits: every field the brief *committed to placing* appears in the artifact and in a
  *type-appropriate* section (a rent figure inside `facts` is fine, inside `amenities` is a finding);
  page fill ratio; contiguous blank runs; orphaned headings; clipping; broken images; and the
  fabrication check from "Authoring boundary". Returns structured `Finding[]` with severity and a
  machine-actionable `fix` hint. It audits commitments, not the whole record — the record is a
  superset by design, and what went unplaced is `dataCoverage`'s job to report.
- **`repair`** (LLM, structured out, bounded) — turns findings into a *diff against the brief or the
  plan* (swap variant, move section, split rows, drop a low-value fact), then re-enters compose.
  Hard cap `maxRepairRounds = 2`, and it must not regress: keep the better of the two runs, the same
  rule `reflow.ts` already follows.
- **`report`** (LLM, structured out) — the existing `ComposeReport` plus `intake` and `validation`
  blocks, authoritative fields merged in code.

## Lane return contract

A lane worker has exactly one way to finish: call **`submit_lane_result`**. It is the only tool
bound to a worker besides its reader, its result is the worker's entire output, and a worker turn
that ends without it is not a result — it is a schema failure the lane retries. Free-form text from
a worker is never read. This is what makes the context split real rather than conventional.

```ts
const LaneResult = z.discriminatedUnion("isError", [
  z.object({
    isError: z.literal(false),
    sourceId: z.string(),                       // which file this describes
    fragments: z.array(FieldFragment).or(z.array(ImageFacet)),
    partial: z.boolean().default(false),        // read some of it, not all
    warnings: z.array(z.string().max(200)).default([]),
  }),
  z.object({
    isError: z.literal(true),
    sourceId: z.string(),
    code: ErrorCode,                            // enum — the machine signal
    reason: z.string().max(300),                // one line, for the report; never parsed
    isRepeatable: z.boolean(),                  // worker's advice, not the decision
  }),
]);
```

**Enforcement, three layers.** The tool is bound with forced tool choice so the model cannot answer
in prose; the args are validated against the zod schema at the tool boundary, and a mismatch is
re-prompted with the validation error (bounded, 2 attempts) so malformed JSON never reaches the
orchestrator; and the lane's `fold` drops any worker branch that produced no valid envelope, logging
it as an internal error rather than treating silence as an empty success.

**It is a schema, not an action — so no `ToolNode`.** `submit_lane_result` doesn't *do* anything; its
only job is to force a shape. So the worker node binds it with forced `tool_choice`, makes one model
call, and reads `tool_calls[0].args` directly. Routing it through a `ToolNode` would add a
tool-execution round trip per file to invoke a function that just echoes its input. Same contract
the user asked for, one model call instead of two.

Likewise the *read* inside a lane is deterministic code, not a model decision — `triage` already
routed the file, so the worker parses it (or sends the image bytes) and spends its single model call
on structuring, not on deciding to open the file. `inspect_content` remains a real tool because the
orchestrator and the agent-driven path need to re-read a specific source on demand; it is just not a
per-file ReAct loop.

**`isRepeatable` is advisory.** It comes from a model, so it cannot be the retry decision — a worker
that always claims `true` would loop forever. The `code` enum is the real signal, retry policy lives
in one place in the orchestrator, and every source has a hard attempt cap (2) regardless of what the
envelope claims:

| `code` | Repeatable | Orchestrator does |
| --- | --- | --- |
| `TIMEOUT`, `RATE_LIMIT`, `PROVIDER_ERROR`, `SPAWN_FAILED` | yes | node `retryPolicy` retries with backoff; on exhaustion the node's `errorHandler` degrades it to a skip |
| `ENCRYPTED`, `CORRUPT`, `UNSUPPORTED_FORMAT`, `EMPTY`, `NOT_RELEVANT` | no | skip the source, record it in `dataNotes`, carry on |
| `SCHEMA_INVALID` | internal | re-prompt the worker; never surfaced as a data problem |

**The runtime owns the retry, and `errorHandler` owns the crash case.** Repeatable failures are
handled by the worker node's `retryPolicy`, not by orchestrator bookkeeping. And a worker that
*throws* — a parser segfault, a wall-clock `timeout`, a provider 500 — never reports anything, so
the model can't be the one to classify it: the node's `errorHandler` (which runs only after
`retryPolicy` is exhausted, and may return a state update) synthesizes the `isError` envelope from
the caught `NodeError`. That closes the hole where a dead branch would otherwise look like an empty
success, and it means `TIMEOUT`/`SPAWN_FAILED` are observed facts rather than a model's claim.

A skipped source is a `dataNotes` line in the final report, not a failed run — the same
`ok`-vs-`pass` split the pipeline already honours. A run fails only when what remains cannot make a
valid record, which `persist_dossier` decides against the schema.

**`partial` earns its place.** A 40-page PDF that yielded 8 pages is neither success nor error;
collapsing it to either loses information the report should carry and `reconcile` should weigh
(a partial source loses a conflict tie-break against a complete one). Hence success-with-`partial`
rather than a strict binary.

Same envelope for both lanes, one generic in `intake/types.ts`, so the orchestrator's fan-in handles
one shape and `validate_artifact`/`run_sections_pipeline` can adopt it later without a second
convention.

## State

```ts
// ReducedValue is the accumulating-channel primitive in 1.4.x — there is no `withReducer`.
const concat = <T>(schema: z.ZodType<T[]>) =>
  new ReducedValue(schema, { reducer: (a: T[], b: T[]) => [...a, ...b] });

const AgentState = new StateSchema({
  messages: MessagesValue,                      // supervisor-level conversation only
  sources:  z.array(SourceFile).default([]),    // manifest from triage
  textFrags:  concat(z.array(FieldFragment).default([])),   // text lane fan-in
  imageFrags: concat(z.array(ImageFacet).default([])),      // image lane fan-in
  conflicts: z.array(Conflict).default([]),     // raised by fold, adjudicated by reconcile
  skipped:  concat(z.array(SkippedSource).default([])),     // non-repeatable errors → dataNotes
  dossier:  z.custom<Dossier | null>().default(null),  // canonical record + provenance
  brief:    z.custom<ContentBrief | null>().default(null),
  run:      z.custom<SmartComposeResult | null>().default(null),
  findings: z.array(Finding).default([]),
  rounds:   z.number().default(0),              // repair counter, incremented in code
  assumptions: concat(z.array(Assumption).default([])),  // best guesses, surfaced in the report
  result:   z.custom<ComposeReport | null>().default(null),
});
```

`UntrackedValue` is the escape hatch for anything bulky we don't want in every checkpoint (a
lane's intermediate text buffer, say) — it lives in state but isn't persisted, which keeps
checkpoints small enough that `durability: "async"` stays cheap.

Retry accounting is *not* a state channel: node-level `retryPolicy` already owns it (see below), so
the hand-rolled `attempts` map an earlier draft had is deleted.

The two fragment channels are the only accumulating ones and the only ones written by parallel
branches — explicit concat reducers, so nothing is silently overwritten when the lanes fan in. They
are separate channels because the lanes run concurrently and carry different shapes; merging them
into one array would need a discriminated union for no benefit. Each lane is a compiled subgraph
with its own `messages`, so extraction chatter never reaches the orchestrator or the compose scope —
the orchestrator's context holds folded fragments and nothing else.

## Production concerns, deliberately

- **Durability** — `checkpointer` keyed on thread = run id, `SqliteSaver` from
  `@langchain/langgraph-checkpoint-sqlite` under the UI's state dir (`MemorySaver` in tests).
  `durability: "async"` is the default and right here — `checkpointDuring` is deprecated, don't
  reach for it. A crash after intake resumes at compose; re-reading 60 PDFs is the thing we most
  need never to repeat.
- **No mid-run pause** — every run completes unattended. Ambiguity becomes an `Assumption`
  (chosen value, rejected alternatives, disagreeing sources) reported at the end, never a question
  that blocks the graph. `interrupt()` stays unused for now; the checkpointer means adding it later
  is a small change if best-guessing turns out to hurt.
- **Bounded everything, using the runtime's own knobs** — `addNode(…, { retryPolicy, timeout,
  cachePolicy, errorHandler })` covers per-node retries, a hard wall-clock cap per attempt (a
  hanging PDF parse can't stall the run), result caching, and post-retry recovery.
  `StateGraph.setNodeDefaults()` sets them graph-wide — but **defaults are not inherited by
  subgraphs**, so each lane must set its own. Plus `recursionLimit` sized to the real worst case and
  `maxRepairRounds`.
- **Re-runs are free via `cachePolicy`, not a hand-rolled cache** — a worker node gets
  `cachePolicy: { keyFunc: hashOf(file), ttl }` and a `cache` passed at `compile()`. Dropping the
  same pile twice, or looping through a repair round, re-reads nothing. This replaces the
  content-hash cache an earlier draft was going to build by hand.
- **Fan-in by `defer: true`, not by a manual barrier** — a deferred node waits for its whole branch
  to finish, which is exactly what `fold` and `reconcile` need. Caveat worth a spike before we rely
  on it: there are open reports of `defer` interacting badly with `Command` + conditional edges, and
  our repair loop uses both. Fallback is a plain fan-in node over the concat channels, which is what
  the reducers already make correct.
- **Structured output everywhere** — every LLM node uses `withStructuredOutput` + zod. No prose
  parsing anywhere in the control flow.
- **Determinism preserved** — LLM decisions (brief, repair diffs, judge winner) are *recorded into
  `plan.json`*, so a re-run from that plan is byte-identical without any model call. The
  `planPath` re-entry we already support keeps working.
- **Streaming** — `streamMode: ["updates", "custom"]` with `subgraphs: true`, so the UI can show
  per-lane progress instead of a black box during intake. Progress lines are emitted with the
  exported `writer()` helper on the `custom` channel rather than the ad-hoc ambient sink; the sink
  stays for the CLI and for the spawned `.mjs` stages, which have no graph context. stdout stays
  exactly one JSON object.
- **Observability** — Langfuse (already wired) plus a structured JSONL run log; see "Logging and
  tracing".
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
tools/{inspect_content,submit_lane_result,run_sections_pipeline,validate_artifact}.ts
graph.ts (rewritten)  state.ts (new)  checkpoint.ts (new)  log.ts (new)
```

Touched: `run-agent.ts` (stream the new node set), `report.ts` (+`intake`, +`validation`),
`prompt.ts` (per-node prompts), `config.ts` (limits, concurrency, checkpointer). Unchanged:
everything in `scripts/`, `planner/`, `pipeline.ts`, `reflow.ts`.

New, outside the package: `apps/ui/{server.mjs,index.html}` — the drop-zone front door, no deps.

New deps: a PDF text extractor, `mammoth`/`xlsx` for Office files, and
`@langchain/langgraph-checkpoint-sqlite` (1.0.3). Vision reuses the configured provider.

## Limits

Stated up front, because "arbitrary files" is not a spec and the failure mode of leaving it open is
discovering the boundary in production:

- **In scope v1**: `pdf`, `docx`, `xlsx`/`csv`/`tsv`, `txt`/`md`, `json`, and `jpg`/`png`/`webp`.
- **Out of scope v1**, each with an explicit `UNSUPPORTED_FORMAT` skip rather than silence: archives
  (no zip expansion — it invites a zip bomb and recursive intake), `doc`/`xls` (pre-2007 binaries),
  `pptx`, `heic`, video, and scanned PDFs with no text layer (OCR is a phase of its own).
- **Ceilings**: 50 MB per file, 100 files per run, 200 MB per run, 60 s per worker attempt
  (`timeout`), 6 concurrent workers. Exceeding a ceiling is a rejected upload with a reason in the
  UI, never a truncated run.
- **Zero-usable-data** is a first-class outcome, not a crash: `persist_dossier` fails the schema, the
  run ends `ok:true, pass:false`, and the report says which sources were skipped and why.

## Rate limits and concurrency

40 files × one vision call each will hit provider limits, and the fan-out is the whole point of the
design, so this needs a number rather than "bounded". Cap concurrent workers at **6** (the run
config's `maxConcurrency`), let node `retryPolicy` handle 429s with exponential backoff, and keep the
cap per-lane so a slow image lane can't starve the text lane. If throughput ever matters more than
simplicity, the cap is the one knob to turn — not the design.

## Testing

The plan's weakest section until now, and for an agent it's the difference between shippable and
"works on my pile". Four layers:

1. **Recorded model responses.** Every LLM node gets fixture-backed tests: a frozen provider response
   per case, injected the same way the candidates judge already is. This makes `triage`, `fold`,
   `reconcile`, `select_content` and `repair` testable with **no API key**, which is the only way
   they stay tested.
2. **A golden canonical record.** One committed fixture pile (a small PDF, a spreadsheet, two images,
   one deliberately corrupt file) → an expected `data.json`. Catches extraction regressions and
   proves the skip path, the `partial` path and `extras` all work on real inputs.
3. **Validator unit suite.** Hand-written broken artifacts — a clipped page, a rent figure in an
   amenities section, a 30%-full page, authored copy containing an invented number — each asserting
   the specific `Finding`. The validator is the component whose bugs are invisible, so it gets the
   most direct tests.
4. **The keyless `smoke` run stays the integration gate**, as it is today, plus a determinism test:
   same pile + same seed → byte-identical `plan.json`.

Non-negotiable: `pnpm typecheck`, `pnpm test` and `pnpm smoke` green at the end of every phase, all
three without an API key.

## Two definitions to keep single

Duplicated thresholds are how a gate starts contradicting itself:

- **"Page too empty"** already exists — `quality_check.mjs` fails a page under ~45% fill. `validate_artifact`
  must *read that number*, not invent a second one; its extra job is contiguous blank *runs* (a 70%-full
  page with a 4-inch hole passes the ratio and still looks broken), which is a different defect, not a
  different threshold.
- **"Better" for the repair loop** needs one scalar, or repair oscillates on preference. Define it as a
  findings-weighted score (hard failures ≫ warnings, ties broken by fill variance), computed in code,
  and keep the higher-scoring run — the same keep-better rule `reflow.ts` already applies.

## Logging and tracing

**Langfuse, not LangSmith.** Not a close call: `src/telemetry.ts` already implements it properly —
`LangfuseSpanProcessor` on an OTel `NodeTracerProvider`, a shared `CallbackHandler` that every
LangChain run reports through, `traceJob()` for one root trace per run, blob masking, and a
best-effort `flushTelemetry()` that can never fail a run. The deps are installed and the keys are in
`.env.example`. LangSmith's one genuine advantage is a thread-aware UI that understands checkpoints,
but taking it would mean a second dependency, a second account, and a second set of keys to render
the same picture. Worth knowing: the two aren't exclusive — LangSmith is env-activated through the
same LangChain callback path, so `LANGSMITH_TRACING=true` can be switched on later without touching
code. Tracing stays a **no-op when keys are unset**, which is what keeps the keyless smoke path
honest.

**Logging is a separate concern from tracing**, and this is the part that doesn't exist yet. Three
sinks, three distinct jobs:

| Sink | Audience | Contract |
| --- | --- | --- |
| stdout | callers (`run-once`, the UI server) | exactly one JSON object, unchanged — the existing invariant |
| `custom` stream channel → SSE, and stderr for the CLI | a human watching the run | one line per stage/node, already how the pipeline streams |
| `artifacts/<run>/agent.jsonl` | whoever debugs it tomorrow | **new** — one JSON object per line, survives the process |

The JSONL run log is the actual addition: `{ ts, level, runId, traceId, node, sourceId, event,
durationMs, ...detail }`, one line per node entry/exit, per lane-worker envelope, per repair round,
per skipped source. It's what you read after a run where 3 of 40 files went missing, and it's cheap —
appended by the same `writer()` call that feeds the UI, so there is one emit path, not two.

**Trace shape.** One root trace per run (`traceJob("brochure-run", …)`) with `sessionId = runId`,
tags for provider/model/kind/ds, and node spans nesting automatically under it via the callback
handler and OTel context propagation. Lane workers carry `sourceId` in span metadata — without it a
40-branch fan-out is unnavigable and you can't find the one file that failed. The Langfuse `traceId`
goes into the JSONL log, into the `ComposeReport`, and into the UI as a link; a trace nobody can
reach from the failure is a trace nobody reads.

**What must not leave the machine.** Uploaded files are somebody's confidential financials. Today's
mask only handles base64 and oversized blobs, which is not enough once intake exists. So:
`LANGFUSE_TRACE_CONTENT=off | fragments | full`, default **`fragments`** — raw document text and
image bytes are dropped, while structured fragments, codes and field names (small, and the thing you
actually debug) are kept. `full` is opt-in for local work.

**Usage accounting.** No budget ceiling doesn't mean no visibility: Langfuse already collects
per-span token usage, so the report grows a `usage` block (tokens, cost, per-node breakdown, vision
call count). That's how we find out the image lane costs 20× the text lane before it becomes a
surprise.

**One operational note.** The UI server is long-lived, unlike the CLI: it must `flushTelemetry()` at
the end of each run rather than relying on process exit, and `shutdownTelemetry()` on SIGTERM.
Otherwise the last run's spans die with the container.

## Verified against the installed runtime

Checked against `@langchain/langgraph@1.4.8`'s own type definitions rather than from memory, because
the docs site is unreachable from this environment (403) and the 1.x state API is recent enough that
blog posts still show the old `Annotation` style. Corrections already applied above:

| Claimed earlier | Actually |
| --- | --- |
| `withReducer(schema, concat)` | No such export. `new ReducedValue(schema, { reducer })`; siblings are `UntrackedValue` (in state, not checkpointed) and `DeltaValue` |
| `@langgraph/checkpoint-sqlite` | `@langchain/langgraph-checkpoint-sqlite` |
| `checkpointDuring` | Deprecated → `durability: "exit" \| "async" \| "sync"` |
| Hand-rolled per-source cache | `cachePolicy: { keyFunc, ttl }` on the node + `cache` at `compile()` |
| Hand-rolled `attempts` channel | `retryPolicy` on the node; `errorHandler` for post-exhaustion recovery |
| Manual fan-in barrier | `defer: true` on the node (with the caveat noted above) |
| Ambient sink for UI progress | `writer()` on `streamMode: "custom"`, `subgraphs: true` for per-lane visibility |
| `ToolNode` for `submit_lane_result` | Forced `tool_choice` + read `tool_calls[0].args` — it's a schema, not an action |

Also confirmed present and used as planned: `Send` (fan-out), `Command` (goto + update from the
repair node), `RetryPolicy`, `CachePolicy`, `TimeoutPolicy`, `StateSchema`/`MessagesValue`, and
`interrupt` (deliberately unused — see the no-pause decision).

The existing `graph.ts` already uses the 1.x `StateSchema` + `MessagesValue` API, so this is an
extension of the idiom in the repo, not a migration.

## Phases

| # | Deliverable | Proves |
| --- | --- | --- |
| 0 | `apps/ui` — drop zone, DS picker, SSE log, artifact preview, wired to today's pipeline | You can drop files and get a brochure without touching a terminal |
| 0.5 | Spike: `defer` + `Command` + conditional edges on a throwaway graph | The fan-in primitive works before the whole intake design leans on it |
| 1 | `state.ts`, rewritten `graph.ts` with today's single tool re-hosted on the new backbone; `log.ts` (JSONL + `writer()`) and the root trace wired from the first node | The skeleton runs; nothing regresses; smoke still green; every later phase is debuggable from day one |
| 2 | `validate_artifact` + `repair` loop | Vision-free validation catches a real misplacement/blank page and fixes it |
| 3 | `submit_lane_result` envelope + `inspect_content` + both lanes (text first, then image) | A folder of mixed files becomes a valid canonical record; a corrupt file is skipped and a timeout is retried, both from the envelope alone; no raw content reaches the orchestrator |
| 4 | `select_content` brief + checkpointer + assumptions in the report | Content decisions are the agent's; runs resume after a crash; every guess is visible |
| 5 | Docs + the golden-pile fixture and determinism test | The committed fixture pile reproduces a known record; CLAUDE.md and the READMEs match reality |

Per-node fixture tests are written *with* each phase, not deferred to phase 5 — see "Testing". Phase
5 is only what can't exist earlier: the end-to-end golden pile and the docs pass.

Each phase ends green on `typecheck`, `test`, and a `smoke` run.

## Our format

One correction to how this gets talked about: `mock-data/**/property.json` is the **raw input**, not
our format — a ~300-key Salesforce record, mostly null. Our format is the canonical `data.json`
that `normalize.mjs` produces and `lib-spec.mjs` validates (one lands in every artifact dir; see
`artifacts/dallas-parkway--cbre--smart/data.json`). It is already section-oriented and close to
right:

```
property{name,address,geo} · description · locationDescription · facts[{label,value}]
amenities[str] · availability[{suite,floor,area,rent,status,use}] · contacts[{name,title,phone,email}]
pois[{place,time}] · tenants[{name,area,note}] · financials{heading,body,kpis[],lines[]}
market{heading,body,quote,kpis[],comps[],highlights[]} · contents[{label,page}]
images[str] · links[str] · legal · baseDir · meta{kind,source} · contactMasked
```

**Keep it. Don't invent a new one.** Nothing in intake needs a shape this doesn't already have, and
replacing it would mean rewriting `plan_auto.mjs`, the planner, and the validator for no gain. Make
it *flexible where uploads are unpredictable and strict where the planner depends on it* — four
additive changes, all optional fields, so every existing data.json stays valid:

1. **`provenance{}`** — a field-path → `{sourceId, confidence, authored}` map, written by
   `reconcile`. This is what makes the authoring boundary enforceable and conflicts auditable. Not
   read by the planner.
2. **`extras[{group,label,value,note}]`** — the open bucket. Anything a lane extracts that has no
   typed home lands here with a group label rather than being dropped, so the 200-fact case is
   lossless and the schema doesn't have to grow every time a new document type shows up. The planner
   may map `extras` groups onto generic `facts`/`values` sections; unmapped extras are reported, not
   silently gone.
3. **`imageFacets[{path,subject,orientation,cropSafe,suitability[],alt}]`** — the image lane's
   output, keyed by path. `images[]` stays a plain `string[]` because the planner reads it that way;
   facets ride alongside so variant choice can prefer a crop-safe landscape shot for a bleed hero.
4. **`sources[]` + `skipped[]` + `meta.schema` version** — what was read, what wasn't and why.

Strict core, open edges: the validator's existing rules stay exactly as they are (that's the
"strong" half), `extras` absorbs the unforeseen (the "flexible" half), and `persist_dossier` remains
the hard gate.

**200 facts, per your answer.** Everything extracted is kept — combined and rolled up where possible
(duplicate labels merged, 200 suite rows becoming `availability` rows plus a computed total,
near-identical amenity phrasings deduped), typed where it fits, `extras` otherwise. The canonical
record is the lossless superset; `select_content` then decides what *this* brochure places, and
`dataCoverage` reports the rest. So "store all of it" and "the brochure holds 30 facts" stop being
in tension: the record is complete, the artifact is a curated view of it, and the difference is
reported rather than hidden.

## Authoring boundary

Per your answer: the agent may write to make the piece read well and fill properly; it may not
invent facts. Made mechanical, so it's checkable rather than a hope in a prompt:

- **Authored content is allowed only in `copy.*` slot roles** — headings, ledes, connective prose,
  section intros. Every other role (`fact.value`, `stat.*`, names, addresses, areas, rents, dates)
  must match a fragment **verbatim** after normalization, and `provenance` records which source it
  came from.
- **Authored copy may restate what the record holds; it may not introduce new specifics.**
  Enforced by scanning authored strings for numerals, money, dates and proper nouns that do not
  appear anywhere in the record — a hit is a `FABRICATION` finding from `validate_artifact`, which
  is a hard fail, not a warning. Derived aggregates ("three suites available") are legitimate when
  they follow from the record, so the check compares against computed rollups too.
- `provenance[path].authored = true` marks every generated string, so a reviewer can see exactly
  what the agent wrote versus what came from a file.

This keeps `compose.mjs`'s "no fabrication" invariant intact while letting the agent fix a
half-empty page with prose instead of only structural moves.

## Property identity (no Salesforce, no name up front)

Since the property is unknown until the files are read, identity is *derived* rather than given:

- `reconcile` clusters fragments by candidate identity (name, street, city, coordinates) and picks
  the dominant cluster. Fragments outside it become **flagged sources**, reported and excluded —
  a stray file about a different asset never merges in silently.
- Consequence worth noting: the output directory can no longer be named up front. The run starts
  under `artifacts/run-<id>/` and is renamed to `artifacts/<slug>--<ds>--smart/` once identity
  resolves, keeping today's readable layout without guessing before intake.
- Uploaded images are copied to `<run>/images/` and `baseDir` points there, mirroring the
  `mock-data/<property>/images/` layout compose already expects.
- The design system stays an explicit choice (hint or param). A brand file in the pile can only
  *suggest* which existing `design-systems/` package to use — building a DS from a PDF is a
  different tool's job, not this agent's.

## Front door — a very simple UI

The way files arrive, and the only interface for now. Deliberately small: no framework, no build
step, no dependencies beyond Node's builtins.

- **One page**: a drop zone, the list of what you dropped, a design-system picker, a Run button, a
  live log, and the finished artifact (the HTML in an iframe plus the per-page PNGs).
- **Server**: `node:http` in `apps/ui/server.mjs`. `POST /api/runs` opens a run; one `PUT` per
  dropped file (filename in a header, raw body — no multipart parsing to get wrong); `POST
  …/compose` starts the graph; `GET …/events` streams progress over SSE from the same ambient
  progress sink the CLI uses.
- **The filename comes from the client, so it is hostile until sanitized.** `basename()`, strip
  anything but a safe charset, reject empty/dotfile results, and resolve the final path and assert it
  is still inside `uploads/<runId>/` before writing. A header of `../../.ssh/authorized_keys` must
  fail, not land. Cheap to get right now, embarrassing to discover later — this is the one place the
  UI touches the filesystem with attacker-controlled input.
- **Layout**: dropped files land in `uploads/<runId>/`, which *is* the directory intake scans — so
  the drop zone answers "where do uploads arrive" without a separate ingestion concept. Output stays
  in `artifacts/`, renamed to `<slug>--<ds>--smart` once identity resolves.
- Both directories are gitignored; `uploads/` needs a retention sweep eventually, not now.

Until the intake lanes exist (phase 3), Run works only when the drop contains a `property.json` or a
canonical `data.json` — anything else gets a plain "intake not built yet" rather than a confusing
failure.

## Models

Provider `openai`. `gpt-5.4-mini` for the mechanical nodes (triage, per-file workers, folds),
`gpt-5.6-luna` for the judgement-heavy ones (`reconcile`, `select_content`, `repair`). Two
gotchas already encoded in `config.ts` and worth not rediscovering: leave `LLM_EFFORT` unset for
mini, which supports only its single default effort; and luna needs the Responses API for any effort
above `none`, because it refuses tools + reasoning on chat completions — `makeModel()` flips
`useResponsesApi` for exactly that reason. Since per-node model choice is new, `makeModel()` grows a
`{ model, effort }` override argument rather than reading env only.

No budget ceiling, so: **one vision call per image**, no contact-sheet batching, and the candidates
judge can be on by default.

## Decisions so far

| # | Question | Answer |
| --- | --- | --- |
| 1 | Where uploads arrive | Drop zone in our UI → `uploads/<runId>/`, which intake scans |
| 2 | Source precedence for conflicts | Out of scope for now — `fold` still flags disagreements, `reconcile` picks and records an `Assumption` |
| 3 | May the agent author content | Yes for beauty/fill, never facts → bounded to `copy.*` roles + `FABRICATION` check ("Authoring boundary") |
| 4 | What happens to 200 extracted facts | All stored, combined and rolled up where possible; `extras` absorbs the unhomed ("Our format") |
| 5 | Salesforce / property identity | Salesforce out of scope; identity derived by clustering fragments ("Property identity") |
| 6 | Vision budget | One call per image, no batching — no budget ceiling |
| 7 | Mid-run questions | Never pause. Best guess + `Assumption` in the report; `interrupt()` left unused |
| 8 | Models | openai — `gpt-5.4-mini` mechanical, `gpt-5.6-luna` judgement ("Models") |
| 9 | Section-appropriateness ground truth | Derived from the catalog's slot roles, not a hand-written table — mechanical, cannot drift |
| 10 | Repair aggressiveness | May drop a low-value fact to fix a clipped page; the drop is recorded in `extras` + `dataCoverage`, so nothing is lost silently |
| 11 | Tracing backend | Langfuse — already implemented in `telemetry.ts`; LangSmith remains env-activatable later without code changes ("Logging and tracing") |

Nothing is blocking. Items 2 and 9 are the two I'd expect to revisit once we see real files.

---

# As built

Everything in the plan above exists. The phases landed in order (0, 0.5, 1, 2, 3, 4, 5), each
green on `typecheck`, `test`, `smoke` and `smoke:graph` before the next began. What follows is only
the delta: where the plan was wrong, where reality was more interesting, and what a reader should
know that the plan could not have known.

Two of those "exists" were wrong for a while, and the way they were wrong is the lesson. The read
cache and the concurrency cap were both written exactly as specified — the `cachePolicy` with the
right `keyFunc`, the `MAX_CONCURRENCY` constant, the comments explaining both — and neither did
anything, because each needed one argument passed somewhere the plan did not mention. A green
`typecheck`, 309 passing tests, `smoke:graph` and the determinism check all stayed green throughout:
nothing they assert can tell a working cache from an absent one, or a bounded fan-out from an
unbounded one. **A declared mechanism is not a working mechanism, and only a test that counts the
work can tell the difference.** Both are now in `runtime-contract.test.ts` alongside the behaviours
that bit us earlier, and the bar for that file is exactly this: a behaviour whose failure is silent.

## The runtime, corrected again

The plan's "Verified against the installed runtime" table was right about the API surface and wrong
about three behaviours. All three fail SILENTLY, which is why they are now pinned in
`src/runtime-contract.test.ts` rather than described in prose:

| The plan said | Actually |
| --- | --- |
| `writer()` on the `custom` channel | The exported `writer()` reads `config.configurable.writer`, which the runtime never sets, so it no-ops. `runtime.writer` / `getWriter(runtime)` are the live surfaces — and the subgraph namespace rides along, which is what makes per-lane progress possible |
| `cachePolicy: { keyFunc, ttl }` | `keyFunc` receives an **args array**; `args[0]` is the node input. Read as the input itself, every file keys to `undefined` and the second file is served the first one's result |
| `defer` + `Command` "needs a spike" | The combination works. The real trap is elsewhere: a branch that ends in `errorHandler` does **not** traverse `worker → fold`, so a plain state update leaves a deferred fan-in unscheduled and the dead file vanishes from both the record and the skip list. The handler returns `Command({goto:"fold"})` |
| — | Resume is `invoke(null, config)`. Passing input again restarts the thread from START, i.e. re-reads every PDF: the one thing the checkpointer exists to prevent |
| "a `cache` passed at `compile()`" — read as *any* compile | The cache is read off the graph that owns the TASK. The lanes are compiled graphs of their own, so a cache handed to the parent never reaches them, and `cache` in the lane's invoke config does not work either. `cachePolicy` on a graph compiled without one is not an error and not a warning: it simply never caches. Threaded into `buildLane` now, and pinned |
| `keyFunc: hashOf(file)` | A content hash proves the FILE did not change; nothing else proves the CODE that read it did not. The key is hash + reader identity + `INTAKE_CACHE_VERSION`. The reader matters most: a keyless run caches `heuristicFacet` with `seen: false`, and on a hash-only key, adding a key and re-running the same pile serves the guess back — a run vouching for a filename it never opened |
| "Cap concurrent workers at 6 (the run config's `maxConcurrency`)" | Right about the mechanism, and it was never passed. The runtime starts `maxConcurrency ?? tasks.length` tasks, so the default is ALL of them — the plan's own rate-limit section was describing a cap that did not exist, and the retries it relies on were amplifying a storm this caused. On the invoke now, per lane. Safe to add because a task's `timeout` starts when it RUNS, not when it is queued |

## Deliberate departures

**Keyless everywhere, not just in the pipeline.** The plan kept `smoke` keyless. Every LLM node
ended up with a deterministic fallback instead — `interpret` parses the request, `triage` routes by
name and extension, the text worker extracts mechanically, `select_content` commits to the record's
spine, `repair` proposes mechanical moves, and the report's narrative is written from the run. That
is not a convenience: it means `smoke:graph` exercises the real backbone rather than a shortcut
around it, and the golden-record and determinism checks need no key or network.

**The mechanical extractor is the model's floor, not its replacement.** A worker is given the
deterministic extraction and asked to correct it. Starting from a correct partial answer beats
starting from a blank page, and it gives the output something to be compared against.

**Section-appropriateness needed one more rule.** Deriving it from the plan's own evidence (decision
9) has a hole the plan did not foresee: a LONE misplacement is the very evidence that endorses its
own home. A plan-observed family now needs two values to vouch for it, with the catalog's
name-matched families as the fallback. Still nothing hand-written.

**`measure_sections.mjs` grew one field.** The plan said `scripts/` stays unchanged. It reports each
section's deepest content leaf now, because without it the audit cannot see the defect the plan
most wanted caught: a `grow`n section's box fills the page while its content stops halfway, so the
fill ratio, the section-gap scan and the eye all disagree. Related: `reflow` only grows
media-bearing sections now — growing a table turned a visible 54% under-fill into an invisible one.

**The read cache is file-backed.** LangGraph's `InMemoryCache` makes a repair round free but does
nothing for the case the plan describes — "dropping the same pile twice" is a second process.

**Cost is `null`, not estimated.** The usage block carries tokens, a per-node breakdown and a
vision-call count. Cost would need a price table nobody in this repo maintains, so it is honestly
absent rather than confidently wrong.

**Two things the plan asked for are not built, on purpose.** There is no mid-run `interrupt()` (the
no-pause decision) and no Salesforce MCP (out of scope, decision 5). Both are noted here so their
absence reads as a decision.

## What the bugs were, since they are the useful part

Every one of these was found by running the thing, not by reading it. They are in the commit
messages in full; the pattern is worth stating once. **Every silent failure was a case where
something incorrect looked exactly like something correct**:

- SheetJS turning `$26.50` into `26.5` looked like a rent.
- A PDF whose text is hard-wrapped looked like a document with no prose in it.
- A spreadsheet's flattened text view looked like prose, and produced a property named
  "Suite Floor Available Area (RSF) Asking Rent Status Use".
- `"repositioned in 2021"` matched `/position/` and looked like a location paragraph.
- Two sources AGREEING looked like one source, because the fold deduped before counting.
- An assumption naming a value the merge had not chosen looked like an explanation.
- A lane worker that died looked like a file with nothing in it.
- A `grow`n section looked like a full page.
- A `planPath` re-run audited plan-derived commitments and looked like a PASS on an artifact the
  original run had just failed — because the brief recorded in `plan.json` was never read back.
- The mechanical brief committed to eight facts where the densest variant shows six, so one
  commitment could never land and the report blamed the brochure for a mistake in the brief.

## What the first run on somebody else's files taught us

A real drop — one CRM export saved as `property copy.txt`, sixteen photographs, a key in the
environment — failed in six places at once. None of them had shown up in any keyless run, and the
pattern is the same one as above, one level up: **each failure was a boundary being strict about
something that did not matter, in a way that destroyed something that did.**

- A vision reply with a 240-character subject and no `dedupeKey` failed zod. The failure was
  classified `PROVIDER_ERROR`, retried twice — a schema violation being perfectly reproducible — and
  then the file was dropped from the record *and* from the skip list. The pile's only floor plan and
  only site map vanished from a brochure that had them. Clipping a string costs nothing; the strictness
  bought nothing and cost the two images the layout most wanted.
- The same strictness in the text lane threw away a whole structured envelope because `sourceId` was
  absent — a field the worker re-stamps itself, so requiring it was pure friction.
- `property copy.txt` was read as prose because of its extension. Its first JSON key became the
  property's name: `"attributes": {`. An extension is a claim about a file; the bytes are the fact.
- One contact with a name and a title but no phone number was not "usable" to the planner, so the
  brochure never named the listing representative — and the plan recorded "no contact in data", which
  was false. The predicate existed twice, so fixing the flow's copy changed nothing on a kit-front
  cover, which is every brochure. The audit caught it: this is exactly what it is for.
- One nameless contact row then failed the whole run at the spec gate. A row that cannot reach a page
  is not a reason to ship nothing.
- And the report called all of it `status: "error"`, exit 2 — the machine blaming itself for a thin
  pile, which sends the next person to debug the wrong thing entirely.

The lesson worth keeping: a keyless suite cannot test what a model does at a boundary. It can only
test what we do with what a model returns — so the boundary has to be repairable, and every repair has
to be visible in the envelope it repaired.

## Images: the classification nobody read

The vision lane always returned `suitability` — floorplan, map, hero, logo, portrait — and the image
fold always ranked the candidates per role. Both were written into the record and consumed by nothing:
the planner picked its map and its floor plan by running `/map/i` and `/plan|floor/i` over the
filenames, and `cropSafe` never reached the cover decision at all.

The consequence, measured on a pile whose files are named the way a camera and a CRM name them:

```
                       before (filename)          after (role)
hsjoah12673.png   →    hero — THE COVER      →    floor · vision: floorplan
zz00019x.png      →    story                 →    map · vision: map
IMG_4823.jpg      →    gallery               →    hero · vision: hero/gallery · crop-safe
Floor Plan section →   skipped               →    placed
alt attributes    →    0                     →    one per placed image
```

The fix was to read what was already there. The filename regex stays as the keyless fallback — with no
vision call the name is the only signal that exists — and the report now says which of the two decided
each placement, because "the agent guessed from a filename" and "the agent looked" are different facts
and only one of them is worth trusting.

The vision worker also proposes a `slug` now — a filename-safe name for what it saw. It names things
for humans: alt text, the report's source list, the UI's labels. It deliberately does NOT rename
anything on disk and never decides routing: `sourceId` is the key for provenance, the skip list, dedupe
and the timeline spans, and encoding a classification into a name so a regex can find it again is the
bug this section is about.

## Watching it work

Two views of one event stream, added after the first live runs made it obvious that "the log scrolled
past" is not a description of what a fan-out did.

- **The progress story** — five stages a person recognises, each settling into a real number. Driven
  entirely by run events; a stage that cannot happen says so instead of animating.
- **The Agents timeline** — a bar per node and per per-file worker, the concurrency ribbon above,
  click-a-phase zoom, and wall-clock/agent-time/peak-concurrency computed from the spans.

The mechanism is small: `RunLog.node()` stamps a `spanId` on both ends of every node, the lane worker
adds its `sourceId`, and `event-channel.ts` forwards each record to fd 3 for whoever spawned the run.
The server pairs them, so a tab that opens late sees the same picture as one that watched throughout.

Both views cost three bugs worth remembering, all the same shape as the rest of this document — a
picture that was plausible and wrong. A bar width computed on the offset scale looked right at full
zoom and lied the moment the axis moved; an end reconstructed from a duration rounded to hundredths
made two strictly sequential scripts overlap, so the headline "peak concurrent" read 2 where it was 1;
and a "not needed" label shown before any event had arrived told the truth about the wrong pile.

## Where things are

```
src/graph.ts              the backbone: interpret → [intake → persist] → select_content →
                          compose → validate ⇄ repair → finalize → report
src/state.ts              the state schema (concat reducers on the two lane channels only)
src/log.ts                the JSONL run log + the live line, from one emit path
src/interpret.ts          request → compose arguments (LLM + deterministic parse)
src/intake/               scan · triage · text lane (parse/extract/worker/fold) · image lane
                          (vision/fold) · reconcile · persist_dossier
src/brief/                select_content and the ContentBrief contract
src/validate/             the vision-free audit: artifact · placement · whitespace · fabrication ·
                          findings (the one score) · audit
src/repair/               diff (model proposes) · apply (code validates and applies)
src/tools/                inspect_content · submit_lane_result · run_sections_pipeline ·
                          validate_artifact
src/checkpoint.ts         SqliteSaver + the file-backed read cache
src/usage.ts              token accounting, per node
src/fixtures.ts           the golden record (`pnpm fixture:golden [--write]`)
src/determinism.ts        the end-to-end byte-identity check (`pnpm determinism`)
apps/ui/                  the front door: drop zone, DS picker, SSE log, artifact preview
fixtures/pile/            the committed pile: md · csv · pdf · docx · 2 images · a fake pdf · a zip
```

## Running it

```bash
export CHROME="$PWD/tools/chrome"
pnpm ui                          # the front door on :4321
pnpm smoke                       # the deterministic pipeline, keyless
pnpm smoke:graph                 # the whole backbone, keyless, with structural assertions
pnpm test                        # 282 tests, keyless
pnpm determinism                 # same pile + same seed → byte-identical plan and html
pnpm --filter @composer/generator-sections fixture:golden   # the pile still reads the same
```
