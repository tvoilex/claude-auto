// The GRAPH's integration gate, keyless. `smoke` proves the deterministic pipeline; this proves
// the backbone around it — interpret → compose → validate → bounded repair → report — with every
// decision node on its deterministic fallback, so it needs no API key and no network.
//
//   smoke:graph [data] [ds]
//
// It asserts the report is structurally complete rather than just "didn't throw": a run that
// silently loses its coverage numbers or its artifact paths is exactly the regression this
// catches, and both have happened during development.
import { existsSync, readdirSync, statSync } from "node:fs";
import { join } from "node:path";
import { DS_OUTPUT_DIR, REPO_ROOT, assertScriptsPresent } from "./config";
import { newRunId } from "./log";
import { runAgent } from "./run-agent";
import type { ComposeIntent } from "./state";
import { shutdownTelemetry } from "./telemetry";

assertScriptsPresent();

const firstDirWith = (root: string, marker: string): string | null => {
  if (!existsSync(root)) return null;
  const dir = readdirSync(root, { withFileTypes: true })
    .filter((e) => e.isDirectory() && existsSync(join(root, e.name, marker)))
    .map((e) => e.name)
    .sort()[0];
  return dir ? join(root, dir) : null;
};

const [dataArg, dsArg] = process.argv.slice(2);
const data = dataArg ?? firstDirWith(join(REPO_ROOT, "mock-data"), "property.json");
const ds = dsArg ?? firstDirWith(DS_OUTPUT_DIR, "_ds_manifest.json");
if (!data || !ds) {
  console.error("✗ nothing to smoke: need a mock-data/<record>/property.json and a design-systems/<brand>/_ds_manifest.json");
  process.exit(2);
}

const runId = newRunId();
const label = (p: string) => (existsSync(p) && statSync(p).isDirectory() ? p.replace(`${REPO_ROOT}/`, "") : p);
console.log(`smoke:graph — "${label(data)}" × "${label(ds)}" through the full backbone (run ${runId}) …`);

const intent: ComposeIntent = {
  data,
  ds,
  kind: "brochure",
  seed: null,
  front: "auto",
  back: "auto",
  planPath: null,
  candidates: null,
  out: null,
  why: "smoke:graph supplies the arguments directly",
};

const report = await runAgent("", {
  runId,
  onLog: (line) => console.error(`  ${line}`),
  deps: { interpret: async () => intent },
});
await shutdownTelemetry();

// ---- structural assertions ---------------------------------------------------------------
const checks: [string, boolean, string][] = [
  ["status is a verdict, not an error", report.status === "pass" || report.status === "fail", report.status],
  ["a summary a human reads first", report.summary.length > 40, `${report.summary.length} chars`],
  ["artifact paths present", Boolean(report.artifact.dir && report.artifact.html && report.artifact.plan), report.artifact.dir ?? "-"],
  ["page previews rendered", report.artifact.previews.length > 0, `${report.artifact.previews.length} png(s)`],
  ["timing against the budget", report.timing.totalSeconds != null && report.timing.budgetSeconds != null, `${report.timing.totalSeconds}s`],
  ["data coverage carried through", report.dataCoverage != null, JSON.stringify(report.dataCoverage?.split ?? [])],
  ["theme recorded", report.theme != null, report.theme?.note ?? "-"],
  ["sections listed", report.sections.included.length > 0, report.sections.included.join(",")],
  ["run log written next to the artifact", Boolean(report.runLog && existsSync(report.runLog)), report.runLog ?? "-"],
  [
    "validation ran vision-free",
    report.validation != null,
    report.validation
      ? `score ${report.validation.score} · ${report.validation.commitments.placed}/${report.validation.commitments.total} commitments placed · ${report.validation.findings.length} finding(s)`
      : "absent",
  ],
];

let failed = 0;
for (const [name, ok, detail] of checks) {
  if (!ok) failed += 1;
  console.log(`${ok ? "✓" : "✗"} ${name}${detail ? ` — ${detail}` : ""}`);
}
console.log(`\n${report.status.toUpperCase()} — ${report.summary}`);
process.exitCode = failed === 0 && report.status === "pass" ? 0 : 1;
