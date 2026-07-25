// triage — one look at the MANIFEST, not the content.
//
// Names, mime, size and a cheap text head are enough to route a file, and staying out of the content
// is what keeps this step cheap: 40 files cost one small model call, not 40 reads. The lane split it
// produces is by modality because the two lanes are different jobs, not just different sizes —
// deterministic parsers versus a vision call, fragments versus facets, cheap tier versus vision tier.
import { SystemMessage } from "@langchain/core/messages";
import { z } from "zod";
import { hasApiKey, makeModel } from "../config";
import { underNode } from "../usage";
import { logEvent } from "../log";
import { scopeOf } from "./scan";
import { triagedSourceSchema, type SourceFile, type TriagedSource } from "./types";

const TRIAGE_PROMPT = `You route files from a dropped pile. You have the file NAMES, sizes, types and a short head of
text — never the full content. Assign each file a role and a lane.

roles
- record:     the property record itself (a property.json, a canonical data.json, a spec sheet)
- financials: rent roll, operating statement, pricing, cap-rate or NOI material
- rentroll:   a suite-by-suite or tenant-by-tenant table
- image:      a photograph, map or floor plan
- brand:      a style guide or brand manual. It can only SUGGEST which existing design system to
              use — building a design system from a PDF is a different tool's job.
- noise:      irrelevant to this property (an unrelated invoice, a desktop screenshot, a readme)

lanes
- text:  a parseable document
- image: needs a vision call
- skip:  do not read it (noise, or a format v1 does not read)

Judge from the evidence you have. A file called "rent_roll_2026.xlsx" is a rentroll in the text lane
whether or not you can see inside it. When the name says nothing, the head usually does; when neither
does, "record" for a document and "image" for a picture are the honest defaults.`;

const triageOutputSchema = z.object({
  sources: z.array(triagedSourceSchema).describe("One entry per file, in the order given"),
});

export interface TriageDeps {
  classify?: (sources: SourceFile[]) => Promise<TriagedSource[]>;
}

/** Names that say what a file is without anyone opening it. */
const NAME_PATTERNS: { role: TriagedSource["role"]; pattern: RegExp }[] = [
  { role: "rentroll", pattern: /rent.?roll|stacking|suite|vacanc|availab|tenant/i },
  { role: "financials", pattern: /financ|opex|operating|noi|cap.?rate|pricing|pro.?forma|budget|t12|income/i },
  { role: "brand", pattern: /brand|style.?guide|identity|logo.?guide/i },
  { role: "record", pattern: /property|data|record|listing|spec|offering|memorandum|om\b|flyer|brochure/i },
];

/** The deterministic routing: extension decides the lane, the name suggests the role. */
export function heuristicTriage(sources: SourceFile[]): TriagedSource[] {
  return sources.map((file) => {
    const scope = scopeOf(file.ext);
    if (!scope.inScope) {
      return { sourceId: file.sourceId, role: "noise", lane: "skip", why: scope.reason ?? `.${file.ext} is out of scope` };
    }
    if (scope.lane === "image") {
      return { sourceId: file.sourceId, role: "image", lane: "image", why: `.${file.ext} is an image` };
    }
    const named = NAME_PATTERNS.find(({ pattern }) => pattern.test(file.name));
    if (named) return { sourceId: file.sourceId, role: named.role, lane: "text", why: `the name matches /${named.pattern.source}/` };
    // The head is the next best evidence: a table of suites reads differently from a narrative.
    if (file.head && /suite|rsf|\bsf\b|rent/i.test(file.head)) {
      return { sourceId: file.sourceId, role: "rentroll", lane: "text", why: "the text head mentions suites/rent" };
    }
    return { sourceId: file.sourceId, role: "record", lane: "text", why: `a readable .${file.ext} with no stronger signal` };
  });
}

export async function triageSources(sources: SourceFile[], deps: TriageDeps = {}): Promise<TriagedSource[]> {
  if (!sources.length) return [];
  const floor = heuristicTriage(sources);
  const classify = deps.classify ?? (hasApiKey() ? modelClassify : null);
  if (!classify) return floor;

  try {
    const routed = await classify(sources);
    const byId = new Map(routed.map((r) => [r.sourceId, r]));
    // The model may refine a role, but it cannot put a file in a lane its FORMAT does not support:
    // routing a .webp into the text lane would produce a parser error, not a read.
    return floor.map((fallback) => {
      const proposed = byId.get(fallback.sourceId);
      if (!proposed) return fallback;
      const scope = scopeOf(sources.find((s) => s.sourceId === fallback.sourceId)!.ext);
      const lane = proposed.lane === "skip" ? "skip" : scope.lane;
      if (proposed.lane !== lane) {
        logEvent({
          event: "triage.lane_corrected",
          node: "triage",
          sourceId: fallback.sourceId,
          level: "debug",
          message: `triage asked for the ${proposed.lane} lane; the format only supports ${lane}`,
        });
      }
      return { ...proposed, lane, why: proposed.why || fallback.why };
    });
  } catch (e) {
    logEvent({
      event: "triage.failed",
      node: "triage",
      level: "warn",
      message: `triage model call failed, routing by name and extension: ${e instanceof Error ? e.message : String(e)}`,
    });
    return floor;
  }
}

async function modelClassify(sources: SourceFile[]): Promise<TriagedSource[]> {
  const manifest = sources
    .map(
      (file) =>
        `- sourceId "${file.sourceId}" · ${file.ext} · ${file.bytes} bytes${file.head ? `\n    head: ${JSON.stringify(file.head.slice(0, 240))}` : ""}`,
    )
    .join("\n");
  // One entry per file, and the per-run ceiling is 100 files: at ~60 output tokens each (a sourceId,
  // a role, a lane and a `why` of up to 160 chars) the default 4096 truncates the reply, the
  // structured parse throws, and the whole pile falls back to heuristic routing — the model tier
  // going quiet at exactly the scale that needed it. Sized to the ceiling, not to the happy case.
  const { sources: routed } = await underNode("triage", () =>
    makeModel({ role: "mechanical", maxTokens: 8192 })
      .withStructuredOutput(triageOutputSchema)
      .invoke([new SystemMessage(TRIAGE_PROMPT), { role: "user", content: `FILES (${sources.length}):\n${manifest}` } as never]),
  );
  return routed;
}
