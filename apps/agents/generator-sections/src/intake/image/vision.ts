// The image lane's worker: one vision call per image, no batching (there is no budget ceiling, and
// a contact sheet costs accuracy for nothing).
//
// It returns FACETS, not prose: subject, orientation, crop-safety, which roles the shot could fill,
// alt text, and a dedupe signature. Those are the things a layout decision actually needs — a bleed
// hero needs a crop-safe landscape shot, and no amount of narrative description substitutes.
import { readFileSync } from "node:fs";
import { HumanMessage, SystemMessage } from "@langchain/core/messages";
import { hasApiKey, makeModel } from "../../config";
import { logEvent } from "../../log";
import { recordVisionCall, underNode } from "../../usage";
import { imageLaneResultSchema, submitImageLaneResult } from "../../tools/submit_lane_result";
import { RepeatableError } from "../text/parse";
import { imageFacetSchema, type ImageFacet, type LaneResult, type SourceFile } from "../types";

const VISION_PROMPT = `You look at ONE photograph from a commercial property pile and describe what it can be USED for.

- subject: what it shows, in a few words. Concrete: "glass office tower from the plaza", not "a building".
- orientation: the frame's shape.
- cropSafe: true only when the subject survives an aggressive crop — nothing critical near the edges.
  A bleed cover crops hard, so this is the field that decides whether the shot can be one.
- suitability: every role it could legitimately fill. A floor plan is "floorplan", a street map is
  "map", a logo is "logo", a headshot is "portrait", a blurred or broken frame is "unusable".
- alt: one sentence a screen reader would read.
- dedupeKey: a short signature of subject + framing, so two near-identical frames collapse. Same
  scene from the same angle = same key.

Report through submit_lane_result and nothing else.`;

const MIME: Record<string, string> = { jpg: "image/jpeg", jpeg: "image/jpeg", png: "image/png", webp: "image/webp" };

export interface VisionDeps {
  /** Injected facet producer, so the lane is testable with frozen responses and no API key. */
  describe?: (file: SourceFile) => Promise<ImageFacet[]>;
}

export async function runImageWorker(file: SourceFile, deps: VisionDeps = {}): Promise<LaneResult> {
  const mime = MIME[file.ext];
  if (!mime) {
    return { isError: true, sourceId: file.sourceId, code: "UNSUPPORTED_FORMAT", reason: `.${file.ext} is not an image format v1 reads`, isRepeatable: false };
  }

  const describe = deps.describe ?? (hasApiKey() ? modelDescribe : null);
  if (!describe) {
    // Keyless: the filename and the bytes are all there is, and saying so honestly beats inventing
    // a subject. The heuristic facet still routes a map/plan/logo correctly, which is what the
    // planner's own image handling has always relied on.
    return { isError: false, sourceId: file.sourceId, fragments: [heuristicFacet(file)], partial: true, warnings: ["no vision call — facets inferred from the filename"] };
  }

  try {
    const facets = await describe(file);
    if (!facets.length) throw new RepeatableError("EMPTY", "the vision call returned no facets");
    return { isError: false, sourceId: file.sourceId, fragments: facets, partial: false, warnings: [] };
  } catch (e) {
    if (e instanceof RepeatableError) throw e;
    const message = e instanceof Error ? e.message : String(e);
    logEvent({ event: "lane.vision_failed", node: "image-lane", sourceId: file.sourceId, level: "warn", message });
    // A corrupt image will never decode, so it is reported and skipped. Everything else — a 429, a
    // 500, a socket hang-up — is thrown so the node's retryPolicy retries it with backoff.
    if (/invalid image|unsupported image|decode|corrupt/i.test(message)) {
      return { isError: true, sourceId: file.sourceId, code: "CORRUPT", reason: message.slice(0, 300), isRepeatable: false };
    }
    throw new RepeatableError(/429|rate.?limit/i.test(message) ? "RATE_LIMIT" : "PROVIDER_ERROR", message);
  }
}

/** What the filename alone supports. Deliberately low-confidence and marked partial. */
export function heuristicFacet(file: SourceFile): ImageFacet {
  const name = file.name.toLowerCase();
  const suitability: ImageFacet["suitability"] = /map/.test(name)
    ? ["map"]
    : /plan|floor/.test(name)
      ? ["floorplan"]
      : /logo|mark|wordmark/.test(name)
        ? ["logo"]
        : ["hero", "gallery"];
  return {
    path: file.sourceId,
    sourceId: file.sourceId,
    subject: `${file.name} (not looked at — no vision call)`,
    orientation: "landscape",
    cropSafe: false, // never claim crop-safety unseen: a bad bleed hero is a ruined cover
    suitability,
    alt: file.name.replace(/[-_]+/g, " ").replace(/\.\w+$/, ""),
    dedupeKey: `file:${file.sha256.slice(0, 12)}`,
    confidence: 0.3,
  };
}

async function modelDescribe(file: SourceFile): Promise<ImageFacet[]> {
  const mime = MIME[file.ext]!;
  const model = makeModel({ role: "vision", maxTokens: 2048 }).bindTools([submitImageLaneResult], {
    tool_choice: submitImageLaneResult.name,
  });
  recordVisionCall();
  const dataUri = `data:${mime};base64,${readFileSync(file.path).toString("base64")}`;
  const response = await underNode("image-lane", () =>
    model.invoke([
    new SystemMessage(VISION_PROMPT),
    new HumanMessage({
      content: [
        { type: "text", text: `Image "${file.name}" (sourceId "${file.sourceId}").` },
        { type: "image_url", image_url: { url: dataUri } },
      ],
    }),
  ]),
  );

  const call = response.tool_calls?.[0];
  if (!call) throw new Error("the vision worker answered without submit_lane_result — schema failure");
  const parsed = imageLaneResultSchema.safeParse(call.args);
  if (!parsed.success) throw new Error(`submit_lane_result did not validate: ${parsed.error.issues.map((i) => i.message).join("; ")}`);

  const facets: ImageFacet[] = [];
  for (const raw of parsed.data.facets) {
    // path and sourceId are OURS: a worker cannot re-attribute a facet to another file.
    const facet = imageFacetSchema.safeParse({ ...raw, path: file.sourceId, sourceId: file.sourceId });
    if (facet.success) facets.push(facet.data);
  }
  return facets;
}
