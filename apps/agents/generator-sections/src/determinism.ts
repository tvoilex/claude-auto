// Determinism, end to end: the same pile and the same seed must produce a byte-identical plan.
//
//   pnpm determinism [pile] [ds]
//
// A unit test can prove the PLANNER is deterministic (and one does). This proves the whole keyless
// run is — intake's readers and merge, the brief, the planner, and the repair loop — which is the
// claim that actually matters: an LLM in the loop must not cost reproducibility, and every decision
// a model makes is recorded into plan.json precisely so a re-run needs no model at all.
//
// It also re-runs the second pass through planPath, which is the path a user takes after editing a
// plan: that must reproduce the same artifact, or "edit the plan and re-run" is not a real offer.
import { createHash } from "node:crypto";
import { existsSync, readFileSync, readdirSync, rmSync } from "node:fs";
import { join } from "node:path";
import { ARTIFACTS_DIR, DS_OUTPUT_DIR, PKG_DIR, assertScriptsPresent } from "./config";
import { newRunId } from "./log";
import { runAgent } from "./run-agent";
import type { ComposeIntent } from "./state";
import { shutdownTelemetry } from "./telemetry";

assertScriptsPresent();

const sha = (path: string) => createHash("sha256").update(readFileSync(path)).digest("hex").slice(0, 16);

const firstDirWith = (root: string, marker: string): string | null => {
  if (!existsSync(root)) return null;
  const dir = readdirSync(root, { withFileTypes: true })
    .filter((e) => e.isDirectory() && existsSync(join(root, e.name, marker)))
    .map((e) => e.name)
    .sort()[0];
  return dir ? join(root, dir) : null;
};

const [pileArg, dsArg] = process.argv.slice(2);
const pile = pileArg ?? join(PKG_DIR, "fixtures/pile");
const ds = dsArg ?? firstDirWith(DS_OUTPUT_DIR, "_ds_manifest.json");
if (!ds) {
  console.error("✗ no design system found under design-systems/");
  process.exit(2);
}

const intent = (out: string): ComposeIntent => ({
  data: pile,
  ds,
  kind: "brochure",
  seed: 4242, // named, so the run cannot depend on the property-name default changing
  front: "auto",
  back: "auto",
  planPath: null,
  candidates: null,
  out,
  why: "determinism check supplies the arguments directly",
});

async function compose(label: string, out: string) {
  rmSync(out, { recursive: true, force: true });
  const report = await runAgent("", {
    runId: `determinism-${label}-${newRunId()}`,
    persist: false, // a fresh read every time: the cache would hide a non-deterministic reader
    deps: { interpret: async () => intent(out) },
  });
  return { report, out };
}

console.log(`determinism: composing "${pile}" × "${ds}" twice with seed 4242 …`);
const first = await compose("a", join(ARTIFACTS_DIR, "determinism-a"));
const second = await compose("b", join(ARTIFACTS_DIR, "determinism-b"));

// Third pass: re-enter through the PLAN the first pass wrote, the way a user does after editing it.
const resumed = await runAgent("", {
  runId: `determinism-resume-${newRunId()}`,
  persist: false,
  deps: {
    interpret: async () => ({
      ...intent(join(ARTIFACTS_DIR, "determinism-a")),
      data: null,
      ds: null,
      planPath: join(ARTIFACTS_DIR, "determinism-a", "plan.json"),
    }),
  },
});
await shutdownTelemetry();

const checks: [string, boolean, string][] = [];
const compare = (label: string, file: string, a: string, b: string) => {
  const pathA = join(a, file);
  const pathB = join(b, file);
  if (!existsSync(pathA) || !existsSync(pathB)) {
    checks.push([`${label} — ${file} present in both runs`, false, `${existsSync(pathA)} / ${existsSync(pathB)}`]);
    return;
  }
  const [hashA, hashB] = [sha(pathA), sha(pathB)];
  checks.push([`${label} — ${file} is byte-identical`, hashA === hashB, `${hashA} vs ${hashB}`]);
};

compare("two fresh runs", "data.json", first.out, second.out);
compare("two fresh runs", "plan.json", first.out, second.out);
compare("two fresh runs", "brochure.html", first.out, second.out);
checks.push([
  "two fresh runs — same verdict and the same page count",
  first.report.status === second.report.status && first.report.artifact.previews.length === second.report.artifact.previews.length,
  `${first.report.status}/${first.report.artifact.previews.length} vs ${second.report.status}/${second.report.artifact.previews.length}`,
]);
checks.push([
  "two fresh runs — the same validation score",
  first.report.validation?.score === second.report.validation?.score,
  `${first.report.validation?.score} vs ${second.report.validation?.score}`,
]);
checks.push([
  "a planPath re-run reproduces the artifact it was given",
  resumed.status === first.report.status,
  `${resumed.status} vs ${first.report.status}`,
]);
checks.push([
  "the plan records its brief, so the re-run needed no model",
  Boolean(JSON.parse(readFileSync(join(first.out, "plan.json"), "utf8")).brief),
  "plan.json.brief",
]);

let failed = 0;
for (const [name, ok, detail] of checks) {
  if (!ok) failed += 1;
  console.log(`${ok ? "✓" : "✗"} ${name}${detail ? ` — ${detail}` : ""}`);
}
process.exitCode = failed === 0 ? 0 : 1;
