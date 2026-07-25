# apps/ui — the front door

The way files arrive, and the only interface for now. One page, one `node:http` server, no
framework, no build step, no dependencies beyond Node's builtins.

```bash
export CHROME="$PWD/tools/chrome"   # the quality gate spawns headless Chrome
pnpm ui                             # → http://localhost:4321   (UI_PORT overrides)
```

Drop files → pick a design system → **Run** → watch the live log → look at the composed
brochure and its per-page PNGs.

## Layout

```
uploads/<runId>/            what you dropped — and the directory intake scans
uploads/<runId>/images/     where the server files image drops (the layout normalize.mjs expects)
artifacts/<runId>/          brochure.html, plan.json, quality.json, check-p*.png
```

Both are gitignored. `uploads/` will want a retention sweep eventually; not yet.

## HTTP surface

| | |
| --- | --- |
| `GET /` | the page |
| `GET /api/env` | design systems, kinds, ceilings, whether intake is built |
| `POST /api/runs` | open a run → `{ runId }` |
| `PUT /api/runs/:id/files` | ONE file: name in `x-filename`, raw body (no multipart to get wrong) |
| `POST /api/runs/:id/compose` | start the run → 202; progress arrives over SSE |
| `GET /api/runs/:id/events` | SSE `{type:"log"\|"span"\|"mark"\|"reset"\|"done"\|"error"}`, replayed from the start for a reloaded tab |
| `GET /api/runs/:id/state` | the same state as a single JSON — including `spans`, `marks` and `timeline` — for a fresh tab |
| `GET /files/<repo-relative>` | the artifact and its media, for the iframe and PNG strip |

## What the page shows while it runs

Two views of the same events, for two different readers.

**The progress story** (always on screen during a run) — five stages in the words of someone who
dropped a pile: looking at your files → reading every one → building one record → composing the
pages → checking every fact. Each stage settles into a real number when it finishes (`7 sources
read`, `facts 11 · suites 15 · images 6`, `29 of 29 facts placed`). Every transition is caused by
something the run did: a worker closed, the record was written, the last page rendered. **Nothing
is on a timer.** A stage that animates while its work is dead is not decoration, it is a false
claim — and a stage whose work never happens says so (`not needed — your drop was already a
record`) instead of spinning.

**The Agents tab** — one bar per node and per per-file worker on a shared time axis, with the
concurrency ribbon above it. Click a phase to zoom to it: a six-worker fan-out that takes 20 ms
beside an 11-second pipeline is honest and invisible at full scale. Every length on screen is a
measured duration, so the numbers under it (wall clock, summed agent time, peak concurrency) are
computed from the spans rather than estimated.

## How the events get here

`run-graph.ts` writes one JSON record per line to **fd 3** — the same records that land in
`artifacts/<run>/agent.jsonl`, but live. The server pairs them by `spanId` (sixteen image workers
emit sixteen identical `image-worker…` lines; only the id says which exit closed which entry) and
pushes assembled spans over SSE.

Why a fourth stream: stdout must stay exactly one JSON report, stderr must stay readable by a human,
and the JSONL file only exists once the artifact directory does. When nobody opens fd 3 — every CLI
run — the first write fails with `EBADF` and the channel closes itself for good.

Pairing happens in the **server**, not the page, so a tab that opens halfway through a run draws the
same timeline as one that watched from the start.

## Two things that are deliberate, not incidental

**The client never supplies a path.** `x-filename` must be a bare leaf name: anything with a
separator, a drive letter or a leading dot is rejected with a 400 rather than sanitized into
something harmless. Silently renaming `../../.ssh/authorized_keys` to `authorized_keys` is
safe but dishonest — the caller never learns its filename was rewritten. The *server* decides
subdirectories (images go to `images/`), so traversal is structurally impossible rather than
filtered. Tested in `apps/agents/generator-sections/src/ui-filename.test.ts`.

**`/files` serves the repo root, contained.** A composed artifact references its media by
relative path, which legitimately climbs out of `artifacts/<run>/` into `uploads/` or
`mock-data/`. So previews resolve from the repo root with a containment check plus an
extension allowlist — `.git`, `node_modules`, `.env` and source files are refused.

## Checking it works

```bash
pnpm ui &
node apps/ui/e2e.mjs                                   # HTTP level: upload, hostile names, SSE, spans, compose, previews
SHOT_DIR=/tmp node apps/ui/e2e-browser.mjs             # browser level (needs playwright): real drop → artifact + timeline
PILE_DIR=/path/to/pile SHOT_DIR=/tmp node apps/ui/e2e-browser.mjs   # any drop — the default one skips intake
```

`PILE_DIR` matters for the timeline: the default pile carries a `property.json`, so it goes straight
to compose and its chart has no fan-out in it to look at.

The browser script exists because the HTTP one cannot catch UI-only faults — the first version
of the page passed every HTTP assertion while uploading nothing, because it handed a *live*
`FileList` to an async loop and then reset the input out from under it.

## What a drop can be

Three ways in, in order of how much has to be inferred:

1. a canonical `data.json` — already our format, nothing to guess;
2. a raw `property.json` — mock-data's shape, which `normalize.mjs` owns and always has;
3. anything else — documents and photographs, read by intake into a record.

A drop with nothing readable in it says so under the Run button, naming the files, rather than
failing three stages later. `GET /api/env` reports `intakeReady` so the page can tell you which
world it is in.
