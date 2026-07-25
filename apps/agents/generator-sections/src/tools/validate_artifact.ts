// validate_artifact — the third tool. NO VISION: it reads the artifact's own markers and Chrome's
// measurements, so it can say WHICH field landed in the wrong section rather than "page 3 looks
// off". A model looking at a screenshot could not produce a machine-actionable finding.
//
// Like run_sections_pipeline it is a tool because callers need it by name, while the graph's
// validate node calls the function directly.
import { tool } from "@langchain/core/tools";
import { z } from "zod";
import { validateArtifact, type ValidateInput } from "../validate/audit";

export const validateArtifactSchema = z.object({
  artifactDir: z.string().describe("The run's output directory — brochure.html, plan.json, data.json and quality.json live here"),
  measure: z
    .boolean()
    .optional()
    .describe("Measure per-section geometry with headless Chrome for contiguous blank runs (default true)"),
});

export { validateArtifact };
export type { ValidateInput };

export const validateArtifactTool = tool(
  async (input) => {
    const report = await validateArtifact({ artifactDir: input.artifactDir, measure: input.measure !== false });
    return JSON.stringify(report);
  },
  {
    name: "validate_artifact",
    description:
      "Audit a composed brochure WITHOUT vision: every field the brief committed to placing appears in a type-appropriate section, no page is clipped or under-filled, no contiguous blank band, no orphaned heading, no broken image, and no authored copy states a specific the record does not support. Returns structured findings with a severity and a machine-actionable fix hint, plus one score the repair loop compares runs on.",
    schema: validateArtifactSchema,
  },
);
