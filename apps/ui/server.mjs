// The front door: drop files, pick a design system, press Run, watch it compose.
//
// node:http and nothing else — no framework, no build step, no dependencies beyond Node's
// builtins. It is deliberately small because it is a local dev surface, not a product:
// one page, six endpoints, and a child process per run.
//
//   GET  /                          the page
//   GET  /api/env                   design systems, kinds, ceilings, intake readiness
//   POST /api/runs                  open a run  → { runId }
//   PUT  /api/runs/:id/files        ONE dropped file (name in x-filename, raw body)
//   POST /api/runs/:id/compose      start the run → 202, progress arrives over SSE
//   GET  /api/runs/:id/events       SSE: {type:"log"|"done"|"error"}
//   GET  /api/runs/:id/state        replay for a reloaded tab
//   GET  /files/<repo-relative>     the artifact + its media, for the iframe/PNG preview
//
// Uploads land in uploads/<runId>/ — which IS the directory intake scans, so "where do
// uploads arrive" needs no separate ingestion concept. Output stays in artifacts/.
import { spawn } from "node:child_process";
import { createReadStream, existsSync, mkdirSync, readFileSync, readdirSync, statSync, writeFileSync } from "node:fs";
import { createServer } from "node:http";
import { basename, dirname, extname, join, relative, resolve, sep } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const HERE = dirname(fileURLToPath(import.meta.url));
const REPO_ROOT = resolve(HERE, "../.."); // apps/ui -> apps -> repo root
const AGENT_DIR = join(REPO_ROOT, "apps/agents/generator-sections");
const UPLOADS_DIR = join(REPO_ROOT, "uploads");
const ARTIFACTS_DIR = join(REPO_ROOT, "artifacts");
const DS_DIR = join(REPO_ROOT, "design-systems");
const LIMITS = JSON.parse(readFileSync(join(AGENT_DIR, "intake-limits.json"), "utf8"));
const PORT = Number(process.env.UI_PORT ?? 4321);

const KINDS = ["brochure", "flyer", "onepager", "leavebehind"];

// ---------------------------------------------------------------- filename sanitization
// The filename comes from the client, so it is hostile until proven otherwise. Three layers,
// because any one of them alone has a known bypass:
//   1. REJECT anything that isn't a bare leaf name — a separator (either slash, since Windows
//      clients send "\"), a drive letter, or a leading dot. Sanitizing those into a harmless
//      name instead would mean "../../.ssh/authorized_keys" quietly lands as
//      "authorized_keys": contained, but the caller is never told its filename was rewritten.
//      A client that sends a path is buggy or hostile; either way it deserves a 400.
//   2. a strict charset for what's left — control bytes, NULs and unicode direction overrides
//      are stripped (normalizing an otherwise legitimate name, not hiding a path).
//   3. resolve-then-contain — the final path is resolved and asserted to still sit inside the
//      run's own upload directory. This is the layer that has to hold if 1 and 2 have a hole.
function safeName(raw) {
  const decoded = (() => {
    try {
      return decodeURIComponent(String(raw ?? ""));
    } catch {
      return String(raw ?? "");
    }
  })();
  if (/[/\\]/.test(decoded)) return null; // a path, not a filename
  if (/^[A-Za-z]:/.test(decoded)) return null; // "C:evil"
  if (decoded.trimStart().startsWith(".")) return null; // dotfiles and "..", ".."-prefixed
  const leaf = basename(decoded);
  const cleaned = leaf
    // Control bytes and the unicode bidi overrides first: a NUL can truncate a path
    // inside a syscall, and "invoice\u202Egnp.exe" renders as something else entirely.
    .replace(/[\u0000-\u001f\u007f-\u009f\u200b-\u200f\u202a-\u202e\u2066-\u2069]/g, "")
    .replace(/[^A-Za-z0-9._ -]/g, "_")
    .replace(/^[.\s]+/, "")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 180);
  if (!cleaned || cleaned === "." || cleaned === "..") return null;
  return cleaned;
}

