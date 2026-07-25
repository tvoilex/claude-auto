// submit_lane_result — a lane worker's ONLY way to finish.
//
// It is bound with forced tool_choice, its args are validated against the zod schema at the tool
// boundary, and a worker turn that ends without it is not a result: it is a schema failure the lane
// retries. Free-form text from a worker is never read. THAT is what makes the context split real
// rather than conventional — a lane free to return raw page text leaks straight through the
// boundary the lane exists to create.
//
// It is a SCHEMA, not an action: it doesn't do anything, so there is no ToolNode. The worker binds
// it, makes one model call, and reads tool_calls[0].args directly. Routing it through a ToolNode
// would add a tool-execution round trip per file to invoke a function that echoes its input — the
// same contract, twice the model calls.
import { tool } from "@langchain/core/tools";
import { z } from "zod";
import { fieldFragmentSchema, imageFacetSchema, laneResultSchema, type LaneResult } from "../intake/types";

/** The text lane's envelope: field fragments only. */
export const textLaneResultSchema = z.object({
  sourceId: z.string().describe("The file this describes, exactly as given"),
  fragments: z
    .array(fieldFragmentSchema)
    .describe("Structured fragments. NEVER raw page text — if it has no target it has no home here."),
  partial: z.boolean().default(false).describe("True when you read some of the source but not all of it"),
  warnings: z.array(z.string().max(200)).default([]),
});

/** The image lane's envelope: facets only. */
export const imageLaneResultSchema = z.object({
  sourceId: z.string(),
  facets: z.array(imageFacetSchema).describe("One facet per image you were shown"),
  partial: z.boolean().default(false),
  warnings: z.array(z.string().max(200)).default([]),
});

export { laneResultSchema };
export type { LaneResult };

/** Bound to text-lane workers. The implementation echoes: the schema IS the contract. */
export const submitTextLaneResult = tool(async (input) => JSON.stringify(input), {
  name: "submit_lane_result",
  description:
    "Report what you read from ONE source as structured fragments. This is the only way to finish: prose you write outside this call is discarded.",
  schema: textLaneResultSchema,
});

/** Bound to image-lane workers. */
export const submitImageLaneResult = tool(async (input) => JSON.stringify(input), {
  name: "submit_lane_result",
  description:
    "Report what you saw in the image(s) as structured facets. This is the only way to finish: prose you write outside this call is discarded.",
  schema: imageLaneResultSchema,
});
