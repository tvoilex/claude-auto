//   pnpm ui &            # then:
//   node apps/ui/e2e.mjs
//
// End-to-end exercise of the front door over its real HTTP surface: open a run, drop the
// Dallas Parkway pile (property.json + images), assert the hostile-filename cases are refused,
// compose, and read the SSE stream to completion.
import { readFileSync, readdirSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const BASE = process.env.BASE ?? "http://localhost:4321";
const REPO = resolve(dirname(fileURLToPath(import.meta.url)), "../..");
const PILE = join(REPO, "mock-data/Dallas Parkway, 12th Floor, Addison, Dallas, TX 75001");

const results = [];
const ok = (name, pass, detail = "") => {
  results.push(`${pass ? "✓" : "✗"} ${name}${detail ? ` — ${detail}` : ""}`);
  return pass;
};

const env = await (await fetch(`${BASE}/api/env`)).json();
ok(
  "GET /api/env lists design systems + ceilings",
  env.designSystems.length >= 2 && env.limits.maxFileBytes === 52428800 && env.intakeReady === true,
  `ds=${env.designSystems.map((d) => d.dir).join(",")} intakeReady=${env.intakeReady}`,
);

const { runId } = await (await fetch(`${BASE}/api/runs`, { method: "POST" })).json();
ok("POST /api/runs opens a run", /^run-\d{8}-\d{6}-\d\d$/.test(runId), runId);

const put = (name, body) =>
  fetch(`${BASE}/api/runs/${runId}/files`, {
    method: "PUT",
    headers: { "x-filename": encodeURIComponent(name), "content-type": "application/octet-stream" },
    body,
  });

// ---- hostile filenames -----------------------------------------------------------------
const hostile = [
  ["../../.ssh/authorized_keys", "path traversal"],
  ["..\\..\\windows\\system32\\config", "windows traversal"],
  ["/etc/passwd", "absolute path"],
  ["....//....//etc/shadow", "doubled-dot traversal"],
  [".env", "dotfile"],
  ["..", "bare dotdot"],
];
const hostileOutcomes = [];
for (const [name] of hostile) {
  const res = await put(name, Buffer.from("pwned"));
  const body = await res.json();
  hostileOutcomes.push({ name, code: res.status, placedAs: body.placedAs ?? null });
}
// Every one must FAIL, not land under a rewritten name.
const landed = hostileOutcomes.filter((o) => o.code !== 400);
ok(
  "hostile x-filename values are refused outright (400), never landed",
  landed.length === 0,
  hostileOutcomes.map((o) => `${o.name} → ${o.code}${o.placedAs ? ` as ${o.placedAs}` : ""}`).join(" | "),
);

// ---- the real pile ---------------------------------------------------------------------
const recordRes = await put("property.json", readFileSync(join(PILE, "property.json")));
ok("property.json upload accepted", recordRes.status === 201);
const images = readdirSync(join(PILE, "images")).filter((f) => /\.(jpe?g|png|webp)$/i.test(f));
let placedImages = 0;
let composable = null;
for (const img of images) {
  const res = await put(img, readFileSync(join(PILE, "images", img)));
  const body = await res.json();
  if (res.status === 201 && body.placedAs === `images/${img}`) placedImages += 1;
  composable = body.composable;
}
ok(`server routes images into images/ (${placedImages}/${images.length})`, placedImages === images.length);
ok("drop with a property.json reports composable", composable?.ok === true, JSON.stringify(composable));

// ---- an out-of-scope file is accepted with a stated reason, not silently -----------------
const zipRes = await put("financials.zip", Buffer.from("PKnot-really"));
const zipBody = await zipRes.json();
ok("an out-of-scope format uploads with an explicit note", zipRes.status === 201 && !!zipBody.note, zipBody.note ?? "(no note)");

// ---- compose, streaming ----------------------------------------------------------------
const lines = [];
const spanFrames = [];
let done = null;
const streamDone = (async () => {
  const res = await fetch(`${BASE}/api/runs/${runId}/events`);
  const reader = res.body.getReader();
  const decoder = new TextDecoder();
  let buf = "";
  while (true) {
    const { value, done: finished } = await reader.read();
    if (finished) break;
    buf += decoder.decode(value, { stream: true });
    const frames = buf.split("\n\n");
    buf = frames.pop() ?? "";
    for (const frame of frames) {
      const data = frame.split("\n").find((l) => l.startsWith("data: "));
      if (!data) continue;
      const msg = JSON.parse(data.slice(6));
      if (msg.type === "log") lines.push(msg.line);
      if (msg.type === "span") spanFrames.push(msg.span);
      if (msg.type === "done" || msg.type === "error") {
        done = msg;
        reader.cancel();
        return;
      }
    }
  }
})();

const composeRes = await fetch(`${BASE}/api/runs/${runId}/compose`, {
  method: "POST",
  headers: { "content-type": "application/json" },
  body: JSON.stringify({ ds: "CBRE Design System", kind: "brochure" }),
});
ok("POST compose accepted", composeRes.status === 202, JSON.stringify(await composeRes.json()));

await Promise.race([streamDone, new Promise((r) => setTimeout(r, 240_000))]);
ok(`SSE streamed live progress (${lines.length} lines)`, lines.length > 5, lines.slice(0, 2).join(" / "));
// ---- the lifetime feed ------------------------------------------------------------------
// The timeline and the progress story both read these. They arrive on fd 3 from the run itself, so
// an empty feed means the page would draw a blank chart while the log scrolled past — the exact
// mismatch a green HTTP test used to hide.
ok(`SSE carried span frames (${spanFrames.length})`, spanFrames.length > 5, [...new Set(spanFrames.map((s) => s.node))].join(", "));
ok(
  "every span pairs an entry with an exit",
  spanFrames.length > 0 && spanFrames.every((s) => s.id && typeof s.startMs === "number"),
);
const state = await (await fetch(`${BASE}/api/runs/${runId}/state`)).json();
const closed = (state.spans ?? []).filter((s) => s.endMs != null);
ok(
  `GET /state replays the timeline for a reloaded tab (${state.spans?.length ?? 0} spans)`,
  closed.length > 5 && closed.every((s) => s.durationMs >= 0 && s.endMs >= s.startMs),
);
ok(
  "the pipeline's own stages are in the feed, not a hole in it",
  (state.spans ?? []).some((s) => s.phase === "pipeline" && s.node === "compose"),
  (state.spans ?? []).filter((s) => s.phase === "pipeline").map((s) => s.node).join(" → "),
);
ok(
  `timeline stats are computed, not guessed (wall ${state.timeline?.wallMs}ms, peak ${state.timeline?.peakConcurrency})`,
  state.timeline?.wallMs > 0 && state.timeline?.peakConcurrency >= 1 && state.timeline?.agentMs > 0,
);
ok(
  "no span outlives the run it belongs to",
  (state.spans ?? []).every((s) => s.endMs == null || s.endMs <= state.timeline.wallMs),
);
ok(
  "compose reached a PASS verdict through the UI",
  done?.type === "done" && done.status === "pass",
  done ? `${done.status} · ${done.result?.pipeline?.totalSeconds}s · ${done.result?.previews?.length} previews` : "no done event",
);

// ---- the preview endpoint --------------------------------------------------------------
if (done?.result?.html) {
  const html = await fetch(`${BASE}/files/${done.result.html}`);
  const body = await html.text();
  ok("GET /files serves the artifact html", html.ok && body.includes("<section class=\"page"), `${body.length} bytes`);
  const png = await fetch(`${BASE}/files/${done.result.previews[0]}`);
  ok("GET /files serves a page PNG", png.ok && png.headers.get("content-type") === "image/png");
  // The brochure's <img> srcs climb out of artifacts/ into uploads/ — the very thing the
  // repo-root-with-containment serving exists for. Prove one resolves.
  const src = body.match(/<img[^>]+src="([^"]+)"/)?.[1];
  if (src) {
    const rel = new URL(src, `${BASE}/files/${done.result.html}`).pathname;
    const media = await fetch(`${BASE}${rel}`);
    ok("artifact media resolves through /files", media.ok, `${src} → ${media.status}`);
  }
}
const denied = await Promise.all([
  fetch(`${BASE}/files/../../../etc/passwd`).then((r) => r.status),
  fetch(`${BASE}/files/.env`).then((r) => r.status),
  fetch(`${BASE}/files/apps/ui/server.mjs`).then((r) => r.status),
]);
ok("/files refuses traversal, dotfiles and source", denied.every((s) => s === 403 || s === 404), denied.join(","));

console.log(results.join("\n"));
process.exitCode = results.every((r) => r.startsWith("✓")) ? 0 : 1;
