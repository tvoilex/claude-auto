// LLM-free smoke test: drives the pipeline core directly (no judge, no API key) to prove
// the spawns, the planner, packing, repair, and reflow end to end.
//   smoke [data] [ds]   → defaults to the first mock-data record × the first design system
import { existsSync, readdirSync, statSync } from "node:fs";
import { join } from "node:path";
import { DS_OUTPUT_DIR, REPO_ROOT, assertScriptsPresent, dataPresent } from "./config";
import { runSmartPipeline } from "./pipeline";

assertScriptsPresent();
const present = dataPresent();
if (!present.calibration) console.log("⚠ data/calibration.json missing — packing degrades to heuristic weights (run: pnpm calibrate)");
if (!present.facets) console.log("⚠ data/facets.json missing — cohesion scoring disabled (run: pnpm facets)");

/** Discover the defaults instead of hard-coding a record name: a checked-in default that names a
 * folder the repo does not have turns the integration gate into a false alarm. */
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
  console.error(
    `✗ nothing to smoke: ${!data ? "no mock-data/<record>/property.json found" : ""}${!data && !ds ? " and " : ""}${!ds ? "no design-systems/<brand>/_ds_manifest.json found" : ""}`,
  );
  process.exit(2);
}
const label = (p: string) => (existsSync(p) && statSync(p).isDirectory() ? p.replace(`${REPO_ROOT}/`, "") : p);
console.log(`smoke: composing "${label(data)}" × "${label(ds)}" with the smart pipeline …`);

const result = await runSmartPipeline({ data, ds });
const { report, planReport, ...rest } = result;
console.log(
  JSON.stringify(
    { ...rest, planReport: planReport ? { seed: planReport.seed, dataCoverage: planReport.dataCoverage, theme: planReport.theme.note } : null },
    null,
    2,
  ),
);
console.log("--- report tail ---");
console.log(report.split("\n").slice(-30).join("\n"));
process.exitCode = result.ok && result.pass ? 0 : 1;