/** Resolve `name` under `dir` and prove it stayed there. Returns null when it escaped. */
function containedPath(dir, name) {
  const base = resolve(dir);
  const full = resolve(base, name);
  if (full !== base && !full.startsWith(base + sep)) return null;
  return full;
}

const extOf = (name) => extname(name).replace(/^\./, "").toLowerCase();
const isImage = (name) => LIMITS.imageExtensions.includes(extOf(name));
const isText = (name) => LIMITS.textExtensions.includes(extOf(name));

// ---------------------------------------------------------------------------- run registry
/** @type {Map<string, {id:string, dir:string, files:{name:string,bytes:number,placedAs:string,note:string|null}[], bytes:number, log:string[], result:unknown, error:string|null, status:string, clients:Set<import("node:http").ServerResponse>}>} */
const runs = new Map();

let runCounter = 0;
function newRunId() {
  // Readable and monotonic; no dependency on a uuid package. The counter disambiguates two
  // runs opened inside the same second.
  const [date, time] = new Date().toISOString().split("T");
  runCounter += 1;
  return `run-${date.replace(/-/g, "")}-${time.slice(0, 8).replace(/:/g, "")}-${String(runCounter).padStart(2, "0")}`;
}

function openRun() {
  const id = newRunId();
  const dir = join(UPLOADS_DIR, id);
  mkdirSync(dir, { recursive: true });
  const run = {
    id,
    dir,
    files: [],
    bytes: 0,
    log: [],
    result: null,
    error: null,
    status: "open",
    clients: new Set(),
    // The lifetime view's data: one span per node/worker, plus the markers worth a pin on the axis.
    spans: [],
    marks: [],
    openSpans: new Map(),
    openStages: new Map(),
    t0: null,
  };
  runs.set(id, run);
  return run;
}

function push(run, event) {
  if (event.type === "log") run.log.push(event.line);
  const frame = `data: ${JSON.stringify(event)}\n\n`;
  for (const client of run.clients) {
    try {
      client.write(frame);
    } catch {
      run.clients.delete(client);
    }
  }
}

// ------------------------------------------------------------------- the agent lifetime feed
// One record per node entry and exit arrives on fd 3 while the run happens (see the agent's
// event-channel.ts). Pairing them by spanId is the whole trick: sixteen image workers fan out at
// once, and only the id says which exit closed which entry.
//
// Assembled HERE rather than in the page, for one reason: a tab that opens late, or reloads
// mid-run, must see the same timeline as one that watched from the start.

/** Which track a node belongs on. Order is the order the phases actually happen. */
const PHASES = [
  ["interpret", /^interpret$/],
  ["intake", /^(intake|scan|triage|reconcile|persist_dossier)$/],
  ["text lane", /^text-(worker|lane|fold)$/],
  ["image lane", /^image-(worker|lane|fold)$/],
  ["content", /^select_content$/],
  ["compose", /^compose$/],
  ["pipeline", /^(normalize|context|plan|verify|quality|reflow|pngs|repair \d+|candidates)$/],
  ["validate", /^(validate|repair|finalize)$/],
  ["report", /^report$/],
];
const phaseOf = (node) => PHASES.find(([, pattern]) => pattern.test(node ?? ""))?.[0] ?? "run";

/** A worker's outcome, from the exit event alone. */
function outcomeOf(record) {
  if (record.code) return "skipped";
  if (record.level === "error") return "error";
  if (record.level === "warn" || record.partial) return "partial";
  return "ok";
}

