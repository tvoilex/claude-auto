# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## What this package is

`@composer/generator-sections` — a LangGraph JS agent that turns an arbitrary pile of files into a
print-ready, brand-true HTML brochure, and then proves the result.

```
START → interpret → [intake → persist_dossier] → select_content → compose
                                                       ↓
                                    validate ⇄ repair → finalize → report → END
```

A **deterministic backbone with LLM nodes at the decision points** — the opposite of a flat ReAct
loop. The model decides what to compose FROM, what the piece is ABOUT, how to repair it and how to
describe it. It never decides layout: capacity scoring, page packing and variant choice stay in
code, where they are testable and byte-identical across runs.

Three tools: `inspect_content` (read one source), `run_sections_pipeline` (the scripted compose
pipeline, unchanged), `validate_artifact` (the vision-free audit). Plus `submit_lane_result`, which
is a schema rather than an action — see below.

The design and its rationale are in `docs/plan-agent-v2.md`, including an "As built" section listing
where the implementation departed from the plan and why. Read that before changing architecture.

## Commands

```bash
pnpm install                      # at the REPO ROOT
export CHROME="$PWD/tools/chrome" # required: the quality gate and every measurement spawn Chrome

pnpm ui                           # the front door on :4321 — drop files, pick a brand, press Run
pnpm smoke                        # the deterministic pipeline end to end, NO API KEY
pnpm smoke:graph                  # the whole backbone end to end, NO API KEY, with assertions
pnpm agent "smart CBRE brochure for the Dallas Parkway property"
pnpm typecheck
pnpm test                         # vitest, keyless
pnpm determinism                  # same pile + same seed → byte-identical plan.json and html
pnpm --filter @composer/generator-sections fixture:golden [--write]
pnpm --filter @composer/generator-sections calibrate   # → data/calibration.json (needs Chrome)
pnpm --filter @composer/generator-sections facets      # → data/facets.json (--llm for vision)
```

## The invariants that matter

- **Everything runs with NO API KEY.** Every LLM node has a deterministic fallback: `interpret`
  parses the request, `triage` routes by name and extension, the text worker extracts mechanically,
  `select_content` commits to the record's spine, `repair` proposes mechanical moves, and the
  report's narrative is written from the run. Keep it that way — it is why `smoke:graph`, the golden
  record and the determinism check are real tests rather than integration theatre.
- **v4 scripts are spawned IN PLACE, never imported or copied.** They resolve jsdom relative to
  their own location. The TS planner reads only the BUILT catalog (`<repo root>/library/catalog.json`);
  after any library edit run `pnpm catalog`, then `pnpm calibrate`.
- **Values are VERBATIM, from the source to the page.** A figure in the brochure is the figure in the
  file — never reformatted, rounded or retyped. This is why CSV/TSV have their own parser (SheetJS
  turns `$26.50` into `26.5`) and why the fabrication check exists.
- **Determinism survives having a model in the loop.** Every LLM decision is recorded into
  `plan.json` (the brief) or the report, so a re-run through `planPath` reproduces the artifact
  byte-for-byte with no model call. `pnpm determinism` asserts it.
- **ok-vs-pass split**: `ok:false` ONLY for env/usage/spawn/timeout. A quality-gate FAIL, a hard
  validation finding, and a pile that yields no usable record are all `ok:true` with `pass:false` —
  they ship what they have and say what is wrong.
- **A hard validation finding FAILS the report even when the scripted gate passed.** The gate cannot
  see a misplaced field or an invented figure; that is the entire reason the audit exists.
- **Keep stdout pure**: the CLI and `run-graph`/`run-once` print exactly ONE JSON object. Progress
  goes to stderr; the durable record goes to `artifacts/<run>/agent.jsonl`.

## Contracts you should not quietly change

**`submit_lane_result` is a schema, not an action.** A lane worker's only way to finish. Bound with
forced `tool_choice`, validated by zod at the boundary, `sourceId` re-stamped by the worker (not by
the structurer, so an injected one cannot bypass it). Prose from a worker is never read — that is
what makes the context split real rather than conventional. There is no `ToolNode` for it: routing a
schema through one adds a model round trip per file to run a function that echoes its input.

