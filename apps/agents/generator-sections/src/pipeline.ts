// runSmartPipeline — the LLM-free orchestrator (smoke.ts drives it directly; the candidates
// judge is the ONE injectable LLM seam). Stage chain mirrors v4's pipeline.mjs so its report
// reads familiar: normalize → context → plan (in-process) → compose → verify → quality with
// bounded plan_repair rounds → reflow (new, keep-better) → per-page PNGs → pipeline.json.
import { copyFileSync, existsSync, mkdirSync, readFileSync, statSync, writeFileSync } from "node:fs";
import { basename, dirname, join, resolve } from "node:path";
import {
  ARTIFACTS_DIR,
  COMPOSE_MJS,
  EMIT_PLAN_CONTEXT_MJS,
  NORMALIZE_MJS,
  PIPELINE_BUDGET_S,
  PLAN_REPAIR_MJS,
  QUALITY_CHECK_MJS,
  RENDER_CHECK_MJS,
  REPO_ROOT,
  VERIFY_ARTIFACT_MJS,
} from "./config";
import type { ContentBrief } from "./brief/types";
import { planSmart } from "./planner/index";
import type { DataJson, Kind, PlanContext, PlanReport } from "./planner/types";
import { runReflow, type ReflowOutcome } from "./reflow";
import { runNode, type SpawnResult } from "./spawn";

/**
 * One completed pipeline stage: the seconds it took AND the instant it began.
 *
 * The start is reported rather than inferred. Subtracting a duration rounded to hundredths from the
 * completion time puts the start a few milliseconds early, which makes two strictly sequential stages
 * overlap — and a chart that adds those up reports two agents running at once where there was one.
 */
export type StageReport = (stage: { name: string; startedAtMs: number; running?: boolean; secs?: number; ok?: boolean }) => void;

export interface SmartComposeInput {
  data?: string;
  ds?: string;
  kind?: Kind;
  out?: string;
  seed?: number;
  front?: "kit" | "bleed" | "auto";
  back?: "on" | "off" | "auto";
  planPath?: string;
  candidates?: number;
  /** select_content's constraints, handed to the deterministic planner. */
  brief?: ContentBrief | null;
}

interface PipelineStage {
  name: string;
  script: string;
  secs: number;
  ok: boolean;
  exit: number | null;
}

export interface SmartPipelineJson {
  pass: boolean;
  note: string | null;
  totalSeconds: number;
  budgetSeconds: number;
  overBudget: boolean;
  stages: PipelineStage[];
  out: Record<string, string>;
}

export interface CandidatesOutcome {
  count: number;
  winnerSeed: number;
  rationale: string;
}

export interface SmartComposeResult {
  /** false ONLY for env/usage/spawn/timeout problems — a FAIL gate verdict is ok:true. */
  ok: boolean;
  pass: boolean | null;
  artifactDir: string | null;
  htmlPath: string | null;
  /** Human-readable run log — skips, notes, repair and reflow lines, the artifact path. */
  report: string;
  pipeline: SmartPipelineJson | null;
  planReport: PlanReport | null;
  reflow: ReflowOutcome | null;
  candidates: CandidatesOutcome | null;
  stderrTail: string;
  envHint?: string;
  error?: string;
}

/** The judge is injected so the pipeline stays keyless for smoke; wired in judge.ts. */
export type JudgeFn = (
  candidateDirs: { seed: number; dir: string; pngs: string[] }[],
) => Promise<{ winnerSeed: number; rationale: string }>;

// A hint may be a fuzzy phrase OR a path. Slugifying a path verbatim produces
// "home-user-repo-mock-data-dallas-parkway-12th-floor-…--smart", which is unreadable and
// unrecognisable, so a path-shaped hint contributes only its last meaningful segment.
const slugify = (s: string) => {
  const raw = String(s);
  const leaf = raw.includes("/") ? (raw.replace(/\/+$/, "").split("/").pop() ?? raw) : raw;
  return (
    leaf
      .toLowerCase()
      .replace(/\.json$/, "")
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-+|-+$/g, "")
      .split("-")
      .slice(0, 5)
      .join("-") || "x"
  );
};

export function defaultOutDir(dataHint: string, dsHint: string): string {
  const base = join(ARTIFACTS_DIR, `${slugify(dataHint)}--${slugify(dsHint)}--smart`);
  let dir = base;
  for (let v = 2; existsSync(dir); v += 1) dir = `${base}-v${v}`;
  return dir;
}

