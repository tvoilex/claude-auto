// pnpm --filter @composer/generator-sections facets [--llm]
// Heuristic facet tags for every variant (always), optionally refined by the vision pass.
// Existing entries with source:"hand" are never overwritten — hand corrections survive.
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { loadCatalog } from "../catalog";
import { DATA_DIR, FACETS_JSON, assertScriptsPresent, getProvider, requireApiKey } from "../config";
import { heuristicFacets, type VariantFacets } from "./heuristics";
import { llmRefine } from "./llm";

interface FacetsFile {
  catalogHash: string;
  generatedAt: string;
  variants: Record<string, VariantFacets>;
}

assertScriptsPresent();
const withLlm = process.argv.includes("--llm");
const catalog = loadCatalog();

const previous: FacetsFile | null = existsSync(FACETS_JSON)
  ? (JSON.parse(readFileSync(FACETS_JSON, "utf8")) as FacetsFile)
  : null;

let variants = heuristicFacets(catalog);

// Hand-tagged entries survive regeneration verbatim.
let handKept = 0;
for (const [key, entry] of Object.entries(previous?.variants ?? {})) {
  if (entry.source === "hand" && variants[key]) {
    variants[key] = entry;
    handKept++;
  }
}

if (withLlm) {
  requireApiKey(getProvider());
  console.error("refining density/structure with the vision pass …");
  variants = await llmRefine(variants);
}

mkdirSync(DATA_DIR, { recursive: true });
const file: FacetsFile = { catalogHash: catalog.hash, generatedAt: new Date().toISOString(), variants };
writeFileSync(FACETS_JSON, JSON.stringify(file, null, 2));

const counts = { tone: {} as Record<string, number>, structure: {} as Record<string, number>, density: {} as Record<string, number> };
for (const f of Object.values(variants)) {
  counts.tone[f.tone] = (counts.tone[f.tone] ?? 0) + 1;
  counts.structure[f.structure] = (counts.structure[f.structure] ?? 0) + 1;
  counts.density[f.density] = (counts.density[f.density] ?? 0) + 1;
}
console.log(`tagged ${Object.keys(variants).length} variants${handKept ? ` (${handKept} hand entries kept)` : ""}${withLlm ? " (llm-refined)" : ""}`);
console.log(`  tone: ${JSON.stringify(counts.tone)}`);
console.log(`  structure: ${JSON.stringify(counts.structure)}`);
console.log(`  density: ${JSON.stringify(counts.density)}`);
console.log(`wrote ${FACETS_JSON}`);
