// The text lane's fold — the one place that sees ALL text fragments at once.
//
// That is the whole reason it exists. Cross-file conflicts are invisible to any per-file worker: a
// rent roll says 12,582 SF and a flyer says 14,000, and neither worker can know. So the fold flags
// disagreements WITH PROVENANCE instead of silently picking, and reconcile adjudicates them with an
// Assumption on the record. Picking here would hide the decision from the report.
import type { Conflict, FieldFragment, FieldTarget } from "../types";
import { ROW_TARGETS } from "../types";

export interface FoldResult {
  fragments: FieldFragment[];
  conflicts: Conflict[];
  /** Per-source contribution counts, for the report's intake block. */
  contributions: Record<string, number>;
}

/** Values that differ only in typography are not a conflict. */
const norm = (s: string) =>
  s
    .replace(/[   ]/g, " ")
    .replace(/[‘’]/g, "'")
    .replace(/[“”]/g, '"')
    .replace(/\s+/g, " ")
    .trim()
    .toLowerCase();

/** The comparable payload of a fragment — what a disagreement would be about. */
const payload = (fragment: FieldFragment): string =>
  Object.keys(fragment.values)
    .sort()
    .map((k) => `${k}=${norm(fragment.values[k] ?? "")}`)
    .join("|");

/** Identity of the thing a fragment describes: the target plus, for rows, the row key. */
const identity = (fragment: FieldFragment): string =>
  ROW_TARGETS.has(fragment.target) ? `${fragment.target}·${norm(fragment.key ?? payload(fragment))}` : fragment.target;

export function foldText(fragments: FieldFragment[]): FoldResult {
  const contributions: Record<string, number> = {};
  for (const fragment of fragments) contributions[fragment.sourceId] = (contributions[fragment.sourceId] ?? 0) + 1;

  // NOT pre-deduped: dedupeFragments keys on target+key+values and ignores the source, so running it
  // here collapsed two sources AGREEING into one fragment and the agreement boost below could never
  // fire. Duplicates are handled by the `distinct` grouping instead, which can still see who said what.
  const byIdentity = new Map<string, FieldFragment[]>();
  for (const fragment of fragments) {
    const key = identity(fragment);
    const bucket = byIdentity.get(key);
    if (bucket) bucket.push(fragment);
    else byIdentity.set(key, [fragment]);
  }

  const kept: FieldFragment[] = [];
  const conflicts: Conflict[] = [];

  for (const [key, group] of byIdentity) {
    if (group.length === 1) {
      kept.push(group[0]!);
      continue;
    }
    const distinct = new Map<string, FieldFragment[]>();
    for (const fragment of group) {
      const p = payload(fragment);
      const bucket = distinct.get(p);
      if (bucket) bucket.push(fragment);
      else distinct.set(p, [fragment]);
    }

    // Same thing said the same way by several sources: agreement, and worth more confidence.
    if (distinct.size === 1) {
      const agreed = group.reduce((best, f) => (f.confidence > best.confidence ? f : best), group[0]!);
      const sources = [...new Set(group.map((f) => f.sourceId))];
      kept.push({
        ...agreed,
        confidence: Math.min(0.99, agreed.confidence + 0.05 * (sources.length - 1)),
      });
      continue;
    }

    // A real disagreement. EVERY distinct claim is kept and the conflict is raised: the fold's job
    // is to flag, not to pick. Dropping the losers here also disabled reconcile's own merge rules —
    // the longest description could never win, because the fold had already thrown it away.
    const representatives = [...distinct.values()].map((claims) =>
      claims.reduce((best, f) => (f.confidence > best.confidence ? f : best), claims[0]!),
    );
    kept.push(...representatives);
    const strongest = representatives.reduce((best, f) => (f.confidence > best.confidence ? f : best), representatives[0]!);
    const target = key.split("·")[0] as FieldTarget;
    conflicts.push({
      target,
      key: strongest.key,
      claims: group.map((f) => ({
        value: Object.values(f.values).join(" · "),
        sourceId: f.sourceId,
        confidence: f.confidence,
        partial: false,
        locator: f.locator,
      })),
    });
  }

  return { fragments: kept, conflicts, contributions };
}
