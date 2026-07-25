// Turning findings into a diff.
//
// Two proposers, same output shape. The deterministic one handles the mechanical cases — a hole
// gets filled by growing the section above it, a clipped page by a smaller variant, a
// heading-only section by dropping it — and is what a keyless run uses. The model handles the
// cases where the right move depends on what the piece is about (which fact to shed, how to
// restate a sentence without the invented figure), and is given the deterministic proposal as its
// floor so it can only improve on it.
//
// Either way the proposal is validated and applied by apply.ts. The model never edits the plan.
import { SystemMessage } from "@langchain/core/messages";
import { z } from "zod";
import { loadCatalog, roleCapacity, variantOf } from "../catalog";
import { hasApiKey, makeModel } from "../config";
import { logEvent } from "../log";
import { underNode } from "../usage";
import type { Finding } from "../validate/types";
import type { PlanShape } from "../validate/placement";
import type { RepairOp } from "./apply";

export const repairOpSchema = z.discriminatedUnion("op", [
  z.object({ op: z.literal("grow"), page: z.number().int().min(1), sectionIndex: z.number().int().min(0) }),
  z.object({
    op: z.literal("swap-variant"),
    page: z.number().int().min(1),
    sectionIndex: z.number().int().min(0),
    variant: z.string().describe("An existing variant id of the SAME section type"),
  }),
  z.object({
    op: z.literal("move-section"),
    page: z.number().int().min(1),
    sectionIndex: z.number().int().min(0),
    toPage: z.number().int().min(1),
  }),
  z.object({ op: z.literal("drop-section"), page: z.number().int().min(1), sectionIndex: z.number().int().min(0) }),
  z.object({
    op: z.literal("trim-role"),
    page: z.number().int().min(1),
    sectionIndex: z.number().int().min(0),
    role: z.string(),
    keep: z.number().int().min(1),
  }),
  z.object({
    op: z.literal("rewrite-copy"),
    page: z.number().int().min(1),
    sectionIndex: z.number().int().min(0),
    role: z.string().regex(/^copy\./),
    text: z.string().max(1200).describe("The replacement prose. It may restate the record; it may not add a number, date or name."),
  }),
]);

export const repairDiffSchema = z.object({
  ops: z.array(repairOpSchema).max(8).describe("The smallest set of moves that fixes the hard findings. Fewer is better."),
  why: z.string().max(400).describe("One or two sentences: which finding each op addresses"),
});
export type RepairDiff = z.infer<typeof repairDiffSchema>;

const REPAIR_PROMPT = `You repair a print brochure PLAN from an audit's findings. You do not author layout.

Available moves, and nothing else:
- grow(page, sectionIndex): the section absorbs the page's free height. The fix for a blank band
  or an under-filled page when the section carries a photo.
- swap-variant(page, sectionIndex, variant): same section type, a different variant. A DENSER
  variant for a page with a hole; a SMALLER-capacity one for a clipped page.
- move-section(page, sectionIndex, toPage): relieve a clipped page, or fill a sparse one.
- drop-section(page, sectionIndex): only for a section showing nothing but its heading.
- trim-role(page, sectionIndex, role, keep): shed the tail of a list to fix clipping. Recorded in
  dataCoverage, so nothing is lost silently.
- rewrite-copy(page, sectionIndex, role, text): restate authored prose WITHOUT the unsupported
  specific. Never introduce a number, date or name that is not already in the record.

Rules: address the HARD findings first and ignore cosmetic warnings if fixing them risks the hard
ones. Prefer one op over three. A section's spine (facts, contact, availability, hero) is never
dropped. If nothing mechanical would help, return no ops and say so.`;

/** Which variants of a type could hold this content, with their capacity for its biggest list. */
function alternatives(plan: PlanShape, page: number, sectionIndex: number): { id: string; capacity: number }[] {
  const catalog = loadCatalog();
  const section = plan.pages[page - 1]?.sections[sectionIndex];
  if (!section) return [];
  const def = catalog.byType[section.type];
  if (!def) return [];
  const listRole = Object.entries(section.content).find(([, v]) => Array.isArray(v) && v.length > 0)?.[0];
  return def.variants
    .filter((v) => v.id !== section.variant)
    .map((v) => ({ id: v.id, capacity: listRole ? roleCapacity(catalog, section.type, v.id, listRole) : 0 }))
    .sort((a, b) => b.capacity - a.capacity);
}

