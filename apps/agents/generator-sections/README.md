# @composer/generator-sections

Drop a pile of files. Get a print-ready, brand-true HTML brochure — and a report that says what
landed, what did not, and what the agent guessed.

```
START → interpret → [intake → persist_dossier] → select_content → compose
                                                       ↓
                                    validate ⇄ repair → finalize → report → END
```

A deterministic backbone with LLM nodes at the decision points. The model decides what to compose
from, what the piece is about, how to repair it and how to describe it; **capacity scoring, page
packing and variant choice stay in code**, so the same inputs always produce the same artifact.

| Goal | Mechanism |
| --- | --- |
| Read anything | Two modality lanes fanning out per file: deterministic parsers for pdf/docx/xlsx/csv/txt/md/json, one vision call per image. Everything extracted is kept — typed where it fits, `extras` otherwise |
| Place a photo by what it shows | Images route on the vision lane's classification, not on their filenames: a floor plan called `hsjoah12673.png` lands in the Floor Plan section, and the report says whether that was seen or inferred |
| Fit all the data | Variants scored by real capacity vs content cardinality; availability/tenants rows split into "(continued)" sections instead of silent trims |
| No empty page space | Measured per-variant height models + exact DP page-breaking + a post-render reflow, then an audit for the contiguous holes a fill ratio cannot see |
| Say only what is true | Authored prose is confined to `copy.*` roles, and every number, date and name inside it must be in the record or follow from it |
| Prove it | A vision-free audit of the finished artifact: every committed field in a type-appropriate section, no clipping, no blank bands, no orphaned headings, no invented figures |

## Quick start

```bash
pnpm install                        # repo root
export CHROME="$PWD/tools/chrome"   # the quality gate and every measurement spawn Chrome

pnpm ui                             # → http://localhost:4321 — drop files, pick a brand, press Run
pnpm smoke                          # the deterministic pipeline, no API key
pnpm smoke:graph                    # the whole backbone, no API key
pnpm agent "smart CBRE brochure for the Dallas Parkway property"
```

**Everything above runs without an API key.** Every LLM node has a deterministic fallback, so a
keyless run exercises the real graph rather than a shortcut around it. A key makes the decisions
better — it does not make them possible.

Copy `.env.example` to `.env` for a key. Exit codes: 0 pass · 1 fail · 2 error · 3 needs_input.
Stdout carries exactly one JSON `ComposeReport`; progress streams on stderr; the durable record is
`artifacts/<run>/agent.jsonl`.

## What comes back

```jsonc
{
  "status": "pass",
  "summary": "…what was composed, the verdict, the one thing worth attention",
  "sections": { "included": ["hero", "facts", "availability"],
                "skipped": [{ "section": "map", "reason": "no pois in data", "enabledBy": "data.pois + a map image" }],
                "relocatedByDesign": [{ "section": "contact", "movedTo": "cover broker strip" }] },
  "dataCoverage": { "fullyPlaced": ["availability"], "split": [{ "section": "availability", "into": 2, "rows": 15 }],
                    "trimmed": [{ "section": "amenities", "shown": 6, "of": 13, "reason": "chip capacity" }] },
  "validation": { "pass": true, "score": 8.18, "fills": [0.91, 0.72, 0.93],
                  "thresholds": { "fillMin": 0.45, "fillMinSource": "quality_check.mjs FILL_MIN" },
                  "commitments": { "total": 24, "placed": 24, "misplaced": 0, "missing": 0 },
                  "findings": [{ "kind": "BLANK_RUN", "severity": "warn", "page": 4, "detail": "…", "fix": "grow-section" }] },
  "intake": { "sources": [{ "sourceId": "rent-roll.csv", "role": "rentroll", "lane": "text", "fragments": 8 }],
              "skipped": [{ "sourceId": "scan-of-flyer.pdf", "code": "CORRUPT", "reason": "…" }],
              "identity": { "name": "Westgate Commons", "flagged": [] } },
  "assumptions": [{ "about": "total available area", "chose": "37,120 SF", "rejected": [],
                    "because": "summed the 8 suite areas — no source stated a total" }],
  "brief": { "emphasis": ["availability"], "commitments": 24, "authoredLines": 2, "notes": ["…"] },
  "usage": { "tokens": 18432, "byNode": { "text-lane": 9100, "select_content": 6200 }, "visionCalls": 2, "costUsd": null },
  "repairs": ["round 1: rewrite summary copy.body (page 2) to drop the unsupported specific"],
  "artifact": { "dir": "…", "html": "…/brochure.html", "previews": ["…/check-p1.png"] },
  "traceId": "…", "runLog": "…/agent.jsonl"
}
```

The run **never pauses to ask a question.** Genuine ambiguity resolves to a best guess plus an
`Assumption` recording what was chosen, what was rejected and which sources disagreed.

## Scope, stated up front

In scope: `pdf`, `docx`, `xlsx`/`xlsm`, `csv`/`tsv`, `txt`/`md`, `json`, `jpg`/`png`/`webp`.

Out of scope, each skipped with a stated reason rather than silence: archives (no zip expansion),
`doc`/`xls` (pre-2007 binaries), `pptx`, `heic`, video, and scanned PDFs with no text layer (OCR is
a phase of its own). Ceilings: 50 MB per file, 100 files and 200 MB per run, 60 s per worker
attempt, 6 concurrent workers — all in `intake-limits.json`, which the UI reads too.

Zero usable data is a first-class outcome: the record fails the schema gate with a field name, the
run ends `ok:true, pass:false`, and the report says which sources were skipped and why.

## Checking it still works

```bash
pnpm typecheck
pnpm test                                                    # keyless
pnpm determinism                                             # same pile + seed → identical bytes
pnpm --filter @composer/generator-sections fixture:golden     # the committed pile reads the same
```

`fixtures/pile/` is the committed drop — a markdown summary, a rent roll, a one-page PDF, a .docx,
two photographs, a file that lies about being a PDF and an archive — and `fixtures/pile.golden.json`
is exactly what intake makes of it. A change to any reader shows up there as a diff; accepting it is
a deliberate `--write` in the same commit.

## Regenerating measurement data

```bash
pnpm --filter @composer/generator-sections calibrate   # per-variant height models (needs Chrome)
pnpm --filter @composer/generator-sections facets      # style tags; --llm refines from renders
```

Both record the catalog's sha256; a mismatch degrades planning gracefully and warns in the report.
After any edit under `library/`, run `pnpm catalog` first, then recalibrate.

## Where to read next

- `docs/plan-agent-v2.md` — the design, its reasoning, and an "As built" section on where the
  implementation departed from it.
- `CLAUDE.md` — the invariants and contracts to preserve when changing this package.
- `apps/ui/README.md` — the front door's HTTP surface and its two deliberate security choices.
