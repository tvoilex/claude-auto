// pnpm --filter @composer/generator-sections calibrate
// Renders every library variant at several content volumes (synthetic one-section-per-page
// docs on a tall page), measures natural heights via measure_sections.mjs, fits per-variant
// height models, and writes data/calibration.json (checked in).
import { mkdirSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { loadCatalog } from "../catalog";
import { CALIBRATE_TIMEOUT_MS, CALIBRATION_JSON, COMPOSE_MJS, DATA_DIR, MEASURE_SECTIONS_MJS, PKG_DIR, assertScriptsPresent } from "../config";
import { FOOT_PAD_PX, GAP_PX, PAD_Y_PX, PAGE_H_PX, PAGE_W_PX, USABLE_PX, USABLE_WITH_FOOT_PX } from "../geometry";
import { fitVariant } from "./fit";
import { buildBattery, type SampleDescriptor } from "./plans";
import { runNode } from "../spawn";

interface MeasureJson {
  pages: { n: number; sections: { type: string; variant: string; hPx: number }[] }[];
}

assertScriptsPresent();
const catalog = loadCatalog();
const docs = buildBattery(catalog);
const totalSamples = docs.reduce((a, d) => a + d.descriptors.length, 0);
console.log(`calibrating ${catalog.sections.length} types / ${catalog.sections.reduce((a, s) => a + s.variants.length, 0)} variants — ${totalSamples} samples in ${docs.length} doc(s)`);

const workDir = join(PKG_DIR, ".calibration-work");
rmSync(workDir, { recursive: true, force: true });
mkdirSync(workDir, { recursive: true });

const failures: string[] = [];
const t0 = Date.now();
for (let i = 0; i < docs.length; i++) {
  const doc = docs[i]!;
  const dir = join(workDir, `doc-${i + 1}`);
  mkdirSync(dir, { recursive: true });
  const planPath = join(dir, "plan.json");
  const htmlPath = join(dir, "doc.html");
  writeFileSync(planPath, JSON.stringify(doc.plan));

  const compose = await runNode(COMPOSE_MJS, [planPath, htmlPath], { timeoutMs: CALIBRATE_TIMEOUT_MS });
  if (compose.code !== 0) {
    failures.push(`doc-${i + 1}: compose exit ${compose.code} ${compose.error ?? ""} — ${compose.stderr.slice(0, 400)}`);
    continue;
  }
  const measure = await runNode(MEASURE_SECTIONS_MJS, [htmlPath, "--json", join(dir, "sections.json")], {
    timeoutMs: CALIBRATE_TIMEOUT_MS,
  });
  if (measure.code !== 0) {
    failures.push(`doc-${i + 1}: measure exit ${measure.code} ${measure.error ?? ""} — ${measure.stderr.slice(0, 400)}`);
    continue;
  }
  const { pages } = JSON.parse(
    (await import("node:fs")).readFileSync(join(dir, "sections.json"), "utf8"),
  ) as MeasureJson;
  for (const page of pages) {
    const descriptor = doc.descriptors[page.n - 1];
    const section = page.sections[0];
    if (!descriptor || !section) continue;
    if (section.type !== descriptor.type || section.variant !== descriptor.variantId) {
      failures.push(`doc-${i + 1} p${page.n}: expected ${descriptor.type}/${descriptor.variantId}, measured ${section.type}/${section.variant}`);
      continue;
    }
    descriptor.hPx = section.hPx;
  }
  process.stdout.write(`  doc ${i + 1}/${docs.length} done (${((Date.now() - t0) / 1000).toFixed(0)}s)\r`);
}
console.log();

// Group by variant, fit.
const byVariant = new Map<string, SampleDescriptor[]>();
for (const doc of docs) {
  for (const d of doc.descriptors) {
    const key = `${d.type}/${d.variantId}`;
    (byVariant.get(key) ?? byVariant.set(key, []).get(key)!).push(d);
  }
}

const variants: Record<string, unknown> = {};
let fitted = 0;
let lowR2 = 0;
for (const [key, descriptors] of [...byVariant.entries()].sort(([a], [b]) => a.localeCompare(b))) {
  const cal = fitVariant(descriptors);
  if (!cal) {
    failures.push(`${key}: no usable measurements`);
    continue;
  }
  fitted++;
  if (cal.samples.length >= 3 && cal.model.r2 < 0.9) lowR2++;
  variants[key] = cal;
}

mkdirSync(DATA_DIR, { recursive: true });
writeFileSync(
  CALIBRATION_JSON,
  JSON.stringify(
    {
      catalogHash: catalog.hash,
      generatedAt: new Date().toISOString(),
      pageBox: {
        widthPx: PAGE_W_PX,
        heightPx: PAGE_H_PX,
        padYPx: PAD_Y_PX,
        gapPx: GAP_PX,
        footPadPx: FOOT_PAD_PX,
        usablePx: USABLE_PX,
        usableWithFootPx: USABLE_WITH_FOOT_PX,
      },
      tokens: "default",
      variants,
    },
    null,
    2,
  ),
);

console.log(`fitted ${fitted}/${byVariant.size} variants (${lowR2} with r² < 0.9 among multi-sample fits)`);
console.log(`wrote ${CALIBRATION_JSON}`);
if (failures.length) {
  console.log(`\n${failures.length} failure(s):`);
  for (const f of failures.slice(0, 20)) console.log(`  ✗ ${f}`);
  if (failures.length > 20) console.log(`  … and ${failures.length - 20} more`);
  process.exitCode = failures.length > byVariant.size * 0.05 ? 1 : 0;
}
