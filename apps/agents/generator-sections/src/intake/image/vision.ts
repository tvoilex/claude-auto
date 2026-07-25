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
import { SchemaError, coerceImageArgs, slugify, suitabilityFromName } from "../coerce";
import { imageFacetSchema, type ImageFacet, type LaneResult, type SourceFile } from "../types";

const VISION_PROMPT = `You look at ONE photograph from a commercial property pile and describe what it can be USED for.

- subject: what it shows, in a few words. Concrete: "glass office tower from the plaza", not "a building".
- orientation: the frame's shape.
- cropSafe: true only when the subject survives an aggressive crop — nothing critical near the edges.
  A bleed cover crops hard, so this is the field that decides whether the shot can be one.
- suitability: every role it could legitimately fill. A floor plan is "floorplan", a street map is
  "map", a logo is "logo", a headshot is "portrait", a blurred or broken frame is "unusable".
- alt: one sentence a screen reader would read.
- slug: what you would NAME this file — kebab-case, no extension, a few words. "IMG_4823.png" tells a
  reader nothing; "level-12-floor-plan" tells them everything. It names the file for a human; it never
  decides which section the shot goes in — suitability does that.
- dedupeKey: a short signature of subject + framing, so two near-identical frames collapse. Same
  scene from the same angle = same key.

Report through submit_lane_result and nothing else.`;

const MIME: Record<string, string> = { jpg: "image/jpeg", jpeg: "image/jpeg", png: "image/png", webp: "image/webp" };

/** What one vision call yields: the facets, plus any repair the boundary had to make. */
export interface Described {
  facets: ImageFacet[];
  notes: string[];
}

export interface VisionDeps {
  /** Injected facet producer, so the lane is testable with frozen responses and no API key. */
  describe?: (file: SourceFile) => Promise<ImageFacet[] | Described>;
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
    const described = await describe(file);
    const { facets, notes } = Array.isArray(described) ? { facets: described, notes: [] as string[] } : described;
    if (!facets.length) throw new SchemaError("the vision call returned no facets");
    return { isError: false, sourceId: file.sourceId, fragments: facets, partial: notes.length > 0, warnings: notes };
  } catch (e) {
    if (e instanceof RepeatableError) throw e;
    const message = e instanceof Error ? e.message : String(e);
    logEvent({ event: "lane.vision_failed", node: "image-lane", sourceId: file.sourceId, level: "warn", message });
    // A schema failure is NOT transient: the model will answer the same way on every retry, and the
    // observed cost of treating it as one was three real images — a floor plan, a site map and a
    // skyline strip — dropped from a pile that contained them. The filename still routes the image
    // correctly, so degrade to that and keep the file.
    if (e instanceof SchemaError) {
      return {
        isError: false,
        sourceId: file.sourceId,
        fragments: [heuristicFacet(file, "not described — the vision reply did not fit the lane schema")],
        partial: true,
        warnings: [`the vision call did not fit the lane schema (${clipReason(message)}) — facets inferred from the filename instead`],
      };
    }
    // A corrupt image will never decode, so it is reported and skipped. Everything else — a 429, a
    // 500, a socket hang-up — is thrown so the node's retryPolicy retries it with backoff.
    if (/invalid image|unsupported image|decode|corrupt/i.test(message)) {
      return { isError: true, sourceId: file.sourceId, code: "CORRUPT", reason: message.slice(0, 300), isRepeatable: false };
    }
    throw new RepeatableError(/429|rate.?limit/i.test(message) ? "RATE_LIMIT" : "PROVIDER_ERROR", message);
  }
}

const clipReason = (message: string) => (message.length > 120 ? `${message.slice(0, 119)}…` : message);

/**
 * What the filename alone supports. Deliberately low-confidence and marked partial.
 *
 * `why` states which of the two ways we got here: no key at all, or a vision reply that could not be
 * salvaged. Claiming "no vision call" after making one would be a lie in the record.
 */
export function heuristicFacet(file: SourceFile, why?: string): ImageFacet {
  const suitability = suitabilityFromName(file.name);
  return {
    path: file.sourceId,
    sourceId: file.sourceId,
    subject: `${file.name} (${why ?? "not looked at — no vision call"})`,
    orientation: "landscape",
    cropSafe: false, // never claim crop-safety unseen: a bad bleed hero is a ruined cover
    suitability,
    alt: file.name.replace(/[-_]+/g, " ").replace(/\.\w+$/, ""),
    // Nobody looked at it, so the only honest name is the one it arrived with.
    slug: slugify(file.name, file.name),
    dedupeKey: `file:${file.sha256.slice(0, 12)}`,
    seen: false,
    confidence: 0.3,
  };
}

async function modelDescribe(file: SourceFile): Promise<Described> {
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
  if (!call) throw new SchemaError("the vision worker answered without submit_lane_result");

  // Repair first, then validate. A 240-character subject and a missing dedupeKey are mechanical
  // faults; rejecting the envelope over them threw away three real images on a live run.
  const { args, notes } = coerceImageArgs(call.args, file);
  const parsed = imageLaneResultSchema.safeParse(args);
  if (!parsed.success) throw new SchemaError(`submit_lane_result did not validate: ${parsed.error.issues.map((i) => i.message).join("; ")}`);

  const facets: ImageFacet[] = [];
  for (const raw of parsed.data.facets) {
    // path and sourceId are OURS: a worker cannot re-attribute a facet to another file.
    const facet = imageFacetSchema.safeParse({ ...raw, path: file.sourceId, sourceId: file.sourceId });
    if (facet.success) facets.push(facet.data);
  }
  if (!facets.length) throw new SchemaError("no facet survived validation");
  return { facets, notes };
}
