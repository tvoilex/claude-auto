// The authoring boundary, made mechanical.
//
// The agent may write to make the piece read well; it may not invent facts. That is checkable
// rather than hoped for: authored content is confined to `copy.*` slot roles, and every specific
// inside an authored string — a number, a money figure, a percentage, a date, a proper noun —
// must already exist in the record or follow from it as a computed rollup.
//
// Two deliberate asymmetries:
//   • Derived aggregates are legitimate. "three suites available" is not fabrication when the
//     record holds three suites, so counts and sums are computed and allowed, in digits and in
//     words. Without this the check fires on exactly the sentences the agent SHOULD write.
//   • Proper nouns are checked but stay a warning, while numbers are hard. Capitalised-word
//     detection is genuinely noisy (a heading like "Property Overview" is not a place name), and
//     a noisy hard failure would train everyone to ignore the real ones.
import type { Finding } from "./types";
import { normalizeValue } from "./artifact";
import type { PlannedValue } from "./placement";

/** Authored roles: the only place generated prose is allowed to live. */
export const AUTHORED_ROLE = /^copy\./;

const MONEY = /\$\s?[\d,]+(?:\.\d+)?(?:\s?(?:million|billion|m|b|k))?/gi;
const PERCENT = /\d+(?:\.\d+)?\s?%/g;
const DATE = /\b(?:19|20)\d{2}\b|\b(?:jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*\.?\s+\d{1,2}(?:,\s*\d{4})?/gi;
/** Two or more digits: a lone "1" in "1 of 2" is not a claim about the property. */
const NUMBER = /\b\d[\d,]*(?:\.\d+)?\b/g;

const NUMBER_WORDS = [
  "zero", "one", "two", "three", "four", "five", "six", "seven", "eight", "nine", "ten",
  "eleven", "twelve", "thirteen", "fourteen", "fifteen", "sixteen", "seventeen", "eighteen",
  "nineteen", "twenty",
];

/** Words that are capitalised in brochure prose without naming anything. */
const PROSE_CAPS = new Set(
  [
    "the", "a", "an", "this", "that", "these", "those", "and", "or", "but", "for", "with", "from",
    "at", "in", "on", "of", "to", "by", "as", "is", "are", "was", "were", "be", "been",
    "property", "overview", "location", "amenities", "services", "available", "availability",
    "suites", "suite", "facts", "gallery", "contact", "contacts", "leasing", "team", "floor",
    "plan", "plans", "building", "space", "spaces", "offering", "summary", "highlights", "market",
    "financial", "financials", "tenant", "tenants", "roster", "contents", "disclaimer",
    "confidentiality", "getting", "around", "interested", "view", "full", "listing", "features",
    "opportunity", "investment", "class", "office", "retail", "industrial", "flex", "sf", "psf",
    "why", "what", "where", "when", "how", "now", "new", "your", "our", "its", "it",
  ].map((w) => w.toLowerCase()),
);

/** Everything the record says, as one normalized haystack plus a token set. */
export interface RecordCorpus {
  text: string;
  tokens: Set<string>;
  /** Values that follow from the record without being in it: counts and sums. */
  derived: Set<string>;
}

const walkStrings = (node: unknown, out: string[]): void => {
  if (typeof node === "string") out.push(node);
  else if (Array.isArray(node)) for (const item of node) walkStrings(item, out);
  else if (node && typeof node === "object") for (const value of Object.values(node)) walkStrings(value, out);
};

const numeric = (value: unknown): number | null => {
  const match = String(value ?? "").replace(/,/g, "").match(/-?\d+(?:\.\d+)?/);
  return match ? Number(match[0]) : null;
};

const withCommas = (n: number): string => n.toLocaleString("en-US");

/** Counts and column sums the record implies — "three suites", "15", "38,412 SF". */
export function derivedValues(record: Record<string, unknown>): Set<string> {
  const derived = new Set<string>();
  const addNumber = (n: number) => {
    if (!Number.isFinite(n)) return;
    derived.add(String(n));
    derived.add(withCommas(n));
    if (Number.isInteger(n) && n >= 0 && n < NUMBER_WORDS.length) derived.add(NUMBER_WORDS[n]!);
    if (Number.isInteger(n)) derived.add(String(Math.round(n)));
  };

  const rowFamilies: [string, unknown][] = [
    ["facts", record.facts],
    ["amenities", record.amenities],
    ["availability", record.availability],
    ["contacts", record.contacts],
    ["pois", record.pois],
    ["tenants", record.tenants],
    ["images", record.images],
  ];
  for (const [, rows] of rowFamilies) if (Array.isArray(rows)) addNumber(rows.length);

  // Column sums for the numeric columns a brochure legitimately totals.
  const sumColumn = (rows: unknown, field: string) => {
    if (!Array.isArray(rows)) return;
    let sum = 0;
    let seen = 0;
    for (const row of rows as Record<string, unknown>[]) {
      const n = numeric(row[field]);
      if (n != null) {
        sum += n;
        seen += 1;
      }
    }
    if (seen > 1) addNumber(sum);
  };
  sumColumn(record.availability, "area");
  sumColumn(record.tenants, "area");
  sumColumn((record.financials as Record<string, unknown> | undefined)?.lines, "value");

  return derived;
}

export function buildCorpus(record: Record<string, unknown>): RecordCorpus {
  const strings: string[] = [];
  walkStrings(record, strings);
  const text = normalizeValue(strings.join("  "));
  const tokens = new Set(text.split(/[^a-z0-9$%.,/-]+/).filter(Boolean));
  return { text, tokens, derived: derivedValues(record) };
}

const inCorpus = (corpus: RecordCorpus, specific: string): boolean => {
  const needle = normalizeValue(specific);
  if (!needle) return true;
  if (corpus.derived.has(needle) || corpus.derived.has(needle.replace(/,/g, ""))) return true;
  // Substring, because the record holds "312,000 SF" and the copy may say "312,000".
  return corpus.text.includes(needle);
};

/** Every specific an authored string asserts. */
export function specificsOf(text: string): { numbers: string[]; nouns: string[] } {
  const numbers = new Set<string>();
  for (const re of [MONEY, PERCENT, DATE]) for (const match of text.matchAll(re)) numbers.add(match[0].trim());
  for (const match of text.matchAll(NUMBER)) {
    const raw = match[0];
    // A single digit is rhythm ("one of the", "a 5 minute walk" is caught as a number ≥ 2 chars).
    if (raw.replace(/[^\d]/g, "").length >= 2) numbers.add(raw);
  }
  const nouns = new Set<string>();
  const words = text.split(/\s+/);
  words.forEach((word, i) => {
    const bare = word.replace(/^[^A-Za-z]+|[^A-Za-z]+$/g, "");
    if (bare.length < 4) return;
    if (!/^[A-Z][a-z]+/.test(bare)) return;
    if (PROSE_CAPS.has(bare.toLowerCase())) return;
    // Skip the first word of a sentence — capitalisation there carries no signal.
    const prev = words[i - 1];
    if (i === 0 || (prev && /[.!?:]$/.test(prev))) return;
    nouns.add(bare);
  });
  return { numbers: [...numbers], nouns: [...nouns] };
}

/**
 * Scan every authored string for specifics the record does not support.
 * `planned` is the plan's flattened content; only `copy.*` roles count as authored — anything
 * else must have matched a record value verbatim, which the placement audit covers.
 */
export function auditFabrication(args: {
  record: Record<string, unknown>;
  planned: PlannedValue[];
  /** Roles the brief authored, when known. Absent → every copy.* value is treated as authored. */
  authoredRoles?: Set<string>;
}): Finding[] {
  const { record, planned, authoredRoles } = args;
  const corpus = buildCorpus(record);
  const findings: Finding[] = [];

  for (const value of planned) {
    if (!AUTHORED_ROLE.test(value.role)) continue;
    if (authoredRoles && !authoredRoles.has(`${value.sectionType}.${value.role}`)) continue;
    // Copy that IS a record value (the description placed verbatim) is not authored prose.
    if (corpus.text.includes(normalizeValue(value.value))) continue;

    const { numbers, nouns } = specificsOf(value.value);
    const inventedNumbers = numbers.filter((n) => !inCorpus(corpus, n));
    const inventedNouns = nouns.filter((n) => !inCorpus(corpus, n));

    if (inventedNumbers.length) {
      findings.push({
        kind: "FABRICATION",
        severity: "hard",
        page: value.page,
        sectionIndex: value.sectionIndex,
        sectionType: value.sectionType,
        variant: value.variant,
        detail: `authored ${value.role} in ${value.sectionType} states ${inventedNumbers.map((n) => `"${n}"`).join(", ")}, which appears nowhere in the record and follows from no rollup: "${value.value.slice(0, 120)}"`,
        fix: "rewrite-copy",
        field: { target: value.role, key: null, value: value.value },
      });
    }
    if (inventedNouns.length) {
      findings.push({
        kind: "FABRICATION",
        severity: "warn",
        page: value.page,
        sectionIndex: value.sectionIndex,
        sectionType: value.sectionType,
        variant: value.variant,
        detail: `authored ${value.role} in ${value.sectionType} names ${inventedNouns.map((n) => `"${n}"`).join(", ")}, which the record never mentions — verify it is not invented`,
        fix: "rewrite-copy",
        field: { target: value.role, key: null, value: value.value },
      });
    }
  }
  return findings;
}