function ingestEvent(run, record) {
  const at = Date.parse(record.ts ?? "");
  const ms = Number.isFinite(at) ? at : Date.now();
  if (run.t0 == null) run.t0 = ms;
  const offset = Math.max(0, ms - run.t0);

  if (record.event === "node.enter" && record.spanId) {
    const span = {
      id: record.spanId,
      node: record.node ?? "node",
      phase: phaseOf(record.node),
      label: record.sourceId ? basename(record.sourceId) : (record.node ?? "node"),
      sourceId: record.sourceId ?? null,
      startMs: offset,
      endMs: null,
      durationMs: null,
      outcome: null,
      detail: null,
    };
    run.spans.push(span);
    run.openSpans.set(span.id, span);
    push(run, { type: "span", span });
    return;
  }

  if (record.event === "stage.enter") {
    const span = {
      id: `g${run.spans.length + 1}`,
      node: record.node ?? "stage",
      phase: record.group === "compose" ? "pipeline" : phaseOf(record.node),
      label: record.node ?? "stage",
      sourceId: null,
      startMs: typeof record.startedAtMs === "number" ? Math.max(0, record.startedAtMs - run.t0) : offset,
      endMs: null,
      durationMs: null,
      outcome: null,
      detail: null,
    };
    run.spans.push(span);
    run.openStages.set(span.node, span);
    push(run, { type: "span", span });
    return;
  }

  // The completion. If the stage announced its start, this closes THAT bar rather than drawing a
  // second one beside it.
  if (record.event === "stage.exit" && run.openStages.has(record.node)) {
    const span = run.openStages.get(record.node);
    run.openStages.delete(record.node);
    if (typeof record.startedAtMs === "number") span.startMs = Math.max(0, record.startedAtMs - run.t0);
    // Both ends from real timestamps. Adding a duration rounded to hundredths of a second to the start
    // pushed the end a few milliseconds past where the stage really finished — past the moment the NEXT
    // stage began — and the sweep then counted two sequential scripts as two concurrent agents.
    span.endMs = Math.max(span.startMs, offset);
    span.durationMs = span.endMs - span.startMs;
    span.outcome = outcomeOf(record);
    span.detail = typeof record.message === "string" ? record.message : null;
    push(run, { type: "span", span });
    return;
  }

  // A stage that never announced a start — the in-process ones, measured after the fact. Its span is
  // still exact: it began when it says it began.
  //
  // Deliberately narrow to `stage.exit`. `pipeline.done` reports the duration of the whole pipeline,
  // and drawing it as well would put a bar on top of the eight bars inside it: agent time counted
  // twice and a peak concurrency of 2 for work that is strictly sequential.
  if (record.event === "stage.exit" && !record.spanId && typeof record.durationMs === "number") {
    const span = {
      id: `d${run.spans.length + 1}`,
      node: record.node ?? "stage",
      phase: record.group === "compose" ? "pipeline" : phaseOf(record.node),
      label: record.node ?? "stage",
      sourceId: null,
      // The stage reports when it began, so the bar is exact rather than back-computed from a
      // rounded duration — which is what made two sequential stages overlap by a millisecond.
      startMs: typeof record.startedAtMs === "number" ? Math.max(0, record.startedAtMs - run.t0) : Math.max(0, offset - record.durationMs),
      endMs: offset,
      // Derived from the two ends, so the bar's length and its label can never disagree.
      durationMs: typeof record.startedAtMs === "number" ? Math.max(0, offset - (record.startedAtMs - run.t0)) : record.durationMs,
      outcome: outcomeOf(record),
      detail: typeof record.message === "string" ? record.message : null,
    };
    run.spans.push(span);
    push(run, { type: "span", span });
    return;
  }

  if (record.spanId && run.openSpans.has(record.spanId)) {
    const span = run.openSpans.get(record.spanId);
    run.openSpans.delete(record.spanId);
    span.endMs = offset;
    span.durationMs = typeof record.durationMs === "number" ? record.durationMs : offset - span.startMs;
    span.outcome = outcomeOf(record);
    span.detail = typeof record.message === "string" ? record.message : null;
    push(run, { type: "span", span });
    return;
  }

  // Not a span: a warning, a skip, a retry, a trace id. Worth a pin on the axis — this is where
  // "one worker died and was retried twice" becomes visible instead of buried in the log.
  if (record.level === "warn" || record.level === "error" || record.event === "usage") {
    const mark = {
      atMs: offset,
      level: record.level ?? "info",
      node: record.node ?? null,
      text: String(record.message ?? record.event).slice(0, 240),
    };
    run.marks.push(mark);
    push(run, { type: "mark", mark });
  }
}

