// Candidates judge (default OFF): compose N seed variants of the same document, render
// their pages, and have ONE multimodal call pick the most cohesive. Candidates compose
// in-place (media srcs are artifact-relative — composing into a subdir would 404 them)
// and each round's products are stashed under candidates/c<i>/; a non-final winner is
// restored by a quick planPath re-run. The judge fn is injectable so smoke stays keyless.
import { copyFileSync, existsSync, mkdirSync, readFileSync, readdirSync, rmSync } from "node:fs";
import { join, resolve } from "node:path";
import { HumanMessage } from "@langchain/core/messages";
import { z } from "zod";
import { makeModel } from "./config";
import { recordVisionCall, underNode } from "./usage";
import { defaultOutDir, runSmartPipeline, type JudgeFn, type SmartComposeInput, type SmartComposeResult, type StageReport } from "./pipeline";

const MAX_PAGES_PER_CANDIDATE = 6;

const judgeSchema = z.object({
  winnerSeed: z.number().int().describe("The seed of the candidate that wins on overall cohesion"),
  rationale: z
    .string()
    .describe("2-3 sentences: why the winner reads best (rhythm, whitespace, section pairing) — comparative, concrete"),
});

/** The default judge: one vision call over every candidate's page PNGs. */
export function makeJudge(): JudgeFn {
  return async (candidates) => {
    // The vision tier and the vision counter, both of which this call used to miss: `makeModel()` with
    // no role resolves to the MECHANICAL default, and a multi-page image comparison that never calls
    // recordVisionCall() is how `usage.visionCalls` reads 0 on a run that made the most expensive
    // call in the package.
    const model = makeModel({ role: "vision" }).withStructuredOutput(judgeSchema);
    recordVisionCall();
    const content: ({ type: "text"; text: string } | { type: "image_url"; image_url: { url: string } })[] = [
      {
        type: "text",
        text:
          `${candidates.length} candidate layouts of the SAME print brochure follow, each as consecutive page images headed by its seed label. ` +
          "Judge overall visual cohesion: page-to-page rhythm (no two adjacent heavy/dark pages), balanced whitespace (no page reading half-empty), section pairings that share pages comfortably, and a consistent structural voice. " +
          "Content is identical across candidates — judge LAYOUT only. Pick one winner.",
      },
    ];
    for (const candidate of candidates) {
      content.push({ type: "text", text: `— Candidate seed ${candidate.seed} (${candidate.pngs.length} page(s)) —` });
      for (const png of candidate.pngs.slice(0, MAX_PAGES_PER_CANDIDATE)) {
        content.push({
          type: "image_url",
          image_url: { url: `data:image/png;base64,${readFileSync(png).toString("base64")}` },
        });
      }
    }
    return underNode("judge", () => model.invoke([new HumanMessage({ content })]));
  };
}

const STASH_FILES = ["plan.json", "plan-report.json", "quality.json", "pipeline.json", "brochure.html"];

/** Run N candidates (seed, seed+1, …), judge, and leave the winner in the out dir. */
export async function runWithCandidates(
  input: SmartComposeInput,
  n: number,
  judgeFn: JudgeFn,
  deps: { onLog?: (line: string) => void; onStage?: StageReport } = {},
): Promise<SmartComposeResult> {
  const count = Math.max(2, Math.min(4, n));
  // Resolve the shared out dir ONCE so every candidate composes with the same relative
  // media geometry (the pipeline's own default would -v2 the second run).
  const outDir = resolve(input.out ?? defaultOutDir(input.data ?? "plan", input.ds ?? "ds"));

  const rounds: { seed: number; dir: string; pngs: string[]; result: SmartComposeResult }[] = [];
  let baseSeed: number | null = null;
  for (let i = 0; i < count; i++) {
    const seed = i === 0 ? input.seed : baseSeed! + i;
    const onLog = deps.onLog && ((line: string) => deps.onLog!(`[candidate ${i + 1}/${count}] ${line}`));
    const result = await runSmartPipeline({ ...input, out: outDir, seed }, { onLog, ...(deps.onStage ? { onStage: deps.onStage } : {}) });
    if (!result.ok || !result.planReport) {
      // A broken candidate run ends the tournament — relay the failure as-is.
      if (i === 0) return result;
      break;
    }
    if (i === 0) baseSeed = result.planReport.seed;
    const stash = join(outDir, "candidates", `c${i + 1}-seed-${result.planReport.seed}`);
    mkdirSync(stash, { recursive: true });
    const pngs = readdirSync(outDir)
      .filter((f) => /^check-p\d+\.png$/.test(f))
      .sort((a, b) => Number(a.match(/\d+/)![0]) - Number(b.match(/\d+/)![0]));
    for (const f of [...STASH_FILES, ...pngs]) {
      if (existsSync(join(outDir, f))) copyFileSync(join(outDir, f), join(stash, f));
    }
    rounds.push({
      seed: result.planReport.seed,
      dir: stash,
      pngs: pngs.map((f) => join(stash, f)),
      result,
    });
  }
  if (rounds.length < 2) return rounds[0]?.result ?? (await runSmartPipeline({ ...input, out: outDir }, deps));

  let winnerSeed: number;
  let rationale: string;
  try {
    ({ winnerSeed, rationale } = await judgeFn(rounds.map(({ seed, dir, pngs }) => ({ seed, dir, pngs }))));
  } catch (e) {
    winnerSeed = rounds[0]!.seed;
    rationale = `judge call failed (${e instanceof Error ? e.message : e}) — kept the default seed`;
  }
  const winner = rounds.find((r) => r.seed === winnerSeed) ?? rounds[0]!;

  // The out dir currently holds the LAST candidate; restore a non-final winner via a quick
  // planPath resume (same dir → media resolves; planner skipped; repair/reflow re-verify).
  let final = winner.result;
  if (winner !== rounds[rounds.length - 1]) {
    copyFileSync(join(winner.dir, "plan.json"), join(outDir, "plan.json"));
    if (existsSync(join(winner.dir, "plan-report.json"))) {
      copyFileSync(join(winner.dir, "plan-report.json"), join(outDir, "plan-report.json"));
    }
    final = await runSmartPipeline({ planPath: join(outDir, "plan.json"), out: outDir }, deps);
    final.planReport = winner.result.planReport;
  }

  // Bound disk: losers keep page-1 only.
  for (const round of rounds) {
    if (round.seed === winner.seed) continue;
    for (const png of round.pngs.slice(1)) rmSync(png, { force: true });
  }

  final.candidates = { count: rounds.length, winnerSeed: winner.seed, rationale };
  final.report += `\ncandidates: ${rounds.length} composed (seeds ${rounds.map((r) => r.seed).join(", ")}) — winner ${winner.seed}. ${rationale}\n  losers kept for inspection under ${join(outDir, "candidates")} (page-1 previews).`;
  return final;
}
