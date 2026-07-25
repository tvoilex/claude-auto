// Applying a repair diff to a plan.
//
// The model PROPOSES; this validates and applies. Every op is checked against the catalog and the
// plan before it touches anything, so a confused proposal produces a rejected op with a reason
// rather than a corrupt plan — the same reason submit_lane_result is a schema rather than an
// action. Nothing here is a taste decision: capacity, geometry and variant existence are facts.
import { readFileSync, writeFileSync } from "node:fs";
import { loadCatalog, roleCapacity, variantOf } from "../catalog";
import { BLEED_CAPABLE } from "../constants";
import { buildCorpus, specificsOf } from "../validate/fabrication";
import { normalizeValue } from "../validate/artifact";
import type { PlanShape } from "../validate/placement";

export type RepairOp =
  | { op: "grow"; page: number; sectionIndex: number }
  | { op: "swap-variant"; page: number; sectionIndex: number; variant: string }
  | { op: "move-section"; page: number; sectionIndex: number; toPage: number }
  | { op: "drop-section"; page: number; sectionIndex: number }
  | { op: "trim-role"; page: number; sectionIndex: number; role: string; keep: number }
  | { op: "rewrite-copy"; page: number; sectionIndex: number; role: string; text: string };

export interface ApplyResult {
  /** Ops that changed the plan, as human lines for the report. */
  applied: string[];
  /** Ops refused, with why — never silent. */
  rejected: string[];
  changed: boolean;
}

/** Types the page budget must never shed — the record's spine (mirrors DROP_ORDER's tail). */
const PROTECTED_TYPES = new Set(["facts", "contact", "availability", "hero"]);