**Error codes, not opinions.** `isRepeatable` in an envelope is advisory because it comes from a
model. The `code` enum decides: `TIMEOUT`/`RATE_LIMIT`/`PROVIDER_ERROR`/`SPAWN_FAILED` are THROWN so
the node's `retryPolicy` retries them; everything else returns an envelope and is skipped with a
reason. A worker that dies gets its envelope synthesized by the node's `errorHandler`, which must
return `Command({goto:"fold"})` — a plain update leaves the deferred fold unscheduled and the file
vanishes from both the record and the skip list.

**A schema violation is not a transient fault, and never costs a file.** `intake/coerce.ts` repairs a
lane envelope before it is validated — clipping an over-long `subject`, deriving a missing
`dedupeKey`, filing an unrecognised target under `extras` — and NOTES every repair into the
envelope's warnings. What it will not repair is a value that is not a string: `{area: 2430}` where the
source said "2,430 SF" has already lost the formatting the record promises, so it is dropped, not
stringified. If a repaired envelope still fails zod, that is a `SchemaError`: non-repeatable (the
model will answer the same way on every retry) and it degrades to `heuristicFacet` rather than a
skip. Treating it as a `PROVIDER_ERROR` cost a live 16-image run its only floor plan, its only site
map and a skyline strip — retried twice each, then dropped from the record AND the skip list.

**The read cache and the concurrency cap live on the LANE, and nowhere else.** Both were declared,
described in three comments and a diagram, and inert. `cachePolicy` does nothing unless a cache is
passed at that graph's own `compile()` — not the parent's cache, not `cache` in the invoke config —
so `IntakeDeps.cache` is threaded down and each lane compiles with it. `MAX_CONCURRENCY` is
`maxConcurrency` on the lane's invoke and nothing else; the runtime's default is
`maxConcurrency ?? tasks.length`, i.e. every `Send` at once, which is how a 60-image drop opens 60
simultaneous vision calls and causes the 429s it then retries. Both are pinned in
`runtime-contract.test.ts`, because both fail silently and a cache that does nothing is
indistinguishable from one that works.

**A cache key is content hash + WHO read it + `INTAKE_CACHE_VERSION`.** The hash proves the file did
not change and nothing else proves the code did. Bump the version in `config.ts` when an extractor, a
lane prompt or the fragment/facet schema changes, or the ttl serves an hour of envelopes produced by
logic that no longer exists. The reader's identity is in the key for a sharper reason: a keyless run
caches a `heuristicFacet` with `seen: false`, and on a hash-only key, adding an API key and re-running
the same pile would serve the guess straight back — a run vouching for a filename it never looked at,
which is the one thing `seen` exists to prevent. A read that FAILED is not cached, so the next run
gets a real attempt. Absent cache → no caching, which is what the tests and `pnpm determinism` need:
a determinism check comparing a cached run against a cached run has stopped checking anything.

**A cache hit leaves no span, and the fold says so.** The worker body never runs, so there is no
`node.enter`/`node.exit` pair and no bar on the timeline. `lane.cached` names those sources as a MARK,
never a zero-length bar: a display must not claim work is happening, and it must not invent a duration
for work that did not.

**A row the spec rejects is dropped and named; a missing required field still fails.**
`intake/prune.ts` runs before the gate, reading its row requirements OUT OF `scripts/lib-spec.mjs` —
one definition of valid, or pruning drifts and starts deleting rows the gate would have accepted. One
nameless contact used to fail an entire 16-image run. `property.name` is not prunable: a record with
no name has no honest cover.

**ok:false blames the machine, so only an env fatal may set it.** `state.fatalKind` carries which it
was. A pile that yields no valid record is `fatalKind:"record"` → status `fail`, exit 1, the failing
field in the summary and the unread sources in `dataNotes`. It used to report `status:"error"`,
exit 2, "the tool errored out" — which sends the next person debugging the machine instead of adding
a property name to a spreadsheet.

