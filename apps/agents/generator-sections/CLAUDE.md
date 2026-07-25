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

**Section-appropriateness is derived, never tabled.** Two mechanical sources: where the planner put
this target's other values in THIS plan (needs two, since a lone misplacement would otherwise vouch
for itself), and the catalog's slot-role names matched against the record's field names.

**plan.json contract**: content pre-trimmed to the chosen variant's real capacity (counted from
`data-slot-role` markers); `many` roles are arrays, `one` roles scalars; bleed only on
BLEED_CAPABLE variants and alone on its page; kit-front hero only from
hero-stat/hero-spotlight/hero-band; `grow: true` and the recorded `brief` are this package's two
plan extensions (compose.mjs ignores unknown top-level keys).

## Gotchas that cost real time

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

`src/runtime-contract.test.ts` pins the six LangGraph behaviours this design leans on. If a version
bump breaks one, it breaks a test rather than a run.