/** Split the fd-3 pipe into whole JSON lines. A record can arrive in pieces. */
function readEventChannel(run, stream) {
  let buffer = "";
  stream.setEncoding("utf8");
  stream.on("data", (chunk) => {
    buffer += chunk;
    const lines = buffer.split("\n");
    buffer = lines.pop() ?? "";
    for (const line of lines) {
      if (!line.trim()) continue;
      try {
        ingestEvent(run, JSON.parse(line));
      } catch {
        /* a truncated or non-JSON line is not worth failing a run over */
      }
    }
  });
  stream.on("error", () => {
    /* the channel closing is normal at end of run */
  });
}

/** Wall clock, summed agent time, peak concurrency — computed from the spans, never guessed. */
function timelineStats(spans) {
  const done = spans.filter((s) => s.endMs != null);
  if (!spans.length) return { wallMs: 0, agentMs: 0, peakConcurrency: 0, spans: 0 };
  const wallMs = Math.max(...spans.map((s) => s.endMs ?? s.startMs));
  const agentMs = done.reduce((sum, s) => sum + (s.durationMs ?? 0), 0);
  // A sweep over start/end edges: +1 on a start, -1 on an end, and the running max is the real
  // concurrency the fan-out reached — which is the one number a lifetime chart exists to show.
  const edges = done.flatMap((s) => [
    { at: s.startMs, delta: 1 },
    { at: s.endMs, delta: -1 },
  ]);
  edges.sort((a, b) => a.at - b.at || a.delta - b.delta);
  let live = 0;
  let peak = 0;
  for (const edge of edges) {
    live += edge.delta;
    peak = Math.max(peak, live);
  }
  return { wallMs, agentMs, peakConcurrency: peak, spans: spans.length };
}

// ------------------------------------------------------------------------ design systems
function listDesignSystems() {
  if (!existsSync(DS_DIR)) return [];
  return readdirSync(DS_DIR, { withFileTypes: true })
    .filter((e) => e.isDirectory() && existsSync(join(DS_DIR, e.name, "_ds_manifest.json")))
    .map((e) => {
      let brand = e.name;
      try {
        const manifest = JSON.parse(readFileSync(join(DS_DIR, e.name, "_ds_manifest.json"), "utf8"));
        brand = manifest.brand || manifest.name || e.name;
      } catch {
        /* a malformed manifest still names a usable folder */
      }
      return { dir: e.name, brand, hasKit: existsSync(join(DS_DIR, e.name, "ui_kits/brochure")) };
    })
    .sort((a, b) => a.brand.localeCompare(b.brand));
}

// -------------------------------------------------------------- what can this drop compose?
// Three ways in, in order of how much the agent has to infer:
//   • a canonical data.json is already our format — nothing to guess;
//   • a raw property.json is mock-data's shape, which normalize.mjs owns and has always owned;
//   • anything else goes through intake, which reads the pile into a record.
// A drop with nothing readable in it says so, rather than failing three stages later.
function composability(run) {
  const names = run.files.map((f) => f.placedAs);
  if (!names.length) return { ok: false, reason: "nothing dropped yet" };
  for (const name of names) {
    if (extOf(name) !== "json") continue;
    try {
      const parsed = JSON.parse(readFileSync(join(run.dir, name), "utf8"));
      if (parsed && typeof parsed === "object" && parsed.property && parsed.property.name) {
        return { ok: true, mode: `canonical data.json (${basename(name)})`, dataPath: join(run.dir, name) };
      }
    } catch {
      /* not JSON we can read — keep looking */
    }
  }
  if (names.some((n) => basename(n) === "property.json")) return { ok: true, mode: "raw property.json" };

  const readable = run.files.filter((f) => isText(f.placedAs) || isImage(f.placedAs));
  if (!readable.length) {
    return {
      ok: false,
      reason: `nothing here is a format v1 reads (${run.files.map((f) => f.name).join(", ")}) — see the accepted list under the drop zone`,
    };
  }
  const images = readable.filter((f) => isImage(f.placedAs)).length;
  return {
    ok: true,
    mode: `intake — ${readable.length - images} document(s)${images ? ` + ${images} image(s)` : ""}`,
  };
}