export async function runSmartPipeline(
  input: SmartComposeInput,
  deps: { judgeFn?: JudgeFn; onLog?: (line: string) => void; onStage?: StageReport } = {},
): Promise<SmartComposeResult> {
  const t0 = Date.now();
  const stages: PipelineStage[] = [];
  const log: string[] = [];
  let stderrTail = "";

  // Live progress: fired at each stage boundary so a caller (the apps/api worker) can stream what
  // is happening in real time instead of only seeing the full report once the run finishes. This is
  // additive — it never touches `log`, so the returned `report` (and its determinism) is unchanged.
  const emit = (line: string): void => deps.onLog?.(line);
  // The same stage boundary, structured. onLog gets a sentence for a human; this gets the measured
  // seconds, so a caller can draw the 13 seconds of pipeline instead of leaving a hole in the chart
  // where the longest part of the run happened.
  const stage = (name: string, secs: number, ok: boolean, startedAtMs: number): void => deps.onStage?.({ name, secs, ok, startedAtMs });
  // The other boundary. A stage that only reports on completion is invisible while it runs, and
  // `compose` and `pngs` are four seconds each: a live chart would sit empty through most of a run.
  const stageStarted = (name: string, startedAtMs: number): void => deps.onStage?.({ name, startedAtMs, running: true });

  const result: SmartComposeResult = {
    ok: false,
    pass: null,
    artifactDir: null,
    htmlPath: null,
    report: "",
    pipeline: null,
    planReport: null,
    reflow: null,
    candidates: null,
    stderrTail: "",
  };

  const finish = (): SmartComposeResult => {
    result.report = log.join("\n");
    result.stderrTail = stderrTail.slice(-2000);
    if (result.error) emit(`✗ error: ${result.error}`);
    return result;
  };

  const runStage = async (name: string, script: string, args: string[]): Promise<SpawnResult> => {
    emit(`▶ ${name}…`);
    const startedAtMs = Date.now();
    stageStarted(name, startedAtMs);
    const r = await runNode(script, args, { cwd: REPO_ROOT });
    stages.push({ name, script: basename(script), secs: r.secs, ok: r.code === 0, exit: r.code });
    stage(name, r.secs, r.code === 0, startedAtMs);
    const out = `${r.stdout}${r.stderr}`.trimEnd();
    if (out) log.push(out.split("\n").map((l) => `  ${l}`).join("\n"));
    const summary = `  ── ${name}: ${r.code === 0 ? "✓" : `✗ (exit ${r.code ?? "spawn"})`} in ${r.secs.toFixed(1)}s`;
    log.push(summary);
    emit(summary.trim());
    if (r.stderr) stderrTail += r.stderr;
    return r;
  };

  const recordInternal = (name: string, secs: number, ok: boolean, startedAtMs: number) => {
    stages.push({ name, script: `internal:${name}`, secs: +secs.toFixed(2), ok, exit: ok ? 0 : 1 });
    stage(name, secs, ok, startedAtMs);
    emit(`── ${name}: ${ok ? "✓" : "✗"} in ${secs.toFixed(1)}s`);
  };

  try {
    // ---- resolve output dir --------------------------------------------------------------
    if (input.planPath && (input.data || input.ds)) {
      result.error = "planPath cannot be combined with data/ds";
      return finish();
    }
    if (!input.planPath && (!input.data || !input.ds)) {
      result.error = "data and ds are both required unless planPath is given";
      return finish();
    }
    const outDir = resolve(
      input.out ?? (input.planPath ? dirname(resolve(REPO_ROOT, input.planPath)) : defaultOutDir(input.data!, input.ds!)),
    );
    mkdirSync(outDir, { recursive: true });
    const dataJson = join(outDir, "data.json");
    const planJson = join(outDir, "plan.json");
    const planReportJson = join(outDir, "plan-report.json");
    const htmlOut = join(outDir, "brochure.html");
    const qualityJson = join(outDir, "quality.json");
    result.artifactDir = outDir;
    result.htmlPath = htmlOut;
    emit(`output → ${outDir}`);

    // ---- normalize + context + plan (or plan resume) --------------------------------------
    if (input.planPath) {
      const src = resolve(REPO_ROOT, input.planPath);
      if (!existsSync(src) || !statSync(src).isFile()) {
        result.error = `--plan not found: ${src}`;
        return finish();
      }
      if (src !== planJson) copyFileSync(src, planJson);
      log.push(`resuming from plan: ${src}`);
      try {
        result.planReport = JSON.parse(readFileSync(planReportJson, "utf8")) as PlanReport;
      } catch {
        /* hand-made plan without a report — fine */
      }
    } else {
      const norm = await runStage("normalize", NORMALIZE_MJS, [input.data!, "-o", dataJson]);
      if (norm.code !== 0) {
        result.error = norm.error ?? `normalize failed (exit ${norm.code}) — bad data hint?`;
        return finish();
      }
      const ctx = await runStage("context", EMIT_PLAN_CONTEXT_MJS, [
        dataJson,
        "--ds",
        input.ds!,
        ...(input.kind ? ["--kind", input.kind] : []),
      ]);
      if (ctx.code !== 0) {
        result.error = ctx.error ?? `design-system resolution failed (exit ${ctx.code})`;
        return finish();
      }
      const context = JSON.parse(ctx.stdout) as PlanContext;
      const data = JSON.parse(readFileSync(dataJson, "utf8")) as DataJson;
      const kind: Kind = input.kind ?? data.meta?.kind ?? "brochure";

      const p0 = Date.now();
      try {
        const planned = planSmart({
          data,
          context,
          kind,
          brief: input.brief ?? null,
          seed: input.seed,
          front: input.front ?? "auto",
          back: input.back ?? "auto",
          htmlDir: outDir,
          dataPath: dataJson,
        });
        writeFileSync(planJson, JSON.stringify(planned.plan, null, 2));
        writeFileSync(planReportJson, JSON.stringify(planned.report, null, 2));
        result.planReport = planned.report;
        recordInternal("plan", (Date.now() - p0) / 1000, true, p0);
        log.push(planLogLines(planned.report, planned.swaps).join("\n"));
      } catch (e) {
        recordInternal("plan", (Date.now() - p0) / 1000, false, p0);
        result.error = `planner: ${e instanceof Error ? e.message : String(e)}`;
        return finish();
      }
    }

    // ---- compose + verify ------------------------------------------------------------------
    const compose = await runStage("compose", COMPOSE_MJS, [planJson, htmlOut]);
    if (compose.code !== 0) {
      result.error =
        compose.code === 4
          ? "compose: plan media paths do not resolve from the artifact directory (see report)"
          : compose.error ?? `compose failed (exit ${compose.code})`;
      return finish();
    }
    const verify = await runStage("verify", VERIFY_ARTIFACT_MJS, [htmlOut]);
    if (verify.code !== 0) {
      result.ok = true;
      result.pass = false;
      writePipelineJson(false, "verify_artifact failed — see its output above");
      return finish();
    }

    // ---- quality gate + bounded plan_repair rounds (v4 pipeline.mjs:137-146) ---------------
    let quality = await runStage("quality", QUALITY_CHECK_MJS, [htmlOut, "--json", qualityJson]);
    let repairs = 0;
    while (quality.code !== 0 && quality.code !== 2 && repairs < 3) {
      repairs += 1;
      const rep = await runStage(`repair ${repairs}`, PLAN_REPAIR_MJS, [planJson, qualityJson]);
      if (rep.code !== 0) break; // nothing mechanically repairable
      await runStage("compose", COMPOSE_MJS, [planJson, htmlOut]);
      await runStage("verify", VERIFY_ARTIFACT_MJS, [htmlOut]);
      quality = await runStage("quality", QUALITY_CHECK_MJS, [htmlOut, "--json", qualityJson]);
    }
    if (quality.code === 2) {
      result.envHint =
        "headless Chrome not found — install Google Chrome or set CHROME=/path/to/chrome in apps/api/agents/from-section/.env";
      result.error = "quality gate could not run (no Chrome)";
      writePipelineJson(false, "quality gate could not run (exit 2)");
      return finish();
    }

    // ---- reflow (new): passing gate + sparse pages → measured re-pack + grow ---------------
    if (quality.code === 0) {
      const r0 = Date.now();
      result.reflow = await runReflow(outDir, { runStage });
      recordInternal("reflow", (Date.now() - r0) / 1000, true, r0);
      if (result.reflow.ran) {
        log.push(
          `  reflow: ${result.reflow.kept ? "KEPT" : "reverted"} — fills ${result.reflow.fillBefore.join("/")} → ${result.reflow.fillAfter.join("/")}${result.reflow.notes.length ? ` · ${result.reflow.notes.join(" · ")}` : ""}`,
        );
      }
    }

    // ---- per-page PNGs ----------------------------------------------------------------------
    await runStage("pngs", RENDER_CHECK_MJS, [htmlOut, join(outDir, "check")]);

    const pass = quality.code === 0;
    result.ok = true;
    result.pass = pass;
    writePipelineJson(
      pass,
      pass
        ? repairs
          ? `clean after ${repairs} auto-repair round(s)`
          : null
        : "quality gate failed after auto-repair — edit the plan (see quality.json) and re-run via planPath",
    );
    return finish();

    function writePipelineJson(pass: boolean, note: string | null): void {
      const total = (Date.now() - t0) / 1000;
      const pipeline: SmartPipelineJson = {
        pass,
        note,
        totalSeconds: +total.toFixed(2),
        budgetSeconds: PIPELINE_BUDGET_S,
        overBudget: total > PIPELINE_BUDGET_S,
        stages,
        out: { data: dataJson, plan: planJson, planReport: planReportJson, html: htmlOut, quality: qualityJson },
      };
      writeFileSync(join(outDir, "pipeline.json"), JSON.stringify(pipeline, null, 2));
      result.pipeline = pipeline;
      log.push("══ pipeline report ═══════════════════════════════════════");
      for (const s of stages) log.push(`  ${s.name.padEnd(14)} ${String(s.secs.toFixed(1) + "s").padStart(7)}  ${s.ok ? "✓" : "✗"}`);
      log.push(`  ${"TOTAL".padEnd(14)} ${String(total.toFixed(1) + "s").padStart(7)}  budget ${PIPELINE_BUDGET_S}s ${total > PIPELINE_BUDGET_S ? "✗ OVER BUDGET" : "✓"}`);
      log.push(`  result: ${pass ? "PASS" : "FAIL"}${note ? ` — ${note}` : ""}`);
      log.push(`  artifact: ${htmlOut}`);
      log.push(`  next: to adjust copy/variants edit ${planJson} and re-run via planPath`);
      emit(`${pass ? "✓ PASS" : "✗ FAIL"} in ${total.toFixed(1)}s${note ? ` — ${note}` : ""} → ${htmlOut}`);
    }
  } catch (e) {
    result.error = e instanceof Error ? e.message : String(e);
    return finish();
  }
}

