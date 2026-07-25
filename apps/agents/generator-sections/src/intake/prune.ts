// Drop the rows the spec would reject, and say which.
//
// A live run died at the gate on `contacts[0].name is required (non-empty string)` — one contact
// mined from an email address with no name beside it. Sixteen images, a full record, and nothing
// composed, because of one row nobody would have missed.
//
// A row that cannot satisfy the spec cannot reach a page either way; the only question is whether the
// run ends with a brochure and a note, or with nothing. Required TOP-LEVEL fields are a different
// matter — a record with no `property.name` has no honest cover, and that failure stands.
//
// The requirements are READ OUT OF lib-spec.mjs rather than restated here. It is the one definition
// of valid (normalize.mjs runs it, and persist re-runs normalize.mjs afterwards to prove it), and a
// second copy in TypeScript would drift the first time a field became optional — pruning against
// stale rules would delete rows the gate would have accepted.
import { readFileSync } from "node:fs";
import { LIB_SPEC_MJS } from "../config";

export interface PruneResult {
  record: Record<string, unknown>;
  /** One line per dropped row, for the report. Empty when nothing was pruned. */
  dropped: string[];
}

/**
 * `checkRows(errors, data.contacts, 'contacts', ['name'], [...])` → `contacts: ["name"]`.
 *
 * Returns an empty map if the file cannot be read or its shape changed, and an empty map means "prune
 * nothing" — the gate still runs, so the failure mode is the old behaviour, never a wrong deletion.
 */
export function readRowRequirements(): Map<string, string[]> {
  const requirements = new Map<string, string[]>();
  let source: string;
  try {
    source = readFileSync(LIB_SPEC_MJS, "utf8");
  } catch {
    return requirements;
  }
  const call = /checkRows\(\s*errors\s*,\s*[^,]+,\s*'([^']+)'\s*,\s*\[([^\]]*)\]/g;
  for (const match of source.matchAll(call)) {
    const fields = [...match[2]!.matchAll(/'([^']+)'/g)].map((m) => m[1]!);
    if (fields.length) requirements.set(match[1]!, fields);
  }
  return requirements;
}

const at = (record: Record<string, unknown>, path: string): { holder: Record<string, unknown>; key: string } | null => {
  const parts = path.split(".");
  let holder: Record<string, unknown> = record;
  for (const part of parts.slice(0, -1)) {
    const next = holder[part];
    if (!next || typeof next !== "object" || Array.isArray(next)) return null;
    holder = next as Record<string, unknown>;
  }
  return { holder, key: parts[parts.length - 1]! };
};

const missing = (row: Record<string, unknown>, field: string) => typeof row[field] !== "string" || !(row[field] as string).trim();

/**
 * Remove every row the spec would reject. The record is copied shallowly along each path it touches,
 * so the caller's dossier is left alone.
 */
export function pruneUnusableRows(input: Record<string, unknown>, requirements = readRowRequirements()): PruneResult {
  const record = { ...input };
  const dropped: string[] = [];

  for (const [path, required] of requirements) {
    const site = at(record, path);
    if (!site) continue;
    const rows = site.holder[site.key];
    if (!Array.isArray(rows) || !rows.length) continue;

    const kept: unknown[] = [];
    rows.forEach((row, i) => {
      if (!row || typeof row !== "object" || Array.isArray(row)) {
        dropped.push(`${path}[${i}] — not an object`);
        return;
      }
      const absent = required.filter((field) => missing(row as Record<string, unknown>, field));
      if (!absent.length) {
        kept.push(row);
        return;
      }
      // Name what was lost, not just what was missing: "contacts[0] (marcus@…)" is traceable.
      const hint = Object.values(row as Record<string, unknown>)
        .filter((v): v is string => typeof v === "string" && !!v.trim())
        .slice(0, 2)
        .join(" · ");
      dropped.push(`${path}[${i}]${hint ? ` (${hint})` : ""} — no ${absent.join(", no ")}, which the spec requires`);
    });

    if (kept.length === rows.length) continue;
    // A family emptied by pruning is removed rather than left as [], so the planner's "is there any
    // availability?" test keeps meaning what it says.
    if (kept.length) site.holder[site.key] = kept;
    else delete site.holder[site.key];
  }

  // The string arrays the spec checks element-wise: amenities, links, images.
  for (const family of ["amenities", "links", "images"]) {
    const values = record[family];
    if (!Array.isArray(values) || !values.length) continue;
    const kept = values.filter((v) => typeof v === "string" && v.trim());
    if (kept.length === values.length) continue;
    dropped.push(`${values.length - kept.length} ${family} entr${values.length - kept.length === 1 ? "y" : "ies"} — not a non-empty string`);
    if (kept.length) record[family] = kept;
    else delete record[family];
  }

  return { record, dropped };
}
