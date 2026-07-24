// Mechanical style facets from variant templates + the type's contract styles.css.
// Objective facets (tone, photoTreatment) are authoritative here; the optional LLM pass
// refines only the subjective ones (density, structure).
import { readFileSync } from "node:fs";
import { join } from "node:path";
import type { Catalog, SectionDef, Variant } from "../catalog";
import { roleCapacity, variantRoles } from "../catalog";
import { LIBRARY_DIR } from "../config";
import { BLEED_CAPABLE } from "../constants";
import { loadCalibration } from "../heights";

export type Density = "airy" | "regular" | "dense";
export type Tone = "light" | "dark" | "accent-band";
export type Structure = "rule-led" | "card-led" | "typographic" | "grid" | "full-bleed";
export type PhotoTreatment = "none" | "inset" | "framed" | "full-bleed" | "duotone";

export interface VariantFacets {
  density: Density;
  tone: Tone;
  structure: Structure;
  photoTreatment: PhotoTreatment;
  source: "heuristic" | "heuristic+llm" | "hand";
}

interface CssRule {
  selector: string;
  decls: string;
}

const cssCache = new Map<string, CssRule[]>();

/** Naive flat-CSS rule list for one type's styles.css (contract css carries no nested rules). */
function typeRules(type: string): CssRule[] {
  const hit = cssCache.get(type);
  if (hit) return hit;
  let rules: CssRule[] = [];
  try {
    const css = readFileSync(join(LIBRARY_DIR, "sections", type, "styles.css"), "utf8")
      .replace(/\/\*[\s\S]*?\*\//g, "");
    rules = [...css.matchAll(/([^{}]+)\{([^{}]*)\}/g)].map((m) => ({
      selector: m[1]!.trim(),
      decls: m[2]!.trim(),
    }));
  } catch {
    /* type without styles — facets fall back to template-only heuristics */
  }
  cssCache.set(type, rules);
  return rules;
}

/** data-type tokens present in a variant's template — the keys its CSS rules select on. */
function dataTypesOf(variant: Variant): string[] {
  return [...new Set([...variant.template.matchAll(/data-type="([^"]+)"/g)].map((m) => m[1]!))];
}

/** Rules whose selector targets one of this variant's data-type boxes. */
function rulesFor(type: string, variant: Variant): CssRule[] {
  const tokens = dataTypesOf(variant);
  return typeRules(type).filter((r) => tokens.some((t) => r.selector.includes(`data-type="${t}"`)));
}

function toneOf(type: string, variant: Variant): Tone {
  // A full-bleed photo cover reads as a heavy/dark field next to white pages.
  if (BLEED_CAPABLE.has(`${type}/${variant.id}`)) return "dark";
  const rules = rulesFor(type, variant);
  if (rules.some((r) => /background[^;]*var\(--tpl-dark\b/.test(r.decls))) return "dark";
  // Accent tone only when the ACCENT field is the variant's root box — a small accent chip
  // or rule inside an otherwise-light section does not make it an accent band.
  const rootToken = variant.template.match(/data-type="([^"]+)"/)?.[1];
  const accentRoot =
    rootToken &&
    rules.some(
      (r) => r.selector.includes(`data-type="${rootToken}"`) && /background[^;]*var\(--tpl-accent\b/.test(r.decls),
    );
  return accentRoot ? "accent-band" : "light";
}

function structureOf(catalog: Catalog, def: SectionDef, variant: Variant): Structure {
  if (BLEED_CAPABLE.has(`${def.type}/${variant.id}`)) return "full-bleed";
  const rules = rulesFor(def.type, variant);
  const imageSlots = variantRoles(variant).filter(
    (r) => (def.slots.find((s) => s.role === r)?.kind ?? "text") === "image",
  );
  const gridRule = rules.find((r) => /grid-template-columns/.test(r.decls));
  const gridSpec = gridRule ? (gridRule.decls.match(/grid-template-columns\s*:\s*([^;]+)/)?.[1] ?? "") : "";
  const repeatCols = gridSpec.match(/repeat\(\s*(\d+)/);
  const gridCols = repeatCols
    ? Number(repeatCols[1])
    : gridSpec.split(/\s+(?![^(]*\))/).filter((t) => /fr|px|%|minmax|auto/.test(t)).length;
  const repeatUnits = Math.max(
    ...(variant.repeatGroups ?? []).flatMap((g) =>
      g.roles.map((role) => roleCapacity(catalog, def.type, variant.id, role)),
    ),
    0,
  );
  // Photo grids classify as grid regardless of hairline detailing on their cells.
  if (imageSlots.length >= 2 && gridCols >= 2) return "grid";
  const surfaceCards =
    repeatUnits >= 3 &&
    rules.some((r) => /background[^;]*var\(--tpl-surface\b|border[^;]*var\(--tpl-line\b.*radius|box-shadow/.test(r.decls));
  if (surfaceCards) return "card-led";
  const hairlineRows =
    repeatUnits >= 3 && rules.some((r) => /border-(top|bottom)[^;]*var\(--tpl-line\b/.test(r.decls));
  if (hairlineRows) return "rule-led";
  if (gridCols >= 3) return "grid";
  if (!imageSlots.length && repeatUnits < 3) return "typographic";
  return gridCols === 2 ? "grid" : "rule-led";
}

function photoTreatmentOf(def: SectionDef, variant: Variant): PhotoTreatment {
  const imageRoles = variantRoles(variant).filter(
    (r) => (def.slots.find((s) => s.role === r)?.kind ?? "text") === "image",
  );
  if (!imageRoles.length) return "none";
  const rules = rulesFor(def.type, variant);
  if (rules.some((r) => /(^|;)\s*filter\s*:|mix-blend-mode/.test(r.decls))) return "duotone";
  if (BLEED_CAPABLE.has(`${def.type}/${variant.id}`)) return "full-bleed";
  if (rules.some((r) => /img[^{]*$/.test(r.selector) === false && /padding[^;]*;.*border|border[^;]*var\(--tpl-line\b/.test(r.decls) && /background[^;]*var\(--tpl-surface\b/.test(r.decls)))
    return "framed";
  return "inset";
}

function densityOf(catalog: Catalog, def: SectionDef, variant: Variant): number {
  // Content units per rendered pixel at mid volume — terciled per type by the caller.
  const calibration = loadCalibration();
  const entry = calibration?.variants[`${def.type}/${variant.id}`];
  const roles = variantRoles(variant);
  const capacity = roles.reduce((a, r) => a + roleCapacity(catalog, def.type, variant.id, r), 0);
  const midH =
    entry && entry.samples.length
      ? entry.samples[Math.floor(entry.samples.length / 2)]!.hPx
      : 400;
  return capacity / Math.max(120, midH);
}

/** Heuristic facets for the whole catalog. Density terciles are computed within each type
 * (an airy hero and an airy facts table are different absolute densities). */
export function heuristicFacets(catalog: Catalog): Record<string, VariantFacets> {
  const out: Record<string, VariantFacets> = {};
  for (const def of catalog.sections) {
    const scored = def.variants.map((v) => ({ v, score: densityOf(catalog, def, v) }));
    const sorted = [...scored].sort((a, b) => a.score - b.score);
    const tercile = (v: Variant): Density => {
      const idx = sorted.findIndex((s) => s.v.id === v.id);
      const third = sorted.length / 3;
      return idx < third ? "airy" : idx < 2 * third ? "regular" : "dense";
    };
    for (const { v } of scored) {
      out[`${def.type}/${v.id}`] = {
        density: tercile(v),
        tone: toneOf(def.type, v),
        structure: structureOf(catalog, def, v),
        photoTreatment: photoTreatmentOf(def, v),
        source: "heuristic",
      };
    }
  }
  return out;
}