**A span has an id, and its meta is on both ends.** `RunLog.node(name, runtime, meta)` stamps a
`spanId` on the entry and the exit, and the lane worker passes `{sourceId, lane}` so both ends name
the file. Sixteen workers fanning out emit sixteen identical `image-worker…` entries; without the id
there is no way to know which exit closed which entry, so no way to know that six overlapped or which
file the seven-second one was reading. `src/event-channel.ts` forwards every record to **fd 3** when
the parent opened one (the UI does; the CLI does not, and the first write closes the channel for
good) — the live twin of `agent.jsonl`, with stdout and stderr left alone.

**A progress display must not claim work is happening.** The UI's five-stage story advances only on
real events — a worker closed, the record was written, the last page rendered. A stage whose work the
run will never do says so rather than spinning, and durations shown anywhere come from measured
timestamps at BOTH ends: reconstructing an end as start + a duration rounded to hundredths made two
sequential pipeline stages overlap, and the chart then reported two concurrent agents where there was
one.

**One definition of "too empty".** `quality_check.mjs` owns `FILL_MIN`; `validate/whitespace.ts`
READS it out of that file rather than declaring a second one. The audit's separate job is the
contiguous hole a ratio cannot see — including inside a `grow`n section, which is why
`measure_sections.mjs` reports each section's deepest content leaf.

**One definition of "better".** `validate/findings.ts` `scoreFindings` — hard ≫ warn, ties on fill
variance. The repair loop keeps the better run against that single scalar and `finalize` restores it
if a round regressed. Repair oscillates the moment there are two definitions.

**The authoring boundary is mechanical.** Authored content lives ONLY in `copy.*` roles. Every
number, money figure, date and proper noun inside authored copy must be in the record or follow from
it as a rollup — counts and column sums are computed and allowed, because "three suites available"
is a fact about the record. Numbers are hard failures; proper nouns are warnings, because
capitalised-word detection is noisy and a noisy hard failure trains everyone to ignore the real ones.

**Images are routed by WHAT THEY ARE, never by what they are called.** The vision lane classifies
each image (`suitability`) and its fold ranks the candidates per role; `reconcile` writes that ranking
to `record.imageRoles` and the planner reads it. The filename regex survives only as the keyless
fallback, where nothing looked at the image and the name is the only signal in existence. This is not
cosmetic: a floor plan called `hsjoah12673.png` used to skip the Floor Plan section and become the
COVER PHOTO — the classification existed the whole time and nobody read it. Never encode a
classification into a filename and re-parse it out; `plan-view-of-the-plaza.jpg` matches `/plan/`.

**`seen` is ours, like `path` and `sourceId`.** A reply from the vision model means the image was
looked at; `heuristicFacet` sets it false. The report's evidence line depends on it — "vision:
floorplan" versus "floorplan — inferred from the filename, no vision call" — and a run that vouches
for a guess is worse than one that says nothing.

**Alt text rides in `plan.alt`, a src → text sidecar.** Written by `emit` from the facets, read by
`lib-core.mjs` when it fills an image slot. A sidecar rather than a role, because the same photograph
used twice has the same alt and the role vocabulary should not grow a parallel entry per media family.
When nothing looked at the image the attribute is left OFF rather than set to `""` — `alt=""` asserts
"decorative, skip me", which is a lie about a building photograph.

**Section-appropriateness is derived, never tabled.** Two mechanical sources: where the planner put
this target's other values in THIS plan (needs two, since a lone misplacement would otherwise vouch
for itself), and the catalog's slot-role names matched against the record's field names.

**plan.json contract**: content pre-trimmed to the chosen variant's real capacity (counted from
`data-slot-role` markers); `many` roles are arrays, `one` roles scalars; bleed only on
BLEED_CAPABLE variants and alone on its page; kit-front hero only from
hero-stat/hero-spotlight/hero-band; `grow: true` and the recorded `brief` are this package's two
plan extensions (compose.mjs ignores unknown top-level keys).

## Gotchas that cost real time