/**
 * The mechanical proposal: one op per hard finding where the move is a fact rather than a taste
 * decision. This is what a keyless run repairs with, and the floor the model is given.
 */
export function deterministicDiff(findings: Finding[], plan: PlanShape): RepairDiff {
  const ops: RepairOp[] = [];
  const why: string[] = [];
  const claimed = new Set<string>();
  const claim = (page: number, index: number) => {
    const key = `${page}:${index}`;
    if (claimed.has(key)) return false;
    claimed.add(key);
    return true;
  };

  const ordered = [...findings].sort((a, b) => (a.severity === b.severity ? 0 : a.severity === "hard" ? -1 : 1));

  for (const finding of ordered) {
    if (finding.page == null) continue;
    const pageSections = plan.pages[finding.page - 1]?.sections ?? [];
    if (!pageSections.length) continue;

    switch (finding.kind) {
      case "ORPHAN_HEAD": {
        if (finding.sectionIndex == null || !claim(finding.page, finding.sectionIndex)) break;
        ops.push({ op: "drop-section", page: finding.page, sectionIndex: finding.sectionIndex });
        why.push(`p${finding.page}: the ${finding.sectionType} section shows only a heading`);
        break;
      }
      case "BLANK_RUN":
      case "UNDERFILLED": {
        // Grow the page's last media-bearing section — photo boxes absorb height gracefully.
        // Exactly reflow's rule, applied to a hole the fill ratio cannot see.
        const index = [...pageSections]
          .map((section, i) => ({ section, i }))
          .reverse()
          .find(({ section }) => !section.bleed && Object.keys(section.content).some((role) => role.startsWith("media.")))?.i;
        const target = index ?? pageSections.length - 1;
        if (!claim(finding.page, target)) break;
        const section = pageSections[target]!;
        if ((section as { grow?: boolean }).grow) {
          // Already growing and still holed: a denser variant is the remaining lever.
          const denser = alternatives(plan, finding.page, target)[0];
          if (denser) {
            ops.push({ op: "swap-variant", page: finding.page, sectionIndex: target, variant: denser.id });
            why.push(`p${finding.page}: already growing, so a denser ${section.type} variant instead`);
          }
          break;
        }
        ops.push({ op: "grow", page: finding.page, sectionIndex: target });
        why.push(`p${finding.page}: grow ${section.type} to close a ${finding.measured?.gapPx ?? finding.measured?.tailPx ?? "large"}px band`);
        break;
      }
      case "CLIPPED": {
        // Trim the longest list on the page: the overflow is what clips.
        let bestIndex = -1;
        let bestRole = "";
        let bestLength = 0;
        pageSections.forEach((section, i) => {
          for (const [role, value] of Object.entries(section.content)) {
            if (Array.isArray(value) && value.length > bestLength) {
              bestLength = value.length;
              bestRole = role;
              bestIndex = i;
            }
          }
        });
        if (bestIndex >= 0 && bestLength > 2 && claim(finding.page, bestIndex)) {
          ops.push({ op: "trim-role", page: finding.page, sectionIndex: bestIndex, role: bestRole, keep: Math.max(2, bestLength - 2) });
          why.push(`p${finding.page}: shed the tail of ${bestRole} to stop the overflow`);
          break;
        }
        // No list to shed: move the last section off the page.
        const last = pageSections.length - 1;
        if (pageSections.length > 1 && claim(finding.page, last)) {
          ops.push({ op: "move-section", page: finding.page, sectionIndex: last, toPage: finding.page + 1 });
          why.push(`p${finding.page}: move the last section off the clipped page`);
        }
        break;
      }
      case "FABRICATION": {
        if (finding.sectionIndex == null || !finding.field || finding.severity !== "hard") break;
        if (!claim(finding.page, finding.sectionIndex)) break;
        const stripped = stripUnsupportedSentences(finding.field.value, finding.detail);
        if (stripped && stripped !== finding.field.value) {
          ops.push({ op: "rewrite-copy", page: finding.page, sectionIndex: finding.sectionIndex, role: finding.field.target, text: stripped });
          why.push(`p${finding.page}: drop the sentence carrying the unsupported figure`);
        }
        break;
      }
      default:
        break; // MISSING / MISPLACED / BROKEN_IMAGE have no mechanical move — the model may have one
    }
  }

  return { ops, why: why.join("; ") || "nothing mechanical applies to these findings" };
}

