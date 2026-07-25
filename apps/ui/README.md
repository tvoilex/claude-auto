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
| `GET /api/runs/:id/events` | SSE `{type:"log"\|"done"\|"error"}`, replayed from the start for a reloaded tab |
| `GET /api/runs/:id/state` | the same state as a single JSON, for a fresh tab |
| `GET /files/<repo-relative>` | the artifact and its media, for the iframe and PNG strip |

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
node apps/ui/e2e.mjs                                   # HTTP level: upload, hostile names, SSE, compose, previews
SHOT_DIR=/tmp node apps/ui/e2e-browser.mjs             # browser level (needs playwright): real drop → artifact panel
```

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
