// Exact DP page-breaking over the fixed section order (Knuth-Plass style), minimizing
// Σ(1−fill)² with measured heights, plus a bounded ladder-swap improvement loop that trades
// a section's variant for a taller/shorter score-acceptable sibling when that closes a gap.
import { GAP_PX } from "../geometry";
import { predictHeight } from "../heights";
import type { BuiltSection } from "./types";

export const FIT_SAFETY = 1.02;
const LAST_PAGE_DISCOUNT_FILL = 0.55;
const MAX_SWAP_MOVES = 8;

export interface PackResult {
  pages: BuiltSection[][];
  fills: number[];
  cost: number;
  feasible: boolean;
  swaps: string[];
}

function sectionHeight(s: BuiltSection, usablePx: number): number {
  if (s.bleed) return usablePx; // owns the sheet
  return s.hPx ?? s.weight * usablePx;
}

function pageMetrics(sections: BuiltSection[], usablePx: number): { fill: number; feasible: boolean } {
  if (sections.some((s) => s.bleed)) {
    return { fill: 1, feasible: sections.length === 1 };
  }
  const total =
    sections.reduce((a, s) => a + sectionHeight(s, usablePx), 0) + GAP_PX * (sections.length - 1);
  // 2% safety margin against calibration drift; a lone section is always feasible (an
  // over-tall single lands alone and plan_repair handles any clip). Fill is UNCLAMPED —
  // overflow must cost, or a clipped page reads as "perfectly full" and never improves.
  const feasible = sections.length === 1 || total * FIT_SAFETY <= usablePx;
  return { fill: total / usablePx, feasible };
}

/** Underfill costs quadratically; overflow costs 16× harder (it clips in print) so the
 * ladder loop prefers swapping DOWN out of a clip over any cosmetic gain. */
function pageCost(fill: number, isLast: boolean): number {
  const overflow = Math.max(0, fill - 1);
  const base = (1 - Math.min(1, fill)) ** 2 + overflow ** 2 * 16;
  return isLast && fill >= LAST_PAGE_DISCOUNT_FILL ? base * 0.5 : base;
}

/** Optimal page breaks for `flow` into at most `maxPages` pages. O(n²·P). */
export function packDp(flow: BuiltSection[], usablePx: number, maxPages: number): PackResult {
  const n = flow.length;
  if (!n) return { pages: [], fills: [], cost: 0, feasible: true, swaps: [] };

  // Precompute page feasibility/fill for every [i, j) run.
  const runFill: number[][] = Array.from({ length: n }, () => Array(n + 1).fill(-1));
  const runOk: boolean[][] = Array.from({ length: n }, () => Array(n + 1).fill(false));
  for (let i = 0; i < n; i++) {
    for (let j = i + 1; j <= n; j++) {
      const { fill, feasible } = pageMetrics(flow.slice(i, j), usablePx);
      runFill[i]![j] = fill;
      runOk[i]![j] = feasible;
      if (!feasible && j - i > 1) break; // adding more sections never becomes feasible again
    }
  }

  const INF = Number.POSITIVE_INFINITY;
  // C[p][j] = min cost packing first j sections onto p pages; parent for reconstruction.
  const C: number[][] = Array.from({ length: maxPages + 1 }, () => Array(n + 1).fill(INF));
  const parent: number[][] = Array.from({ length: maxPages + 1 }, () => Array(n + 1).fill(-1));
  C[0]![0] = 0;
  for (let p = 1; p <= maxPages; p++) {
    for (let j = 1; j <= n; j++) {
      for (let i = 0; i < j; i++) {
        if (!runOk[i]![j] || C[p - 1]![i] === INF) continue;
        const isLast = j === n;
        const cost = C[p - 1]![i]! + pageCost(runFill[i]![j]!, isLast);
        if (cost < C[p]![j]!) {
          C[p]![j] = cost;
          parent[p]![j] = i;
        }
      }
    }
  }

  let bestP = -1;
  for (let p = 1; p <= maxPages; p++) {
    if (C[p]![n]! < (bestP < 0 ? INF : C[bestP]![n]!)) bestP = p;
  }
  if (bestP < 0) return { pages: [flow], fills: [1], cost: INF, feasible: false, swaps: [] };

  const breaks: number[] = [];
  for (let p = bestP, j = n; p > 0; p--) {
    breaks.unshift(parent[p]![j]!);
    j = parent[p]![j]!;
  }
  const pages: BuiltSection[][] = [];
  const fills: number[] = [];
  for (let k = 0; k < breaks.length; k++) {
    const start = breaks[k]!;
    const end = k + 1 < breaks.length ? breaks[k + 1]! : n;
    pages.push(flow.slice(start, end));
    fills.push(runFill[start]![end]!);
  }
  return { pages, fills, cost: C[bestP]![n]!, feasible: true, swaps: [] };
}

/** DP + bounded ladder improvement: swap sections on the worst page to taller/shorter
 * same-type variants (score-acceptable, document-unique) while total cost drops. */
export function packWithLadders(
  flow: BuiltSection[],
  usablePx: number,
  maxPages: number,
  usedVariants: Set<string>,
): PackResult {
  let best = packDp(flow, usablePx, maxPages);
  if (!best.feasible) return best;
  const swaps: string[] = [];

  for (let move = 0; move < MAX_SWAP_MOVES; move++) {
    // Worst content page by cost (ignore bleed pages — they are full by definition).
    let worst = -1;
    let worstCost = 1e-4; // below this, nothing worth improving
    best.pages.forEach((page, i) => {
      if (page.some((s) => s.bleed)) return;
      const cost = pageCost(best.fills[i]!, i === best.pages.length - 1);
      if (cost > worstCost) {
        worst = i;
        worstCost = cost;
      }
    });
    if (worst < 0) break;

    let improved = false;
    for (const target of best.pages[worst]!) {
      for (const candidateId of target.ladder) {
        if (usedVariants.has(candidateId)) continue;
        const predicted = predictHeight(`${target.type}/${candidateId}`, target.volumes);
        if (!predicted) continue;
        const trial = flow.map((s) =>
          s === target ? { ...s, variant: candidateId, hPx: predicted.hPx } : s,
        );
        const packed = packDp(trial, usablePx, maxPages);
        if (packed.feasible && packed.cost < best.cost - 1e-6) {
          usedVariants.delete(target.variant);
          usedVariants.add(candidateId);
          swaps.push(`${target.type}/${target.variant} → ${candidateId} (page ${worst + 1} fill)`);
          const swapped = trial.find((s) => s.variant === candidateId && s.type === target.type)!;
          flow = trial;
          best = packed;
          improved = true;
          // The swapped-in section keeps its ladder minus the consumed candidate.
          swapped.ladder = swapped.ladder.filter((id) => id !== candidateId);
          break;
        }
      }
      if (improved) break;
    }
    if (!improved) break;
  }
  return { ...best, swaps };
}