/** The planner's section-support block, formatted like plan_auto's stdout so the agent's
 * relay contract ("✗ skipped" lines etc.) reads identically. */
function planLogLines(report: PlanReport, swaps: string[]): string[] {
  const lines: string[] = [];
  lines.push(`plan: smart ${report.kind} (seed ${report.seed}) — ${report.theme.note}`);
  lines.push("section support (decided from data.json):");
  for (const p of report.placed) lines.push(`  ✓ ${p.type.padEnd(13)} ${p.variant.padEnd(26)} ${p.why}`);
  for (const [t, why] of report.skips) lines.push(`  ✗ ${t.padEnd(13)} ${"".padEnd(26)} ${why}`);
  for (const t of report.dropped) lines.push(`  ✗ ${t.padEnd(13)} ${"".padEnd(26)} dropped — over the page budget for a ${report.kind}`);
  if (report.dataCoverage.split.length) {
    for (const s of report.dataCoverage.split) lines.push(`  ◆ ${s.section}: ${s.rows} rows split into ${s.into} sections — nothing trimmed`);
  }
  if (report.dataCoverage.trimmed.length) {
    for (const t of report.dataCoverage.trimmed) lines.push(`  ◆ ${t.section}: showing ${t.shown} of ${t.of} — ${t.reason}`);
  }
  if (swaps.length) lines.push(`packer swaps: ${swaps.join(" · ")}`);
  if (report.dataNotes.length) {
    lines.push("data notes (record quirks handled or worth relaying — not errors):");
    for (const n of report.dataNotes) lines.push(`  - ${n}`);
  }
  lines.push("pages:");
  report.pages.forEach((p, i) => {
    const fill = p.projectedFill == null ? "" : `  · projected fill ${(p.projectedFill * 100).toFixed(0)}%`;
    lines.push(`  p${i + 1}${p.label ? ` (${p.label})` : ""}: ${p.sections.join(" + ")}${fill}`);
  });
  if (report.kitFront) lines.push("kit front: photo-top cover with brand header, fact grid, broker strip — all still swappable sections.");
  if (report.backCover) lines.push("back cover: decorative brand close appended after the content pages (furniture, not a section).");
  if (report.calibrationStale) lines.push("⚠ calibration.json is stale or missing — packing ran on heuristic weights; re-run `pnpm calibrate`.");
  if (report.facetsStale) lines.push("⚠ facets.json is stale — cohesion scoring may mis-tag new variants; re-run `pnpm facets`.");
  if (report.mappingNotes.length) {
    lines.push("DS mapping notes (underdetermined by the DS — sanity-check, don't re-derive):");
    for (const n of report.mappingNotes) lines.push(`  - ${n}`);
  }
  return lines;
}
