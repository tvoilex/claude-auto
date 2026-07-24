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
  conflicts `fold` flagged, and records provenance per field. It never sees raw file content. Emits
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

**`isRepeatable` is advisory.** It comes from a model, so it cannot be the retry decision — a worker
that always claims `true` would loop forever. The `code` enum is the real signal, retry policy lives
in one place in the orchestrator, and every source has a hard attempt cap (2) regardless of what the
envelope claims:

| `code` | Repeatable | Orchestrator does |
| --- | --- | --- |
| `TIMEOUT`, `RATE_LIMIT`, `PROVIDER_ERROR`, `SPAWN_FAILED` | yes | retry with backoff, up to the cap, then degrade to non-repeatable |
| `ENCRYPTED`, `CORRUPT`, `UNSUPPORTED_FORMAT`, `EMPTY`, `NOT_RELEVANT` | no | skip the source, record it in `dataNotes`, carry on |
| `SCHEMA_INVALID` | internal | re-prompt the worker; never surfaced as a data problem |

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
const AgentState = new StateSchema({
  messages: MessagesValue,                      // supervisor-level conversation only
  sources:  z.array(SourceFile).default([]),    // manifest from triage
  textFrags:  withReducer(z.array(FieldFragment), concat),  // text lane fan-in
  imageFrags: withReducer(z.array(ImageFacet), concat),     // image lane fan-in
  conflicts: z.array(Conflict).default([]),     // raised by fold, adjudicated by reconcile
  skipped:  withReducer(z.array(SkippedSource), concat),    // non-repeatable errors → dataNotes
  attempts: withReducer(z.record(z.string(), z.number()), max),  // per-source retry cap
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
tools/{inspect_content,submit_lane_result,run_sections_pipeline,validate_artifact}.ts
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
| 3 | `submit_lane_result` envelope + `inspect_content` + both lanes (text first, then image) | A folder of mixed files becomes a valid canonical record; a corrupt file is skipped and a timeout is retried, both from the envelope alone; no raw content reaches the orchestrator |
| 4 | `select_content` brief + interrupts + checkpointer | Content decisions are the agent's; runs resume; ambiguity asks |
| 5 | Tests + docs | Deterministic fixtures per node, keyless smoke, updated CLAUDE.md |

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

## Open questions for you

1. **Where do uploads arrive?** A drop directory the agent scans, or a list of paths passed in?
2. **Vision budget** — one call per image, or batch a contact sheet? 6 images is cheap, 60 is not.
   The image lane's fan-out makes either possible; it's a cost decision, not a structural one.
3. **Section-appropriateness ground truth** — I can derive the field→section-type mapping from the
   catalog's slot roles (mechanical, no drift), or write an explicit policy table (more control,
   needs maintenance). I lean on deriving it.
4. **Repair aggressiveness** — is dropping a low-value fact to fix a clipped page acceptable, or
   must every extracted fact ship even at the cost of an extra page? (With `extras` and
   `dataCoverage` the dropped fact is still recorded in the format either way.)
5. **Interrupts** — does `apps/api` have a UI to answer a mid-run question, or should ambiguity
   always resolve to a best guess with a warning in the report?

Answered and settled: source precedence is out of scope for now (2); everything extracted is stored,
combined where possible (4 → "Our format"); authoring is bounded to `copy.*` roles with a
fabrication check (3 → "Authoring boundary"); Salesforce is out of scope and identity is derived
from the files (5 → "Property identity").
