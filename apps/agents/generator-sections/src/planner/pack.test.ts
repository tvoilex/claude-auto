import { describe, expect, it } from "vitest";
import { packDp } from "./pack";
import type { BuiltSection } from "./types";

const sec = (type: string, variant: string, hPx: number, extra: Partial<BuiltSection> = {}): BuiltSection => ({
  type,
  variant,
  content: {},
  hPx,
  weight: 0.5,
  volumes: { items: 0, proseChars: 0 },
  ladder: [],
  why: "",
  ...extra,
});

const USABLE = 940;

describe("packDp", () => {
  it("beats greedy first-fit on a crafted case", () => {
    // Pairs fit (580+300+34 = 914, ×1.02 ≤ 940); greedy first-fit would open with
    // [580+300] then strand 300 and 580 on separate sparse pages when a third fits;
    // DP finds the two ~0.97-fill pairs.
    const flow = [sec("a", "a1", 580), sec("b", "b1", 300), sec("c", "c1", 300), sec("d", "d1", 580)];
    const result = packDp(flow, USABLE, 4);
    expect(result.feasible).toBe(true);
    expect(result.pages.length).toBe(2);
    for (const fill of result.fills) expect(fill).toBeGreaterThan(0.9);
  });

  it("is optimal vs brute force for small n", () => {
    const heights = [200, 700, 450, 300, 650, 150];
    const flow = heights.map((h, i) => sec(`t${i}`, `v${i}`, h));
    const result = packDp(flow, USABLE, 6);

    // Brute-force every break combination.
    const cost = (pages: number[][]) =>
      pages.reduce((a, page, i) => {
        const total = page.reduce((x, h) => x + h, 0) + 34 * (page.length - 1);
        if (page.length > 1 && total * 1.02 > USABLE) return Number.POSITIVE_INFINITY;
        const fill = total / USABLE;
        const overflow = Math.max(0, fill - 1);
        const base = (1 - Math.min(1, fill)) ** 2 + overflow ** 2 * 16;
        return a + (i === pages.length - 1 && fill >= 0.55 ? base * 0.5 : base);
      }, 0);
    let best = Number.POSITIVE_INFINITY;
    for (let mask = 0; mask < 1 << (heights.length - 1); mask++) {
      const pages: number[][] = [[heights[0]!]];
      for (let i = 1; i < heights.length; i++) {
        if (mask & (1 << (i - 1))) pages.push([]);
        pages[pages.length - 1]!.push(heights[i]!);
      }
      best = Math.min(best, cost(pages));
    }
    expect(result.cost).toBeCloseTo(best, 6);
  });

  it("keeps a bleed section alone on its page", () => {
    const flow = [sec("hero", "hero-cover", null as unknown as number, { bleed: true, hPx: null }), sec("b", "b1", 200), sec("c", "c1", 200)];
    const result = packDp(flow, USABLE, 3);
    expect(result.feasible).toBe(true);
    expect(result.pages[0]).toHaveLength(1);
    expect(result.pages[0]![0]!.bleed).toBe(true);
  });

  it("reports infeasible when the page budget cannot hold the sections", () => {
    const flow = [sec("a", "a1", 800), sec("b", "b1", 800), sec("c", "c1", 800)];
    const result = packDp(flow, USABLE, 2);
    expect(result.feasible).toBe(false);
  });

  it("penalizes overflow instead of clamping it to a perfect fill", () => {
    const over = packDp([sec("a", "a1", 1400)], USABLE, 1);
    expect(over.feasible).toBe(true);
    expect(over.cost).toBeGreaterThan(1); // (fill−1)²·16 ≫ any underfill cost
    const under = packDp([sec("a", "a1", 700)], USABLE, 1);
    expect(under.cost).toBeLessThan(0.1);
  });
});