// --------------------------------------------------------------------------------- compose
function startCompose(run, body) {
  const check = composability(run);
  if (!check.ok) return { code: 409, payload: { error: check.reason } };
  const ds = String(body.ds ?? "").trim();
  if (!ds) return { code: 400, payload: { error: "ds is required — pick a design system" } };
  const dsPath = containedPath(DS_DIR, safeName(ds) ?? "");
  if (!dsPath || !existsSync(join(dsPath, "_ds_manifest.json"))) {
    return { code: 400, payload: { error: `unknown design system: ${ds}` } };
  }
  const kind = KINDS.includes(body.kind) ? body.kind : "brochure";

  const input = {
    runId: run.id,
    data: check.dataPath ?? run.dir,
    ds: dsPath,
    kind,
    out: join(ARTIFACTS_DIR, run.id),
    ...(Number.isInteger(body.seed) ? { seed: body.seed } : {}),
  };

  run.status = "running";
  run.result = null;
  run.error = null;
  run.spans = [];
  run.marks = [];
  run.openSpans = new Map();
  run.openStages = new Map();
  run.t0 = null;
  push(run, { type: "log", line: `▶ compose: ${check.mode} × ${basename(dsPath)} (${kind})` });
  push(run, { type: "reset" });

  // The GRAPH, not just the pipeline: interpret (short-circuited — we already know the
  // arguments) → compose → validate → bounded repair → report. Progress arrives on stderr.
  // fd 3 is the structured event channel — the same records that land in agent.jsonl, live. Without
  // it the timeline would have to be parsed back out of human log lines, which is guesswork dressed
  // up as data: "[image-worker] image-worker…" says nothing about which file it is reading.
  const child = spawn(process.execPath, ["--import", "tsx", join(AGENT_DIR, "src/run-graph.ts"), JSON.stringify(input)], {
    cwd: AGENT_DIR,
    env: { ...process.env, CHROME: process.env.CHROME ?? join(REPO_ROOT, "tools/chrome") },
    stdio: ["ignore", "pipe", "pipe", "pipe"],
  });
  if (child.stdio[3]) readEventChannel(run, child.stdio[3]);

  let stdout = "";
  child.stdout.on("data", (chunk) => {
    stdout += chunk;
  });
  // Every progress line the pipeline emits arrives here (run-once wires onLog → stderr), so
  // the SSE log is the same story the CLI prints, live.
  let stderrTail = "";
  child.stderr.on("data", (chunk) => {
    stderrTail = (stderrTail + chunk).slice(-64_000);
    const parts = String(chunk).split("\n");
    for (const line of parts) if (line.trim()) push(run, { type: "log", line: line.trimEnd() });
  });
  child.on("error", (err) => {
    run.status = "error";
    run.error = `failed to spawn the pipeline: ${err.message}`;
    push(run, { type: "error", error: run.error });
  });
  child.on("close", (code) => {
    let report = null;
    try {
      report = JSON.parse(stdout);
    } catch {
      /* no parseable report — fall through to the error path */
    }
    if (!report || !report.status) {
      run.status = "error";
      run.error = `the run produced no report (exit ${code})`;
      push(run, { type: "error", error: run.error, stderrTail: stderrTail.slice(-4000) });
      return;
    }
    // A span still open when the child exits never closed: the worker died, or the run was killed.
    // Marking it rather than dropping it is the point — an unfinished bar is the visible version of
    // "one of forty files went missing".
    for (const span of [...run.openSpans.values(), ...run.openStages.values()]) {
      span.outcome = "abandoned";
      span.endMs = Math.max(span.startMs, run.t0 == null ? span.startMs : Date.now() - run.t0);
      span.durationMs = span.endMs - span.startMs;
      push(run, { type: "span", span });
    }
    run.openSpans.clear();
    run.openStages.clear();
    run.status = report.status;
    run.result = summarizeReport(report, run.id);
    run.result.timeline = timelineStats(run.spans);
    push(run, { type: "done", status: run.status, result: run.result });
  });

  return { code: 202, payload: { status: "started", mode: check.mode, out: relative(REPO_ROOT, input.out) } };
}

