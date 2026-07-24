import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { CATALOG_JSON } from "./config";

/** Types mirror the v4 skill's built library/catalog.json (build_catalog.mjs). */
export interface SlotContract {
  role: string;
  kind: "text" | "image" | "richtext";
  cardinality: "one" | "many";
  required: boolean;
  label: string;
}

export interface Variant {
  id: string;
  label: string;
  preview: string;
  /** EXPANDED html — data-repeat units already cloned to capacity, slot markers intact. */
  template: string;
  repeatGroups?: { roles: string[]; minItems: number }[];
}

export interface SectionDef {
  type: string;
  label: string;
  description: string;
  category?: string;
  defaultVariant: string;
  slots: SlotContract[];
  /** Advisory authoring metadata — real capacity comes from counting template markers. */
  capacities?: Record<string, number>;
  variants: Variant[];
}

export interface Catalog {
  sections: SectionDef[];
  byType: Record<string, SectionDef>;
  /** sha256 of the catalog file — calibration/facets staleness detection. */
  hash: string;
}

let cached: Catalog | null = null;

export function loadCatalog(): Catalog {
  if (cached) return cached;
  const raw = readFileSync(CATALOG_JSON, "utf8");
  const sections = JSON.parse(raw) as SectionDef[];
  cached = {
    sections,
    byType: Object.fromEntries(sections.map((s) => [s.type, s])),
    hash: `sha256:${createHash("sha256").update(raw).digest("hex")}`,
  };
  return cached;
}

export function variantOf(catalog: Catalog, type: string, id: string): Variant | undefined {
  return catalog.byType[type]?.variants.find((v) => v.id === id);
}

const capacityCache = new Map<string, number>();

/** Per-role capacity of a variant = how many `data-slot-role="<role>"` markers its expanded
 * template carries — the exact counting plan_auto.mjs:66-69 and plan_repair.mjs do. */
export function roleCapacity(catalog: Catalog, type: string, variantId: string, role: string): number {
  const key = `${type}/${variantId}#${role}`;
  const hit = capacityCache.get(key);
  if (hit !== undefined) return hit;
  const variant = variantOf(catalog, type, variantId);
  const count = variant
    ? (variant.template.match(new RegExp(`data-slot-role="${role.replace(".", "\\.")}"`, "g")) || []).length
    : 0;
  capacityCache.set(key, count);
  return count;
}

/** All roles a variant's template actually carries (marker scan, deduped). */
export function variantRoles(variant: Variant): string[] {
  return [...new Set([...variant.template.matchAll(/data-slot-role="([^"]+)"/g)].map((m) => m[1]!))];
}
