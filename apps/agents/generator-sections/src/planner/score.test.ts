import { describe, expect, it } from "vitest";
import { loadCatalog } from "../catalog";
import { Selector, loadFacets } from "./score";
import type { Theme } from "./types";

const catalog = loadCatalog();
const theme: Theme = { tone: "light", structures: ["rule-led", "grid"], darkBudget: 0, note: "test" };

describe("Selector", () => {
  it("prefers a variant that holds all the rows over one that trims them", () => {
    // 6 amenities: amenities-feature (cap 4, drops 2 → −80) must lose to amenities-chips
    // (cap 6, drops 0) for every seed — DROPPED_ITEM dominates all soft penalties.
    for (const seed of [1, 2, 3, 4, 5]) {
      const sel = new Selector(catalog, theme, seed);
      const picked = sel.select("amenities", ["amenities-feature", "amenities-chips"], {
        families: { amenity: 6 },
      });
      expect(picked.id).toBe("amenities-chips");
    }
  });

  it("avoids dark variants once the dark budget is spent", () => {
    const facets = loadFacets()!.variants;
    // Find a type with both a dark and a light variant so the pool is a clean A/B.
    const story = catalog.byType["story"]!;
    const dark = story.variants.find((v) => facets[`story/${v.id}`]?.tone === "dark");
    const light = story.variants.find((v) => facets[`story/${v.id}`]?.tone === "light");
    expect(dark && light).toBeTruthy();
    // Budget 0 and the previous section dark → dark candidate carries THEME_TONE +
    // ADJ_DARK_PAIR (55 points of penalty); the light one must win every seed.
    for (const seed of [1, 2, 3, 4, 5]) {
      const sel = new Selector(catalog, { ...theme, darkBudget: 0 }, seed);
      sel.markUsed("hero", "hero-solid"); // dark cover spends nothing but sets prevFacets
      const picked = sel.select("story", [dark!.id, light!.id], { proseChars: 400 });
      expect(facets[`story/${picked.id}`]?.tone).not.toBe("dark");
    }
  });

  it("is deterministic for a fixed seed and varies across seeds", () => {
    const pool = ["summary-executive-card", "summary-kpi-strip", "summary-two-column", "summary-lede", "summary-callout", "summary-sidebar-metrics"];
    const pick = (seed: number) => new Selector(catalog, theme, seed).select("summary", pool, { proseChars: 600 }).id;
    expect(pick(7)).toBe(pick(7));
    const picks = new Set([pick(1), pick(2), pick(3), pick(4), pick(5), pick(6), pick(7), pick(8)]);
    expect(picks.size).toBeGreaterThan(1);
  });

  it("never returns a variant already used in the document", () => {
    const sel = new Selector(catalog, theme, 3);
    const pool = ["facts-kpi", "facts-table", "facts-spec"];
    const a = sel.select("facts", pool, { families: { fact: 6 } });
    const b = sel.select("facts", pool, { families: { fact: 6 } });
    expect(a.id).not.toBe(b.id);
  });

  it("keeps the ladder free of data-dropping variants", () => {
    const sel = new Selector(catalog, theme, 1);
    // 6 amenities: cap-4 rungs (feature, ledger) drop 2 items (−80) — far below the
    // winner − THEME_TONE ladder gate — so the packer can swap safely without data loss.
    const picked = sel.select(
      "amenities",
      ["amenities-chips", "amenities-badge-wall", "amenities-columns", "amenities-feature", "amenities-ledger"],
      { families: { amenity: 6 } },
    );
    for (const rung of picked.ladder) {
      expect(["amenities-feature", "amenities-ledger"]).not.toContain(rung);
    }
  });
});