/** Trim the ComposeReport to what the page renders, with repo-relative preview paths. */
function summarizeReport(report, runId) {
  const dir = report.artifact?.dir ?? join(ARTIFACTS_DIR, runId);
  const rel = (p) => (p ? relative(REPO_ROOT, p).split(sep).join("/") : null);
  let previews = (report.artifact?.previews ?? []).map(rel);
  if (!previews.length) {
    try {
      previews = readdirSync(dir)
        .filter((f) => /^check-p\d+\.png$/.test(f))
        .sort((a, b) => Number(a.match(/\d+/)[0]) - Number(b.match(/\d+/)[0]))
        .map((f) => rel(join(dir, f)));
    } catch {
      /* the run may have died before rendering */
    }
  }
  return {
    status: report.status,
    pass: report.status === "pass",
    ok: report.status !== "error",
    summary: report.summary ?? null,
    error: report.error ?? null,
    question: report.question ?? null,
    artifactDir: rel(dir),
    html: rel(report.artifact?.html),
    previews,
    pipeline: report.timing ? { totalSeconds: report.timing.totalSeconds, note: null, stages: [] } : null,
    dataCoverage: report.dataCoverage ?? null,
    theme: report.theme?.note ?? null,
    reflow: report.reflow ?? null,
    validation: report.validation ?? null,
    warnings: report.warnings ?? [],
    dataNotes: report.dataNotes ?? [],
    skipped: report.sections?.skipped ?? [],
    assumptions: report.assumptions ?? [],
    traceId: report.traceId ?? null,
    runLog: rel(report.runLog),
  };
}

// -------------------------------------------------------------------------- static serving
// The artifact references its media by relative path, which legitimately climbs out of
// artifacts/<run>/ (into mock-data/ or uploads/). So the preview is served from the repo root
// with a containment check plus an extension allowlist — a browsable repo, not a file server:
// no .env, no .git, no source.
const SERVABLE = new Set(["html", "png", "jpg", "jpeg", "webp", "svg", "css", "json", "woff", "woff2", "ico", "gif", "avif"]);
const MIME = {
  html: "text/html; charset=utf-8",
  css: "text/css; charset=utf-8",
  json: "application/json; charset=utf-8",
  png: "image/png",
  jpg: "image/jpeg",
  jpeg: "image/jpeg",
  webp: "image/webp",
  avif: "image/avif",
  gif: "image/gif",
  svg: "image/svg+xml",
  ico: "image/x-icon",
  woff: "font/woff",
  woff2: "font/woff2",
};

function serveRepoFile(res, relPath) {
  let decoded;
  try {
    decoded = decodeURIComponent(relPath);
  } catch {
    return send(res, 400, { error: "bad path encoding" });
  }
  const full = containedPath(REPO_ROOT, decoded);
  if (!full) return send(res, 403, { error: "outside the repository" });
  if (/(^|\/)(\.git|node_modules|\.env)(\/|$)/.test(relative(REPO_ROOT, full).split(sep).join("/"))) {
    return send(res, 403, { error: "not servable" });
  }
  const ext = extOf(full);
  if (!SERVABLE.has(ext)) return send(res, 403, { error: `not a servable file type: .${ext}` });
  if (!existsSync(full) || !statSync(full).isFile()) return send(res, 404, { error: "not found" });
  res.writeHead(200, { "content-type": MIME[ext] ?? "application/octet-stream", "cache-control": "no-store" });
  createReadStream(full).pipe(res);
}