export function applyRepair(planPath: string, dataPath: string, ops: RepairOp[]): ApplyResult {
  const catalog = loadCatalog();
  const plan = JSON.parse(readFileSync(planPath, "utf8")) as PlanShape;
  const record = ((): Record<string, unknown> => {
    try {
      return JSON.parse(readFileSync(dataPath, "utf8")) as Record<string, unknown>;
    } catch {
      return {};
    }
  })();
  const applied: string[] = [];
  const rejected: string[] = [];

  const sectionAt = (page: number, index: number) => plan.pages[page - 1]?.sections[index];

  // Ops are applied in an order that keeps indices valid: mutations first, then the ones that
  // move or remove sections (highest page/index first, so earlier indices stay meaningful).
  type StructuralOp = Extract<RepairOp, { op: "move-section" } | { op: "drop-section" }>;
  const isStructural = (o: RepairOp): o is StructuralOp => o.op === "move-section" || o.op === "drop-section";
  const structural = ops.filter(isStructural);
  const inPlace = ops.filter((o): o is Exclude<RepairOp, StructuralOp> => !isStructural(o));

  for (const op of inPlace) {
    const section = sectionAt(op.page, op.sectionIndex);
    if (!section) {
      rejected.push(`${op.op}: no section at page ${op.page} index ${op.sectionIndex}`);
      continue;
    }
    switch (op.op) {
      case "grow": {
        if (section.bleed) {
          rejected.push(`grow: ${section.type}/${section.variant} bleeds — it already fills the sheet`);
          break;
        }
        if (section.grow) {
          rejected.push(`grow: ${section.type}/${section.variant} on page ${op.page} already grows`);
          break;
        }
        section.grow = true;
        applied.push(`grow ${section.type}/${section.variant} (page ${op.page}) so it absorbs the page's free height`);
        break;
      }
      case "swap-variant": {
        const variant = variantOf(catalog, section.type, op.variant);
        if (!variant) {
          rejected.push(`swap-variant: "${op.variant}" is not a variant of ${section.type}`);
          break;
        }
        if (op.variant === section.variant) {
          rejected.push(`swap-variant: ${section.type} is already ${op.variant}`);
          break;
        }
        if (section.bleed && !BLEED_CAPABLE.has(`${section.type}/${op.variant}`)) {
          rejected.push(`swap-variant: ${section.type}/${op.variant} cannot bleed, and this section is the whole page`);
          break;
        }
        const before = section.variant;
        section.variant = op.variant;
        // Capacity is a fact: trim every `many` role to what the new variant's template holds,
        // or compose would silently drop the overflow.
        const trims: string[] = [];
        for (const [role, value] of Object.entries(section.content)) {
          if (!Array.isArray(value)) continue;
          const capacity = roleCapacity(catalog, section.type, op.variant, role);
          if (capacity > 0 && value.length > capacity) {
            section.content[role] = value.slice(0, capacity);
            trims.push(`${role} ${value.length}→${capacity}`);
          }
        }
        applied.push(
          `swap ${section.type} ${before} → ${op.variant} (page ${op.page})${trims.length ? ` · trimmed to capacity: ${trims.join(", ")}` : ""}`,
        );
        break;
      }
      case "trim-role": {
        const value = section.content[op.role];
        if (!Array.isArray(value)) {
          rejected.push(`trim-role: ${op.role} on ${section.type} is not a list`);
          break;
        }
        const keep = Math.max(1, Math.floor(op.keep));
        if (keep >= value.length) {
          rejected.push(`trim-role: ${op.role} already holds ${value.length} ≤ ${keep}`);
          break;
        }
        section.content[op.role] = value.slice(0, keep);
        applied.push(`trim ${section.type} ${op.role} ${value.length}→${keep} (page ${op.page})`);
        break;
      }
      case "rewrite-copy": {
        if (!/^copy\./.test(op.role)) {
          rejected.push(`rewrite-copy: ${op.role} is not a copy.* role — only authored prose may be rewritten`);
          break;
        }
        // Repair must not fix fabrication BY fabricating: the replacement is scanned the same way
        // the finding was raised.
        const corpus = buildCorpus(record);
        const { numbers } = specificsOf(op.text);
        const invented = numbers.filter((n) => {
          const needle = normalizeValue(n);
          return !(corpus.derived.has(needle) || corpus.derived.has(needle.replace(/,/g, "")) || corpus.text.includes(needle));
        });
        if (invented.length) {
          rejected.push(`rewrite-copy: the replacement still states ${invented.map((n) => `"${n}"`).join(", ")}, absent from the record`);
          break;
        }
        section.content[op.role] = op.text;
        applied.push(`rewrite ${section.type} ${op.role} (page ${op.page}) to drop the unsupported specific`);
        break;
      }
    }
  }

  const ordered = [...structural].sort((a, b) => b.page - a.page || b.sectionIndex - a.sectionIndex);
  for (const op of ordered) {
    const page = plan.pages[op.page - 1];
    const section = page?.sections[op.sectionIndex];
    if (!page || !section) {
      rejected.push(`${op.op}: no section at page ${op.page} index ${op.sectionIndex}`);
      continue;
    }
    if (op.op === "drop-section") {
      if (PROTECTED_TYPES.has(section.type)) {
        rejected.push(`drop-section: ${section.type} carries the record's spine and is never shed`);
        continue;
      }
      if (page.sections.length === 1) {
        rejected.push(`drop-section: ${section.type} is the only section on page ${op.page} — dropping it leaves an empty page`);
        continue;
      }
      page.sections.splice(op.sectionIndex, 1);
      applied.push(`drop ${section.type}/${section.variant} (page ${op.page}) — its content is recorded in dataCoverage, not lost silently`);
      continue;
    }
    const target = plan.pages[op.toPage - 1];
    if (!target) {
      rejected.push(`move-section: page ${op.toPage} does not exist`);
      continue;
    }
    if (op.toPage === op.page) {
      rejected.push(`move-section: ${section.type} is already on page ${op.page}`);
      continue;
    }
    if (section.bleed || target.sections.some((s) => s.bleed)) {
      rejected.push(`move-section: a bleed section must be alone on its page`);
      continue;
    }
    if (page.label === "Cover" || target.label === "Cover") {
      rejected.push(`move-section: the cover's anatomy is fixed`);
      continue;
    }
    page.sections.splice(op.sectionIndex, 1);
    target.sections.push(section);
    applied.push(`move ${section.type}/${section.variant} from page ${op.page} to page ${op.toPage}`);
  }

  // A page emptied by a move is worse than the finding it fixed.
  const emptied = plan.pages.findIndex((p) => p.sections.length === 0);
  if (emptied >= 0) {
    plan.pages.splice(emptied, 1);
    applied.push(`removed page ${emptied + 1}, left empty by a move`);
  }

  if (applied.length) writeFileSync(planPath, JSON.stringify(plan, null, 2));
  return { applied, rejected, changed: applied.length > 0 };
}
