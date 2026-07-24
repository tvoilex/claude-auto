// Build the synthetic calibration battery: one section per page on a TALL page (60in) so
// flex-shrink never compresses anything and every section measures its NATURAL height.
// Bleed is never set (a bleed section is full-page by definition — no model needed).
import type { Catalog, SectionDef, Variant } from "../catalog";
import { roleCapacity, variantRoles } from "../catalog";
import { DEFAULT_TOKENS } from "../geometry";
import { synthContent } from "./synth";

export interface SampleDescriptor {
  type: string;
  variantId: string;
  /** Dominant repeat family this sample varies (e.g. "fact"), null for fixed-content variants. */
  family: string | null;
  items: number;
  proseChars: number;
  /** Measured natural height, joined in by run.ts after the render. */
  hPx?: number;
}

const PROSE_MID = 600;
const PROSE_VOLUMES = [150, 1200];

/** The repeat family whose capacity dominates the variant (most markers), from its
 * repeatGroups when present, else from many-role markers directly. */
export function dominantFamily(def: SectionDef, variant: Variant, catalog: Catalog): { family: string; cap: number } | null {
  const manyRoles = new Set(def.slots.filter((s) => s.cardinality === "many").map((s) => s.role));
  const present = variantRoles(variant).filter((r) => manyRoles.has(r));
  if (!present.length) return null;
  const byFamily = new Map<string, number>();
  for (const role of present) {
    const family = role.split(".")[0]!;
    const cap = roleCapacity(catalog, def.type, variant.id, role);
    byFamily.set(family, Math.max(byFamily.get(family) ?? 0, cap));
  }
  const [family, cap] = [...byFamily.entries()].sort((a, b) => b[1] - a[1])[0]!;
  return cap > 0 ? { family, cap } : null;
}

/** Sample volumes for one variant: dominant repeat family at {2, mid, cap} with prose at
 * the midpoint, plus prose extremes at the mid item volume when a body slot exists.
 * ≤5 samples per variant. */
export function samplesForVariant(catalog: Catalog, def: SectionDef, variant: Variant): SampleDescriptor[] {
  const dom = dominantFamily(def, variant, catalog);
  const hasProse = variantRoles(variant).includes("copy.body");
  const base = { type: def.type, variantId: variant.id };
  const samples: SampleDescriptor[] = [];
  if (dom) {
    const volumes = [...new Set([Math.min(2, dom.cap), Math.ceil(dom.cap / 2), dom.cap])].sort((a, b) => a - b);
    for (const items of volumes) {
      samples.push({ ...base, family: dom.family, items, proseChars: hasProse ? PROSE_MID : 0 });
    }
    if (hasProse) {
      const mid = Math.ceil(dom.cap / 2);
      for (const proseChars of PROSE_VOLUMES) samples.push({ ...base, family: dom.family, items: mid, proseChars });
    }
  } else if (hasProse) {
    for (const proseChars of [PROSE_VOLUMES[0]!, PROSE_MID, PROSE_VOLUMES[1]!]) {
      samples.push({ ...base, family: null, items: 0, proseChars });
    }
  } else {
    samples.push({ ...base, family: null, items: 0, proseChars: 0 });
  }
  return samples;
}

export interface CalibrationDoc {
  plan: unknown;
  /** descriptors[i] describes the section on page i+1 of this doc. */
  descriptors: SampleDescriptor[];
}

export const PAGES_PER_DOC = 50;

/** Whole-library battery, chunked into multi-page docs. */
export function buildBattery(catalog: Catalog): CalibrationDoc[] {
  const all: SampleDescriptor[] = [];
  for (const def of catalog.sections) {
    for (const variant of def.variants) {
      all.push(...samplesForVariant(catalog, def, variant));
    }
  }
  const docs: CalibrationDoc[] = [];
  for (let i = 0; i < all.length; i += PAGES_PER_DOC) {
    const chunk = all.slice(i, i + PAGES_PER_DOC);
    docs.push({
      descriptors: chunk,
      plan: {
        title: `Calibration ${i / PAGES_PER_DOC + 1}`,
        // Tall page: sections keep natural height (flex children would otherwise shrink
        // to fit 11in); width stays true 8.5in so text wrap points are realistic.
        page: { width: "8.5in", height: "60in" },
        brand: { tokens: DEFAULT_TOKENS, fontFace: "" },
        pages: chunk.map((d) => {
          const def = catalog.byType[d.type]!;
          const variant = def.variants.find((v) => v.id === d.variantId)!;
          return {
            sections: [
              {
                type: d.type,
                variant: d.variantId,
                content: synthContent(def, variant, { items: d.items, proseChars: d.proseChars }),
              },
            ],
          };
        }),
      },
    });
  }
  return docs;
}