- **An extension is a claim, not a fact.** A `.txt`/`.md` whose content parses as JSON is read as
  JSON (`parsePlain`), and a Salesforce-shaped record is recognised by its own `attributes: {type,url}`
  marker and distilled through `normalize.mjs` (`intake/text/distil.ts`) before anything reads it.
  Mining a CRM export as prose is how a brochure's property name became `"attributes": {`.
- **`plausibleIdentity` gates what may become a property's name.** It tests the SHAPE of the whole
  string, not forbidden characters — `The Offices at Clearfork (Building B)` passes, `Name__c` and
  `"attributes": {` do not. Rejecting every candidate leaves the record nameless, which the gate then
  fails with the field named: an honest failure beats a nonsense cover.
- **`placeableContacts` is ONE definition, used twice.** The flow's contact section and the kit-front
  cover strip both ask it. When the predicate was duplicated, fixing the flow's copy changed nothing
  on a kit-front cover — which is every brochure. A contact is placeable when it has a NAME; requiring
  a phone or an email silently dropped a record's only listing representative.
- `reflow` only stamps `grow` on a **media-bearing** section. Growing a table makes its box fill the
  page with the content still at the top: a visible 54% under-fill becomes an invisible one.
- A brief must not commit to more than the catalog can show (`maxFactCapacity()`), or the audit
  reports a missing field that no artifact could ever have contained.
- `validate_artifact` re-measures geometry on EVERY audit. A cached `sections.json` describes the
  artifact before the last repair round.
- `resolveDataDir`'s fuzzy walk skips `uploads/` — a dropped run directory holds a `property.json`
  too, and including it makes every hint ambiguous the moment anyone uses the UI.
- The two OpenAI model gotchas are encoded in `config.ts`: leave `LLM_EFFORT` unset for
  `gpt-5.4-mini` (one effort only), and `gpt-5.6-luna` needs the Responses API for any effort above
  `none` because it refuses tools + reasoning on chat completions.
- **A vision call takes `role: "vision"`.** `makeModel()` with no role resolves to the MECHANICAL
  default, so the candidates judge and `facets --llm` were reading rendered page images with the small
  model, and neither called `recordVisionCall()` — `usage.visionCalls` read 0 on runs that made the
  most expensive call in the package.
- **`pnpm-workspace.yaml` carries both build-allowlist keys.** pnpm 10 reads
  `onlyBuiltDependencies`, pnpm 11 replaced it with `allowBuilds` and ignores the old one. With only
  the pnpm 10 form, an install under pnpm 11 skips `better-sqlite3`'s native addon and
  `makeCheckpointer()` degrades to `MemorySaver` — logged at `warn`, so not silent, but no run is
  resumable. If resume is not working, check that first.
- **A triage call is sized to the 100-file ceiling, not the happy case.** One entry per file at
  ~60 output tokens each overruns the default 4096, the structured parse throws, and the whole pile
  falls back to heuristic routing — the model tier going quiet exactly where it was needed.

## Testing

Four layers, all keyless (`docs/plan-agent-v2.md` § Testing):

1. **Recorded model responses.** Every LLM node's model call is an injected seam, tested with frozen
   responses: `interpret.test.ts`, `intake/intake.test.ts`, `brief/brief.test.ts`, `repair/repair.test.ts`.
2. **A golden canonical record.** `fixtures/pile/` (markdown, CSV, a real PDF, a .docx, two images, a
   file that lies about being a PDF, an archive) → `fixtures/pile.golden.json`, asserted field for
   field. Accepting a change is a deliberate `--write` in the same commit.
3. **The validator's own suite.** Hand-built broken artifacts, one per finding kind, plus the
   legitimate lookalikes that must NOT fire (`validate/audit.test.ts`).
4. **`smoke` and `smoke:graph` as integration gates**, plus `pnpm determinism`.

`src/runtime-contract.test.ts` pins the eight LangGraph behaviours this design leans on. If a version
bump breaks one, it breaks a test rather than a run. Every case there is a behaviour that fails
SILENTLY — which is the bar for adding another one.
