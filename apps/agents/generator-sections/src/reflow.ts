// Post-render reflow: when the gate PASSES but pages measure under-filled, re-pack the plan
// against MEASURED section heights (mix + order frozen) and stamp `grow` on the emptiest
// pages' media sections so they absorb the free height. Keep-better: any regression (or new
// gate failure) reverts plan + html verbatim — same discipline as the v4 compact pass.
import { copyFileSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { COMPOSE_MJS, MEASURE_SECTIONS_MJS, QUALITY_CHECK_MJS, STAGE_TIMEOUT_MS, VERIFY_ARTIFACT_MJS } from "./config";
import { GAP_PX } from "./geometry";
import { packDp } from "./planner/pack";
import type { BuiltSection, PlanJson } from "./planner/types";
import { runNode, type SpawnResult } from "./spawn";

/** Honest-scale (quality.json) thresholds: a full page reads ~0.85 there. */
const LOW_FILL = 0.6;
const GROW_BELOW = 0.62;

interface QualityJson {
  pass: boolean;
  pages: { n: number; label: string | null; furniture: string | null; sections: number; fill: number }[];
}

interface SectionsJson {
  pages: { n: number; padTopPx: number; padBottomPx: number; rectPx: number; sections: { i: number; type: string; variant: string; hPx: number }[] }[];
}

export interface ReflowOutcome {
  ran: boolean;
  kept: boolean;
  fillBefore: number[];
  fillAfter: number[];
  notes: string[];
}

const contentPages = (q: QualityJson) => q.pages.filter((p) => p.sections > 0 && !p.furniture);

/** Lower is better: Σ(1 − fill/0.85)² over content pages, overflow-free by construction
 * (the gate passed). */
const fillScore = (q: QualityJson) =>
  contentPages(q).reduce((a, p) => a + (1 - Math.min(1, p.fill / 0.85)) ** 2, 0);

export interface ReflowDeps {
  runStage: (name: string, script: string, args: string[]) => Promise<SpawnResult>;
}

export async function runReflow(outDir: string, deps: ReflowDeps): Promise<ReflowOutcome> {
  const planPath = join(outDir, "plan.json");
  const htmlPath = join(outDir, "brochure.html");
  const qualityPath = join(outDir, "quality.json");
  const outcome: ReflowOutcome = { ran: false, kept: false, fillBefore: [], fillAfter: [], notes: [] };

  const qualityBefore = JSON.parse(readFileSync(qualityPath, "utf8")) as QualityJson;
  outcome.fillBefore = contentPages(qualityBefore).map((p) => +p.fill.toFixed(2));
  if (!qualityBefore.pass) return outcome; // reflow only ever runs on a passing gate
  const lowPages = contentPages(qualityBefore).filter((p) => p.fill < LOW_FILL);
  if (!lowPages.length) return outcome;

  outcome.ran = true;
  const planBefore = readFileSync(planPath, "utf8");
  const htmlBackup = join(outDir, ".reflow-html-backup.html");
  copyFileSync(htmlPath, htmlBackup);

  // Measure real section heights, re-pack the CONTENT pages (cover stays fixed).
  const measure = await deps.runStage("reflow-measure", MEASURE_SECTIONS_MJS, [htmlPath, "--json", join(outDir, "sections.json")]);
  if (measure.code !== 0) {
    outcome.notes.push("reflow skipped — section measurement failed");
    outcome.kept = false;
    outcome.fillAfter = outcome.fillBefore;
    return outcome;
  }
  const measured = JSON.parse(readFileSync(join(outDir, "sections.json"), "utf8")) as SectionsJson;
  const plan = JSON.parse(planBefore) as PlanJson;

  const coverPages = plan.pages.filter((p) => p.label === "Cover").length;
  const flowPlanPages = plan.pages.slice(coverPages);
  // Rebuild the flow with measured heights (measured pages line up 1:1 with plan pages;
  // the appended back cover is furniture and carries no [data-component] sections).
  const flow: BuiltSection[] = [];
  const usableByPage = measured.pages.map((p) => p.rectPx - p.padTopPx - p.padBottomPx);
  const usablePx = Math.min(...usableByPage.slice(coverPages, coverPages + flowPlanPages.length));
  flowPlanPages.forEach((page, pi) => {
    const measuredPage = measured.pages[coverPages + pi];
    page.sections.forEach((sec, si) => {
      const m = measuredPage?.sections[si];
      flow.push({
        type: sec.type,
        variant: sec.variant,
        content: sec.content,
        hPx: m && m.type === sec.type ? m.hPx : null,
        weight: 0.5,
        volumes: { items: 0, proseChars: 0 },
        ladder: [],
        bleed: sec.bleed,
        grow: false,
        why: "",
      });
    });
  });
  if (!flow.length || flow.some((s) => s.hPx == null && !s.bleed)) {
    outcome.notes.push("reflow skipped — measured heights incomplete");
    outcome.kept = false;
    outcome.fillAfter = outcome.fillBefore;
    return outcome;
  }

  const packed = packDp(flow, usablePx, Math.max(flowPlanPages.length, 1));
  if (!packed.feasible) {
    outcome.notes.push("reflow skipped — measured re-pack infeasible");
    outcome.kept = false;
    outcome.fillAfter = outcome.fillBefore;
    return outcome;
  }

  // Stamp grow ONLY on a media-bearing section: a photo box absorbs height gracefully, so the page
  // genuinely fills. Growing a text or table section instead just makes its BOX taller with the
  // content still at the top — which reads as a hole while measuring as a full page, hiding the
  // under-fill from the quality gate, from validate_artifact and from nothing else. An honest 55%
  // warning beats a fake 91%.
  const grows: string[] = [];
  packed.pages.forEach((pageSections, i) => {
    const fill = packed.fills[i]!;
    if (fill >= GROW_BELOW / 0.85 || pageSections.some((s) => s.bleed)) return;
    const target = [...pageSections].reverse().find((s) => Object.keys(s.content).some((r) => r.startsWith("media.")));
    if (!target) return;
    target.grow = true;
    grows.push(`${target.type}/${target.variant} (page ${coverPages + i + 1})`);
  });

  const changedSplit =
    packed.pages.length !== flowPlanPages.length ||
    packed.pages.some((p, i) => p.length !== flowPlanPages[i]!.sections.length);
  if (!changedSplit && !grows.length) {
    outcome.notes.push("reflow: measured re-pack matches the plan and nothing qualifies for grow");
    outcome.kept = false;
    outcome.fillAfter = outcome.fillBefore;
    return outcome;
  }

  // Rewrite plan pages (content stays verbatim — only page splits + grow flags move).
  const newPages: PlanJson["pages"] = plan.pages.slice(0, coverPages);
  for (const pageSections of packed.pages) {
    newPages.push({
      sections: pageSections.map((s) => ({
        type: s.type,
        variant: s.variant,
        content: s.content,
        ...(s.bleed ? { bleed: true } : {}),
        ...(s.grow ? { grow: true } : {}),
      })),
    });
  }
  plan.pages = newPages;
  writeFileSync(planPath, JSON.stringify(plan, null, 2));

  const recompose = await deps.runStage("reflow-compose", COMPOSE_MJS, [planPath, htmlPath]);
  const reverify = recompose.code === 0 ? await deps.runStage("reflow-verify", VERIFY_ARTIFACT_MJS, [htmlPath]) : recompose;
  const requality =
    reverify.code === 0
      ? await deps.runStage("reflow-quality", QUALITY_CHECK_MJS, [htmlPath, "--json", qualityPath])
      : reverify;

  let qualityAfter: QualityJson | null = null;
  try {
    qualityAfter = JSON.parse(readFileSync(qualityPath, "utf8")) as QualityJson;
  } catch {
    /* fall through to revert */
  }

  const regressed =
    recompose.code !== 0 ||
    reverify.code !== 0 ||
    !qualityAfter ||
    !qualityAfter.pass ||
    fillScore(qualityAfter) >= fillScore(qualityBefore) - 1e-6;

  if (regressed) {
    writeFileSync(planPath, planBefore);
    await deps.runStage("reflow-revert", COMPOSE_MJS, [planPath, htmlPath]);
    await deps.runStage("reflow-quality", QUALITY_CHECK_MJS, [htmlPath, "--json", qualityPath]);
    outcome.kept = false;
    outcome.fillAfter = outcome.fillBefore;
    outcome.notes.push(
      `reflow reverted — ${!qualityAfter || !qualityAfter.pass ? "re-measured gate failed" : "fill did not improve"}${grows.length ? ` (tried grow on ${grows.join(", ")})` : ""}`,
    );
  } else {
    outcome.kept = true;
    outcome.fillAfter = contentPages(qualityAfter!).map((p) => +p.fill.toFixed(2));
    if (changedSplit) outcome.notes.push("reflow re-packed pages against measured heights");
    if (grows.length) outcome.notes.push(`grow applied to ${grows.join(", ")}`);
  }
  return outcome;
}