/** Remove whole sentences containing a quoted specific named in the finding's detail. */
export function stripUnsupportedSentences(text: string, detail: string): string {
  const quoted = [...detail.matchAll(/"([^"]{1,40})"/g)].map((m) => m[1]!).filter((q) => text.includes(q));
  if (!quoted.length) return text;
  const sentences = text.split(/(?<=[.!?])\s+/);
  const kept = sentences.filter((sentence) => !quoted.some((q) => sentence.includes(q)));
  return kept.join(" ").trim();
}

export interface DiffDeps {
  propose?: (args: { findings: Finding[]; plan: PlanShape; floor: RepairDiff }) => Promise<RepairDiff>;
}

/** The repair proposal: the model's when a key is configured, the mechanical one otherwise. */
export async function proposeRepair(findings: Finding[], plan: PlanShape, deps: DiffDeps = {}): Promise<RepairDiff> {
  const floor = deterministicDiff(findings, plan);
  const propose = deps.propose ?? (hasApiKey() ? modelPropose : null);
  if (!propose) return floor;
  try {
    const proposed = await propose({ findings, plan, floor });
    // An empty proposal is a real answer ("nothing mechanical helps"), but if the mechanical floor
    // DID have a move, prefer it over giving up.
    if (!proposed.ops.length && floor.ops.length) return floor;
    return proposed;
  } catch (e) {
    logEvent({
      event: "repair.propose_failed",
      node: "repair",
      level: "warn",
      message: `repair proposal failed, using the mechanical diff: ${e instanceof Error ? e.message : String(e)}`,
    });
    return floor;
  }
}

async function modelPropose({ findings, plan, floor }: { findings: Finding[]; plan: PlanShape; floor: RepairDiff }): Promise<RepairDiff> {
  const catalog = loadCatalog();
  const pageSummary = plan.pages
    .map((page, i) => {
      const sections = page.sections
        .map((section, j) => {
          const lists = Object.entries(section.content)
            .filter(([, v]) => Array.isArray(v))
            .map(([role, v]) => `${role}×${(v as unknown[]).length}`)
            .join(" ");
          const variants = catalog.byType[section.type]?.variants.length ?? 0;
          return `  [${j}] ${section.type}/${section.variant}${section.bleed ? " (bleed)" : ""}${(section as { grow?: boolean }).grow ? " (grows)" : ""}${lists ? ` — ${lists}` : ""} · ${variants} variants available`;
        })
        .join("\n");
      return `page ${i + 1}${page.label ? ` (${page.label})` : ""}:\n${sections}`;
    })
    .join("\n");

  const variantList = [...new Set(plan.pages.flatMap((p) => p.sections.map((s) => s.type)))]
    .map((type) => `${type}: ${(catalog.byType[type]?.variants ?? []).map((v) => v.id).join(", ")}`)
    .join("\n");

  return underNode("repair", () =>
    makeModel({ role: "judgement" })
      .withStructuredOutput(repairDiffSchema)
      .invoke([
      new SystemMessage(REPAIR_PROMPT),
      {
        role: "user",
        content: [
          "FINDINGS:",
          ...findings.map((f) => `- [${f.severity}/${f.kind}] page ${f.page ?? "-"} idx ${f.sectionIndex ?? "-"}: ${f.detail} (suggested fix: ${f.fix})`),
          "",
          "PLAN:",
          pageSummary,
          "",
          "VARIANTS BY TYPE:",
          variantList,
          "",
          "MECHANICAL PROPOSAL (your floor — beat it or return it):",
          JSON.stringify(floor, null, 2),
        ].join("\n"),
      } as never,
    ]),
  );
}

/** Guard the model can't dodge: drop ops naming a variant that does not exist. */
export function pruneImpossibleOps(diff: RepairDiff, plan: PlanShape): { ops: RepairOp[]; dropped: string[] } {
  const catalog = loadCatalog();
  const ops: RepairOp[] = [];
  const dropped: string[] = [];
  for (const op of diff.ops) {
    const section = plan.pages[op.page - 1]?.sections[op.sectionIndex];
    if (!section) {
      dropped.push(`${op.op}: page ${op.page} index ${op.sectionIndex} does not exist`);
      continue;
    }
    if (op.op === "swap-variant" && !variantOf(catalog, section.type, op.variant)) {
      dropped.push(`swap-variant: ${section.type} has no variant "${op.variant}"`);
      continue;
    }
    ops.push(op);
  }
  return { ops, dropped };
}