// -------------------------------------------------------------------------------- plumbing
const send = (res, code, payload) => {
  const body = JSON.stringify(payload);
  res.writeHead(code, { "content-type": "application/json; charset=utf-8", "cache-control": "no-store" });
  res.end(body);
};

function readBody(req, limit) {
  return new Promise((resolvePromise, reject) => {
    const chunks = [];
    let size = 0;
    req.on("data", (chunk) => {
      size += chunk.length;
      if (size > limit) {
        reject(Object.assign(new Error(`body exceeds ${limit} bytes`), { tooLarge: true }));
        req.destroy();
        return;
      }
      chunks.push(chunk);
    });
    req.on("end", () => resolvePromise(Buffer.concat(chunks)));
    req.on("error", reject);
  });
}

const server = createServer(async (req, res) => {
  const url = new URL(req.url, `http://${req.headers.host ?? "localhost"}`);
  const path = url.pathname;

  try {
    if (req.method === "GET" && (path === "/" || path === "/index.html")) {
      const html = readFileSync(join(HERE, "index.html"));
      res.writeHead(200, { "content-type": "text/html; charset=utf-8", "cache-control": "no-store" });
      return res.end(html);
    }

    if (req.method === "GET" && path === "/api/env") {
      return send(res, 200, {
        designSystems: listDesignSystems(),
        kinds: KINDS,
        limits: {
          maxFileBytes: LIMITS.maxFileBytes,
          maxFilesPerRun: LIMITS.maxFilesPerRun,
          maxRunBytes: LIMITS.maxRunBytes,
          textExtensions: LIMITS.textExtensions,
          imageExtensions: LIMITS.imageExtensions,
        },
        intakeReady: true,
      });
    }

    if (req.method === "POST" && path === "/api/runs") {
      const run = openRun();
      return send(res, 201, { runId: run.id, uploadDir: relative(REPO_ROOT, run.dir) });
    }

    const fileMatch = path.match(/^\/api\/runs\/([^/]+)\/files$/);
    if (req.method === "PUT" && fileMatch) {
      const run = runs.get(fileMatch[1]);
      if (!run) return send(res, 404, { error: "unknown run" });
      const name = safeName(req.headers["x-filename"]);
      if (!name) return send(res, 400, { error: "x-filename is missing or unusable after sanitization" });
      if (run.files.length >= LIMITS.maxFilesPerRun) {
        return send(res, 413, { error: `this run already holds ${LIMITS.maxFilesPerRun} files — the per-run ceiling` });
      }
      let body;
      try {
        body = await readBody(req, LIMITS.maxFileBytes);
      } catch (err) {
        return send(res, 413, {
          error: err.tooLarge
            ? `${name} is over the ${Math.round(LIMITS.maxFileBytes / 1024 / 1024)}MB per-file ceiling`
            : `upload failed: ${err.message}`,
        });
      }
      if (run.bytes + body.length > LIMITS.maxRunBytes) {
        return send(res, 413, { error: `${name} would put this run over the ${Math.round(LIMITS.maxRunBytes / 1024 / 1024)}MB ceiling` });
      }
      // The SERVER decides the subdirectory, never the client: images go to images/ (the layout
      // normalize.mjs expects next to a property.json), everything else stays at the root.
      const placedAs = isImage(name) ? `images/${name}` : name;
      const dest = containedPath(run.dir, placedAs);
      if (!dest) return send(res, 400, { error: "refusing to write outside the run directory" });
      mkdirSync(dirname(dest), { recursive: true });
      writeFileSync(dest, body);
      const note = isImage(name) || isText(name) ? null : LIMITS.outOfScope[extOf(name)] ?? "unrecognized type — intake will skip it";
      run.files = run.files.filter((f) => f.placedAs !== placedAs);
      run.files.push({ name, bytes: body.length, placedAs, note });
      run.bytes += body.length;
      return send(res, 201, { name, bytes: body.length, placedAs, note, composable: composability(run) });
    }

    const composeMatch = path.match(/^\/api\/runs\/([^/]+)\/compose$/);
    if (req.method === "POST" && composeMatch) {
      const run = runs.get(composeMatch[1]);
      if (!run) return send(res, 404, { error: "unknown run" });
      if (run.status === "running") return send(res, 409, { error: "this run is already composing" });
      let body = {};
      try {
        const raw = await readBody(req, 64 * 1024);
        if (raw.length) body = JSON.parse(raw.toString("utf8"));
      } catch (err) {
        return send(res, 400, { error: `bad JSON body: ${err.message}` });
      }
      const { code, payload } = startCompose(run, body);
      return send(res, code, payload);
    }

    const eventsMatch = path.match(/^\/api\/runs\/([^/]+)\/events$/);
    if (req.method === "GET" && eventsMatch) {
      const run = runs.get(eventsMatch[1]);
      if (!run) return send(res, 404, { error: "unknown run" });
      res.writeHead(200, {
        "content-type": "text/event-stream",
        "cache-control": "no-store",
        connection: "keep-alive",
        "x-accel-buffering": "no",
      });
      res.write(": connected\n\n");
      for (const line of run.log) res.write(`data: ${JSON.stringify({ type: "log", line })}\n\n`);
      // The spans replay too, so a tab opened halfway through a 16-image run draws the whole
      // fan-out rather than only the workers that happened to start after it connected.
      for (const span of run.spans) res.write(`data: ${JSON.stringify({ type: "span", span })}\n\n`);
      for (const mark of run.marks) res.write(`data: ${JSON.stringify({ type: "mark", mark })}\n\n`);
      if (run.result) res.write(`data: ${JSON.stringify({ type: "done", status: run.status, result: run.result })}\n\n`);
      run.clients.add(res);
      const beat = setInterval(() => {
        try {
          res.write(": beat\n\n");
        } catch {
          clearInterval(beat);
        }
      }, 15_000);
      req.on("close", () => {
        clearInterval(beat);
        run.clients.delete(res);
      });
      return undefined;
    }

    const stateMatch = path.match(/^\/api\/runs\/([^/]+)\/state$/);
    if (req.method === "GET" && stateMatch) {
      const run = runs.get(stateMatch[1]);
      if (!run) return send(res, 404, { error: "unknown run" });
      return send(res, 200, {
        runId: run.id,
        status: run.status,
        files: run.files,
        bytes: run.bytes,
        composable: composability(run),
        log: run.log,
        spans: run.spans,
        marks: run.marks,
        timeline: timelineStats(run.spans),
        result: run.result,
        error: run.error,
      });
    }

    if (req.method === "GET" && path.startsWith("/files/")) {
      return serveRepoFile(res, path.slice("/files/".length));
    }

    return send(res, 404, { error: `no route for ${req.method} ${path}` });
  } catch (err) {
    return send(res, 500, { error: err instanceof Error ? err.message : String(err) });
  }
});

// Exported for the sanitizer's unit tests — the one piece of this server with a security
// contract worth pinning. Importing the module must therefore NOT start listening.
export { containedPath, safeName, ingestEvent, phaseOf, timelineStats };

const isMain = process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href;
if (isMain) start();

function start() {
mkdirSync(UPLOADS_DIR, { recursive: true });
server.listen(PORT, () => {
  const ds = listDesignSystems();
  console.log(`brochure front door → http://localhost:${PORT}`);
  console.log(`  uploads   ${relative(REPO_ROOT, UPLOADS_DIR)}/<runId>/   (what intake scans)`);
  console.log(`  artifacts ${relative(REPO_ROOT, ARTIFACTS_DIR)}/<runId>/`);
  console.log(`  design systems: ${ds.map((d) => d.dir).join(", ") || "(none found)"}`);
});
}
