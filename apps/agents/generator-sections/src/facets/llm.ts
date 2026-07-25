// Optional vision refinement (--llm): renders variant sheets at real page width, screenshots
// them, and asks the model to re-judge the SUBJECTIVE facets (density, structure) per variant.
// Objective facets (tone, photoTreatment) stay heuristic-authoritative. One structured call
// per batch of pages; failures leave the heuristic values in place.
import { mkdirSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { HumanMessage } from "@langchain/core/messages";
import { z } from "zod";
import { loadCatalog } from "../catalog";
import { CALIBRATE_TIMEOUT_MS, COMPOSE_MJS, PKG_DIR, RENDER_CHECK_MJS, makeModel } from "../config";
import { DEFAULT_TOKENS } from "../geometry";
import { runNode } from "../spawn";
import { synthContent } from "../calibrate/synth";
import { dominantFamily } from "../calibrate/plans";
import type { VariantFacets } from "./heuristics";

const PAGES_PER_BATCH = 16;

const judgeSchema = z.object({
  variants: z.array(
    z.object({
      key: z.string().describe('The "type/variant-id" key printed on the page'),
      density: z.enum(["airy", "regular", "dense"]),
      structure: z.enum(["rule-led", "card-led", "typographic", "grid", "full-bleed"]),
    }),
  ),
});

/** Refine density/structure for every variant via rendered previews. Mutates and returns
 * `facets`; entries the model skips (or batches that fail) keep their heuristic values. */
export async function llmRefine(facets: Record<string, VariantFacets>): Promise<Record<string, VariantFacets>> {
  const catalog = loadCatalog();
  const keys = Object.keys(facets).filter((k) => facets[k]!.source !== "hand");
  const workDir = join(PKG_DIR, ".facets-work");
  rmSync(workDir, { recursive: true, force: true });
  mkdirSync(workDir, { recursive: true });

  // A vision call, so the vision tier: `makeModel()` with no role resolves to the MECHANICAL default,
  // which on OpenAI is the small model reading rendered page images.
  const model = makeModel({ role: "vision" }).withStructuredOutput(judgeSchema);
  for (let start = 0; start < keys.length; start += PAGES_PER_BATCH) {
    const batch = keys.slice(start, start + PAGES_PER_BATCH);
    const dir = join(workDir, `batch-${start / PAGES_PER_BATCH + 1}`);
    mkdirSync(dir, { recursive: true });
    const plan = {
      title: "Facet sheet",
      page: { width: "8.5in", height: "11in" },
      brand: { tokens: DEFAULT_TOKENS, fontFace: "" },
      pages: batch.map((key) => {
        const [type, variantId] = [key.slice(0, key.indexOf("/")), key.slice(key.indexOf("/") + 1)];
        const def = catalog.byType[type]!;
        const variant = def.variants.find((v) => v.id === variantId)!;
        const dom = dominantFamily(def, variant, catalog);
        return {
          label: key,
          sections: [
            {
              type,
              variant: variantId,
              content: synthContent(def, variant, {
                items: dom ? Math.ceil(dom.cap / 2) : 0,
                proseChars: 500,
              }),
            },
          ],
        };
      }),
    };
    const planPath = join(dir, "plan.json");
    const htmlPath = join(dir, "sheet.html");
    writeFileSync(planPath, JSON.stringify(plan));
    const compose = await runNode(COMPOSE_MJS, [planPath, htmlPath], { timeoutMs: CALIBRATE_TIMEOUT_MS });
    if (compose.code !== 0) {
      console.error(`  batch ${start / PAGES_PER_BATCH + 1}: compose failed — keeping heuristics`);
      continue;
    }
    const render = await runNode(RENDER_CHECK_MJS, [htmlPath, join(dir, "page")], { timeoutMs: CALIBRATE_TIMEOUT_MS });
    if (render.code !== 0) {
      console.error(`  batch ${start / PAGES_PER_BATCH + 1}: render failed — keeping heuristics`);
      continue;
    }
    const pngs = readdirSync(dir)
      .filter((f) => /^page-p\d+\.png$/.test(f))
      .sort((a, b) => Number(a.match(/\d+/)![0]) - Number(b.match(/\d+/)![0]));
    const content: ({ type: "text"; text: string } | { type: "image_url"; image_url: { url: string } })[] = [
      {
        type: "text",
        text:
          "Each image is one brochure section variant rendered with neutral tokens; the page label under the top-left is its key, listed here in order: " +
          batch.join(", ") +
          ". For EACH key judge two facets. density: how much whitespace vs content the section reads with (airy = generous whitespace, dense = tightly packed). structure: the dominant visual organization (rule-led = hairline rows/rules, card-led = boxed cards on surfaces, typographic = type only, grid = strict multi-column grid, full-bleed = one edge-to-edge image field). Return every key.",
      },
    ];
    for (const [i, png] of pngs.entries()) {
      if (i >= batch.length) break;
      const b64 = (await import("node:fs")).readFileSync(join(dir, png)).toString("base64");
      content.push({ type: "image_url", image_url: { url: `data:image/png;base64,${b64}` } });
    }
    try {
      const result = await model.invoke([new HumanMessage({ content })]);
      for (const judged of result.variants) {
        const entry = facets[judged.key];
        if (!entry || entry.source === "hand") continue;
        entry.density = judged.density;
        entry.structure = judged.structure;
        entry.source = "heuristic+llm";
      }
      console.error(`  batch ${start / PAGES_PER_BATCH + 1}: refined ${result.variants.length} variant(s)`);
    } catch (e) {
      console.error(`  batch ${start / PAGES_PER_BATCH + 1}: judge call failed (${e instanceof Error ? e.message : e}) — keeping heuristics`);
    }
  }
  rmSync(workDir, { recursive: true, force: true });
  return facets;
}
