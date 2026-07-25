// interpret — the first decision point: a natural-language request becomes the compose
// arguments. This is what the old ReAct loop spent a tool call and two model turns on; as a
// single structured decision it costs one call, cannot loop, and is recorded in state so a
// surprising run is explainable after the fact.
//
// The LLM is an injectable seam with a DETERMINISTIC fallback, for the same reason the
// candidates judge has one: the whole graph stays runnable with no API key, which is the only
// way the keyless smoke path can exercise the real graph instead of a shortcut around it.
import { existsSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { SystemMessage } from "@langchain/core/messages";
import { z } from "zod";
import { DS_OUTPUT_DIR, hasApiKey, makeModel } from "./config";
import { underNode } from "./usage";
import type { ComposeIntent } from "./state";

export const intentSchema = z.object({
  data: z
    .string()
    .nullable()
    .describe(
      'The property: its distinctive words as a fuzzy hint ("2300 Valley View", "Dallas Parkway" — drop filler like "property"/"building"), or an exact folder / data.json path when one is given. Null only when planPath is set.',
    ),
  ds: z
    .string()
    .nullable()
    .describe('The brand / design system: a hint ("CBRE", "Savills") or an exact path. Null only when planPath is set.'),
  kind: z.enum(["brochure", "flyer", "onepager", "leavebehind"]).describe("Default brochure; set only when the request implies otherwise"),
  seed: z.number().int().nullable().describe("Only when the user names a seed"),
  front: z.enum(["kit", "bleed", "auto"]).describe("Default auto"),
  back: z.enum(["on", "off", "auto"]).describe("Default auto"),
  planPath: z
    .string()
    .nullable()
    .describe("ONLY when the user asks to re-run a previous run's edited plan.json. Never together with data/ds."),
  candidates: z
    .number()
    .int()
    .min(2)
    .max(4)
    .nullable()
    .describe('ONLY when the user asks for options/candidates/"the best-looking one" — it multiplies compose time by N'),
  why: z.string().max(200).describe("One clause naming which words in the request decided the hints"),
});

const INTERPRET_PROMPT = `Turn the user's request into compose arguments for a brochure pipeline.

The pipeline is deterministic and self-repairing: it picks section variants by capacity, packs
pages against measured heights, and reflows sparse pages. You are choosing INPUTS only — never
layout, never copy.

- data: the property. Pass distinctive words, not a sentence. "the Colonnade on Dallas Parkway"
  → "Dallas Parkway". Strip filler: property, building, listing, brochure, for, the.
- ds: the brand. "CBRE brochure" → "CBRE".
- kind: brochure unless the request says flyer / one-pager / leave-behind.
- planPath: only for "re-run my edited plan at <path>". Then data and ds are null.
- candidates: only when the request asks for options or the best-looking result.
- seed / front / back: only when explicitly named.

Answer with the arguments and one clause saying which words decided them.`;

/** Folder-name aliases that never appear literally in a request. */
const DS_ALIASES: Record<string, string> = { jll: "jones lang lasalle" };

const KIND_PATTERNS: [RegExp, ComposeIntent["kind"]][] = [
  [/\bflyer\b/i, "flyer"],
  [/\bone[-\s]?pager\b/i, "onepager"],
  [/\bleave[-\s]?behind\b/i, "leavebehind"],
];

const FILLER = new Set([
  "a", "an", "the", "for", "of", "on", "in", "with", "and", "to", "at", "my", "me", "please",
  "compose", "make", "create", "build", "generate", "produce", "smart", "nice", "quick", "new",
  "property", "building", "listing", "brochure", "flyer", "onepager", "one-pager", "leavebehind",
  "leave-behind", "document", "deck", "pdf", "using", "use", "from", "best", "looking", "option",
  "options", "candidate", "candidates", "seed", "give", "want", "need", "can", "you", "i",
]);

function designSystemNames(): string[] {
  if (!existsSync(DS_OUTPUT_DIR)) return [];
  return readdirSync(DS_OUTPUT_DIR, { withFileTypes: true })
    .filter((e) => e.isDirectory() && existsSync(join(DS_OUTPUT_DIR, e.name, "_ds_manifest.json")))
    .map((e) => e.name);
}

/** The deterministic parse. Not clever — but it is honest about being a fallback, and it means
 * a keyless run still resolves the arguments a human would have typed. */
export function heuristicIntent(request: string): ComposeIntent {
  const text = request.trim();
  const lower = text.toLowerCase();

  const planPath = text.match(/(\S*plan\.json)/i)?.[1] ?? null;
  const kind = KIND_PATTERNS.find(([re]) => re.test(text))?.[1] ?? "brochure";
  const seed = text.match(/\bseed\s*[:=]?\s*(\d+)/i)?.[1];
  const candidatesMatch = text.match(/\b([2-4])\s*(?:candidates?|options?|variants?)\b/i);
  const candidates = candidatesMatch
    ? Number(candidatesMatch[1])
    : /\b(candidates?|options?|best[-\s]looking)\b/i.test(text)
      ? 3
      : null;

  // Design system: the longest folder-name token that appears in the request wins, so
  // "Savills Design System" beats a stray "design".
  let ds: string | null = null;
  let dsWords: string[] = [];
  for (const dir of designSystemNames()) {
    const brandWords = dir
      .replace(/design system/i, "")
      .trim()
      .split(/\s+/)
      .filter(Boolean);
    for (const word of brandWords) {
      const alias = DS_ALIASES[word.toLowerCase()];
      const needles = [word.toLowerCase(), ...(alias ? [alias] : [])];
      if (needles.some((n) => lower.includes(n)) && word.length > (ds?.length ?? 0)) {
        ds = word;
        dsWords = [word.toLowerCase(), ...(alias ? alias.split(/\s+/) : [])];
      }
    }
  }

  const front: ComposeIntent["front"] = /\bkit front\b/i.test(text) ? "kit" : /\bbleed\b/i.test(text) ? "bleed" : "auto";
  const back: ComposeIntent["back"] = /\bno back\b|\bwithout a back\b/i.test(text) ? "off" : /\bback cover\b/i.test(text) ? "on" : "auto";

  // Everything left after the brand, the kind and the filler is the property hint.
  const dataWords = text
    .replace(/(\S*plan\.json)/gi, " ")
    .split(/[\s,]+/)
    .map((w) => w.replace(/^["'(]+|["').,!?]+$/g, ""))
    .filter(Boolean)
    .filter((w) => !dsWords.includes(w.toLowerCase()))
    .filter((w) => !FILLER.has(w.toLowerCase()))
    .filter((w) => !/^\d+$/.test(w) || w.length >= 3); // keep street numbers, drop "3 candidates"
  const data = planPath ? null : dataWords.join(" ") || null;

  return {
    data,
    ds: planPath ? null : ds,
    kind,
    seed: seed ? Number(seed) : null,
    front,
    back,
    planPath,
    candidates,
    out: null,
    why: `heuristic parse (no model): ds=${ds ?? "unresolved"} · kind=${kind} · hint="${data ?? ""}"`,
  };
}

export interface InterpretDeps {
  /** Injected in tests; the real one is a structured model call. */
  resolve?: (request: string) => Promise<z.infer<typeof intentSchema>>;
}

/** Resolve compose arguments from a request. Falls back to the heuristic with no API key. */
export async function interpretRequest(request: string, deps: InterpretDeps = {}): Promise<ComposeIntent> {
  const resolve =
    deps.resolve ??
    (hasApiKey()
      ? async (req: string) =>
          underNode("interpret", () =>
            makeModel({ role: "mechanical" })
              .withStructuredOutput(intentSchema)
              .invoke([new SystemMessage(INTERPRET_PROMPT), { role: "user", content: req } as never]),
          )
      : null);

  if (!resolve) return heuristicIntent(request);

  try {
    const raw = await resolve(request);
    const fallback = heuristicIntent(request);
    return {
      data: raw.data ?? (raw.planPath ? null : fallback.data),
      ds: raw.ds ?? (raw.planPath ? null : fallback.ds),
      kind: raw.kind,
      seed: raw.seed,
      front: raw.front,
      back: raw.back,
      planPath: raw.planPath,
      candidates: raw.candidates,
      out: null,
      why: raw.why,
    };
  } catch (e) {
    // A provider hiccup must not cost the run: the heuristic is worse, not useless.
    const fallback = heuristicIntent(request);
    fallback.why = `${fallback.why} — model call failed (${e instanceof Error ? e.message : String(e)})`;
    return fallback;
  }
}
