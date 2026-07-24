// Scored variant selection — the replacement for plan_auto's seeded pick(). Pools remain
// the eligibility filter (they encode content-shape facts); within a pool every candidate
// is scored and the argmax wins. The fnv1a jitter is strictly a tiebreak: its amplitude is
// smaller than any real penalty, so it only decides between otherwise-equal variants.
import { readFileSync } from "node:fs";
import { FACETS_JSON } from "../config";
import type { Catalog } from "../catalog";
import { roleCapacity, variantRoles } from "../catalog";
import { predictHeight } from "../heights";
import { USABLE_PX } from "../geometry";
import type { VariantFacets } from "../facets/heuristics";
import { fnv1a } from "./theme";
import type { Theme } from "./types";

/** Named score weights — dropped data dominates everything; jitter breaks exact ties only. */
export const W = {
  DROPPED_ITEM: 40,
  HOLLOW_CELL: 6,
  THEME_TONE: 25,
  THEME_STRUCTURE: 10,
  ADJ_DARK_PAIR: 30,
  ADJ_SAME_STRUCT: 12,
  FAMILY_REUSE: 8,
  HEIGHT_MISFIT: 15,
  JITTER_MAX: 1,
} as const;

export interface FacetsFile {
  catalogHash: string;
  variants: Record<string, VariantFacets>;
}

export function loadFacets(): FacetsFile | null {
  try {
    return JSON.parse(readFileSync(FACETS_JSON, "utf8")) as FacetsFile;
  } catch {
    return null;
  }
}

export interface SelectOpts {
  /** Actual content cardinality per repeat family, e.g. { fact: 9 }. */
  families?: Record<string, number>;
  proseChars?: number;
  /** Preferred natural height, when the builder knows the page context. */
  targetPx?: number;
  /** Salt for the jitter so two same-type selections in one document differ. */
  salt?: number;
}

export interface Selection {
  id: string;
  hPx: number | null;
  volumes: { items: number; proseChars: number };
  /** Eligible same-pool alternatives sorted by predicted height (packer ladder). */
  ladder: string[];
}

const stem = (id: string) => id.replace(/-[a-z]$/, "");

/** Stateful selector for ONE document: tracks used variants, family stems, the previously
 * placed section's facets (adjacency), and the spent dark budget. */
export class Selector {
  private used = new Set<string>();
  private usedStems = new Set<string>();
  private darkCount = 0;
  private prevFacets: VariantFacets | null = null;
  readonly facetsStale: boolean;
  private facets: Record<string, VariantFacets>;

  constructor(
    private catalog: Catalog,
    private theme: Theme,
    private seed: number,
  ) {
    const file = loadFacets();
    this.facets = file?.variants ?? {};
    this.facetsStale = !!file && file.catalogHash !== catalog.hash;
  }

  /** Mark a variant used without scoring (fixed picks like contact-footer). */
  markUsed(type: string, id: string): void {
    this.used.add(id);
    this.usedStems.add(stem(id));
    const facets = this.facets[`${type}/${id}`];
    if (facets?.tone === "dark") this.darkCount++;
    this.prevFacets = facets ?? null;
  }

  isUsed(id: string): boolean {
    return this.used.has(id);
  }

  /** Penalty-sum score (negated) + jitter for one candidate. Exported for tests via select(). */
  private scoreOf(type: string, id: string, opts: SelectOpts): { score: number; hPx: number | null; items: number } {
    const key = `${type}/${id}`;
    const families = opts.families ?? {};
    const proseChars = opts.proseChars ?? 0;

    let dropped = 0;
    let hollow = 0;
    let domItems = 0;
    for (const [family, n] of Object.entries(families)) {
      const def = this.catalog.byType[type];
      const familyRoles = def
        ? [...new Set(variantRoles(this.catalog.byType[type]!.variants.find((v) => v.id === id)!)
            .filter((r) => r.startsWith(`${family}.`)))]
        : [];
      const cap = familyRoles.length
        ? Math.max(...familyRoles.map((r) => roleCapacity(this.catalog, type, id, r)))
        : 0;
      dropped += Math.max(0, n - cap);
      const imageFamily = familyRoles.some(
        (r) => (def?.slots.find((s) => s.role === r)?.kind ?? "text") === "image",
      );
      if (imageFamily) hollow += Math.max(0, cap - n);
      domItems = Math.max(domItems, Math.min(n, cap));
    }

    const facets = this.facets[key];
    let toneMiss = 0;
    let structMiss = 0;
    let darkPair = 0;
    let structPair = 0;
    if (facets) {
      if (facets.tone === "dark" && this.darkCount >= this.theme.darkBudget) toneMiss = 1;
      if (
        !this.theme.structures.includes(facets.structure) &&
        facets.structure !== "typographic" &&
        facets.structure !== "full-bleed"
      )
        structMiss = 1;
      if (facets.tone === "dark" && this.prevFacets?.tone === "dark") darkPair = 1;
      if (this.prevFacets && facets.structure === this.prevFacets.structure) structPair = 1;
    }

    const familyReuse = this.usedStems.has(stem(id)) ? 1 : 0;

    const predicted = predictHeight(key, { items: domItems, proseChars });
    let misfit = 0;
    if (opts.targetPx && predicted) {
      misfit = Math.abs(predicted.hPx - opts.targetPx) / USABLE_PX;
    }

    const jitter = ((fnv1a(`${this.seed}·${type}·${id}·${opts.salt ?? 0}`) % 1000) / 1000) * W.JITTER_MAX;
    const score =
      -(
        W.DROPPED_ITEM * dropped +
        W.HOLLOW_CELL * hollow +
        W.THEME_TONE * toneMiss +
        W.THEME_STRUCTURE * structMiss +
        W.ADJ_DARK_PAIR * darkPair +
        W.ADJ_SAME_STRUCT * structPair +
        W.FAMILY_REUSE * familyReuse +
        W.HEIGHT_MISFIT * misfit
      ) + jitter;
    return { score, hPx: predicted?.hPx ?? null, items: domItems };
  }

  /** Pick the best eligible variant from `pool`, record it used, return it + its ladder. */
  select(type: string, pool: string[], opts: SelectOpts = {}): Selection {
    const avail = pool.filter((id) => !this.used.has(id));
    const from = avail.length ? avail : pool;
    const scored = from
      .filter((id) => this.catalog.byType[type]?.variants.some((v) => v.id === id))
      .map((id) => ({ id, ...this.scoreOf(type, id, opts) }))
      .sort((a, b) => b.score - a.score);
    if (!scored.length) throw new Error(`selector: empty pool for ${type} (${pool.join(", ")})`);
    const winner = scored[0]!;
    this.markUsed(type, winner.id);
    const ladder = scored
      .slice(1)
      .filter((s) => s.score > winner.score - W.THEME_TONE && s.hPx != null)
      .sort((a, b) => (a.hPx ?? 0) - (b.hPx ?? 0))
      .map((s) => s.id)
      .slice(0, 6);
    return {
      id: winner.id,
      hPx: winner.hPx,
      volumes: { items: winner.items, proseChars: opts.proseChars ?? 0 },
      ladder,
    };
  }
}
