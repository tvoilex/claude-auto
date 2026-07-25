// Turning a parsed source into fragments, deterministically.
//
// This exists for two reasons, and the second is the important one:
//   1. A keyless run must still be able to read a pile. Header-matched tables and labelled lines
//      are not a guess — "Suite | Area | Rent" IS a rent roll.
//   2. It is the FLOOR the model is given. A worker that starts from a correct partial extraction
//      and improves it beats one starting from a blank page, and its output can be compared
//      against something rather than trusted.
//
// Everything here keeps values VERBATIM. Nothing is reformatted, rounded or retyped: the canonical
// record's promise is that a figure in the brochure is the figure in the source.
import type { FieldFragment, FieldTarget, SourceFile } from "../types";
import type { ParsedSource } from "./parse";

/** Column-header → canonical field, per row family. The vocabulary a rent roll actually uses. */
const COLUMN_PATTERNS: { target: FieldTarget; fields: Record<string, RegExp> }[] = [
  {
    target: "availability",
    fields: {
      suite: /^(suite|unit|space|premises)\b/i,
      floor: /^(floor|level|fl\.?)\b/i,
      area: /\b(area|sf|rsf|usf|sq\.?\s?ft|square\s?feet|size)\b/i,
      rent: /\b(rent|rate|asking|psf|\$\/sf|price)\b/i,
      status: /\b(status|availab|occupanc|vacan)/i,
      use: /\b(use|type|class)\b/i,
    },
  },
  {
    target: "tenants",
    fields: {
      name: /^(tenant|occupant|company|name)\b/i,
      area: /\b(area|sf|rsf|size|occupied)\b/i,
      note: /\b(note|term|expir|lease\s?end|credit|comment)\b/i,
    },
  },
  {
    target: "contacts",
    fields: {
      name: /^(name|contact|broker|agent)\b/i,
      title: /\b(title|role|position)\b/i,
      phone: /\b(phone|tel|mobile|cell|direct)\b/i,
      email: /\b(e-?mail)\b/i,
    },
  },
  {
    target: "pois",
    fields: {
      place: /^(place|destination|poi|landmark|amenity nearby)\b/i,
      time: /\b(time|minutes|mins|walk|drive|distance)\b/i,
    },
  },
  {
    target: "financials.lines",
    fields: {
      label: /^(line ?item|item|description|category|expense|revenue|label)\b/i,
      value: /\b(amount|total|value|annual|monthly|\$)\b/i,
      note: /\b(note|psf|per ?sf|%|percent|comment)\b/i,
    },
  },
];

const EMAIL = /[\w.+-]+@[\w-]+\.[\w.-]+/;
const PHONE = /(?:\+?\d[\d\s().-]{7,}\d)/;
const MONEY_OR_NUM = /[\d]/;
const BULLET = /^\s*[•▪◦*·‣—–-]\s+(.{3,120})$/;
/** "Label: Value" — the explicit form. */
const LABELLED = /^\s*([A-Z][A-Za-z0-9 /&'().-]{2,44}?)\s*[:•\t]\s*(.{1,120}?)\s*$/;
/**
 * "Submarket Vacancy 11.4%" — the IMPLICIT form, and the one that matters most in practice.
 * A PDF's text layer has no colons and no tabs: a table row arrives as a label and its figures
 * separated by spaces. Without this, a market summary or a spec table in a PDF yields nothing.
 */
const TRAILING_FIGURES = /^\s*([A-Za-z][A-Za-z0-9 /&'().,-]{2,48}?)\s+((?:\$?[\d][\d,.]*\s*(?:%|SF|PSF|RSF|USF|sf|psf|\/\s?[\d,]+\s*SF|[A-Za-z]{1,4})?\s*){1,4})$/;
/**
 * A heading. Detected by CAPITALISATION, not just brevity: an earlier version matched any short
 * capitalised line with no full stop, which swallowed short prose ("Some prose here that runs on")
 * and treated it as structure. A heading is a markdown heading, an ALL-CAPS line, or a Title Cased
 * one — where function words are allowed to stay lowercase.
 */
const FUNCTION_WORD = /^(a|an|the|and|or|of|for|in|on|at|to|by|with|from|as|per|vs)$/i;
export function isHeading(line: string): boolean {
  const text = line.trim();
  if (!text || text.length > 70) return false;
  if (/[.!?;:]$/.test(text) && !/^#{1,4}\s/.test(text)) return false;
  if (/^#{1,4}\s+\S/.test(text)) return true;
  const words = text.replace(/^#{1,4}\s*/, "").split(/\s+/).filter(Boolean);
  if (!words.length || words.length > 9) return false;
  const significant = words.filter((w) => !FUNCTION_WORD.test(w) && /[A-Za-z]/.test(w));
  if (!significant.length) return false;
  const capitalised = significant.filter((w) => /^[A-Z0-9"'(]/.test(w)).length;
  return capitalised / significant.length >= 0.75;
}
const LOCATION_HINT = new RegExp(
  // Word-bounded on purpose: without \b, "repositioned in 2021" matches /position/ and the
  // BUILDING paragraph gets filed as the location one — which is exactly what happened.
  "\\b(?:position(?:ed|s)?|situated|connectivity|subway|transit|commute[rs]?|bus (?:lines?|routes?)|highway|interstate|airport|walking distance|walk score|neighbou?rhood|surrounding|proximity|access to|steps (?:away|from)|minutes (?:away|from)|corridor|district)\\b",
  "i",
);
/** Suffixes a document title carries that are about the DOCUMENT, not the property. */
const DOC_TYPE_SUFFIX =
  /\s*[—–:-]\s*(?:[A-Za-z]+\s+)?(?:summary|overview|brochure|flyer|report|roster|rent\s*roll|memorandum|offering|specifications?|specs?|fact\s*sheet|marketing|package|data|profile)\s*$/i;

const norm = (s: string) => s.replace(/\s+/g, " ").trim();

/** A fragment, with the boilerplate filled in. */
function fragment(
  file: SourceFile,
  target: FieldTarget,
  values: Record<string, string>,
  opts: { key?: string | null; locator?: string | null; confidence?: number; group?: string | null; unit?: string | null } = {},
): FieldFragment {
  return {
    target,
    key: opts.key ?? null,
    values,
    unit: opts.unit ?? null,
    group: opts.group ?? null,
    sourceId: file.sourceId,
    locator: opts.locator ?? null,
    confidence: opts.confidence ?? 0.6,
  };
}

/** Match a sheet's header row against the row families; the best overlap wins. */
export function classifyHeader(header: string[]): { target: FieldTarget; columns: Record<number, string> } | null {
  let best: { target: FieldTarget; columns: Record<number, string>; score: number } | null = null;
  for (const family of COLUMN_PATTERNS) {
    const columns: Record<number, string> = {};
    header.forEach((cell, i) => {
      const text = norm(cell);
      if (!text) return;
      for (const [field, pattern] of Object.entries(family.fields)) {
        if (Object.values(columns).includes(field)) continue;
        if (pattern.test(text)) {
          columns[i] = field;
          return;
        }
      }
    });
    const score = Object.keys(columns).length;
    // Two matched columns is the floor: one is a coincidence, two is a shape.
    if (score >= 2 && (!best || score > best.score)) best = { target: family.target, columns, score };
  }
  return best ? { target: best.target, columns: best.columns } : null;
}

/** The row a header lives on — the first row where at least half the cells are non-numeric text. */
function headerIndex(rows: string[][]): number {
  for (let i = 0; i < Math.min(rows.length, 8); i += 1) {
    const row = rows[i]!;
    const filled = row.filter((c) => c !== "");
    if (filled.length < 2) continue;
    const wordy = filled.filter((c) => !MONEY_OR_NUM.test(c) || /[a-z]{3}/i.test(c)).length;
    if (wordy / filled.length >= 0.5) return i;
  }
  return 0;
}

function fromTables(file: SourceFile, parsed: ParsedSource): FieldFragment[] {
  const fragments: FieldFragment[] = [];
  for (const table of parsed.tables) {
    const hi = headerIndex(table.rows);
    const header = table.rows[hi] ?? [];
    const classified = classifyHeader(header);
    const body = table.rows.slice(hi + 1);

    if (classified) {
      const { target, columns } = classified;
      body.forEach((row, r) => {
        const values: Record<string, string> = {};
        for (const [index, field] of Object.entries(columns)) {
          const cell = norm(row[Number(index)] ?? "");
          if (cell) values[field] = cell;
        }
        // A row needs its identifying field to be a row at all.
        const keyField = target === "availability" ? "suite" : target === "pois" ? "place" : target === "financials.lines" ? "label" : "name";
        if (!values[keyField]) return;
        fragments.push(
          fragment(file, target, values, {
            key: values[keyField]!,
            locator: `${table.name}!row ${hi + r + 2}`,
            confidence: 0.85,
          }),
        );
      });
      continue;
    }

    // No recognisable header: a two-column sheet is a label/value ledger, anything else lands in
    // extras under the sheet's own name. Nothing is dropped for lack of a home.
    for (const [r, row] of body.entries()) {
      const filled = row.map(norm).filter(Boolean);
      if (filled.length === 2 && filled[0]!.length <= 60) {
        fragments.push(
          fragment(file, "facts", { label: filled[0]!, value: filled[1]! }, { key: filled[0]!, locator: `${table.name}!row ${hi + r + 2}`, confidence: 0.6 }),
        );
      } else if (filled.length >= 2) {
        fragments.push(
          fragment(
            file,
            "extras",
            { label: filled[0]!, value: filled.slice(1).join(" · ") },
            { key: filled[0]!, group: table.name, locator: `${table.name}!row ${hi + r + 2}`, confidence: 0.45 },
          ),
        );
      }
    }
  }
  return fragments;
}

/**
 * Rejoin hard-wrapped lines into paragraphs.
 *
 * A PDF's text layer wraps at the page width, so no single line reaches paragraph length and a
 * naive line-by-line scan finds no prose at all. Lines are joined until something says the
 * paragraph ended: a blank line, a line that is a row or a bullet or a heading, or a SHORT line
 * that ends a sentence (which is what the last line of a paragraph looks like).
 */
export function reflowParagraphs(lines: string[]): { text: string; startLine: number }[] {
  const flow = lines.map(norm);
  const lengths = flow.filter((l) => l.length > 20).map((l) => l.length).sort((a, b) => a - b);
  const typical = lengths.length ? lengths[Math.floor(lengths.length / 2)]! : 80;
  const isStructural = (line: string) =>
    !line ||
    BULLET.test(line) ||
    LABELLED.test(line) ||
    TRAILING_FIGURES.test(line) ||
    // A heading opens a section; joining it to the prose below makes the document's own title the
    // first sentence of the property's description.
    isHeading(line);

  const paragraphs: { text: string; startLine: number }[] = [];
  let current: string[] = [];
  let startLine = 0;
  const flush = () => {
    if (current.length) paragraphs.push({ text: norm(current.join(" ")), startLine });
    current = [];
  };
  flow.forEach((line, i) => {
    if (isStructural(line)) {
      flush();
      return;
    }
    if (!current.length) startLine = i;
    current.push(line);
    const endsSentence = /[.!?]["'”’)]?$/.test(line);
    if (endsSentence && line.length < typical * 0.75) flush();
  });
  flush();
  return paragraphs;
}

/** The property's name, as a document title suggests it. Low confidence on purpose: it is a guess
 * that identity clustering corroborates across files, or discards. */
export function titleCandidate(lines: string[]): string | null {
  for (const raw of lines.slice(0, 6)) {
    const line = norm(raw).replace(/^#{1,4}\s*/, "");
    if (!line || line.length > 90) continue;
    if (LABELLED.test(line) || TRAILING_FIGURES.test(line) || BULLET.test(line)) continue;
    const stripped = norm(line.replace(DOC_TYPE_SUFFIX, ""));
    if (stripped.length >= 4 && /[A-Za-z]/.test(stripped)) return stripped;
  }
  return null;
}

/**
 * `allowNarrative` is false for a source that is really a TABLE. A spreadsheet also carries a
 * flattened text view (useful for labelled figures nobody gave a header), but mining that view for
 * a title and a description yields exactly what it did before this flag existed: a property named
 * "Suite Floor Available Area (RSF) Asking Rent Status Use" and a description made of rent rows.
 */
function fromProse(file: SourceFile, parsed: ParsedSource, allowNarrative = true): FieldFragment[] {
  const fragments: FieldFragment[] = [];
  const pages = parsed.text.split("\f");
  const paragraphs: { text: string; locator: string }[] = [];

  pages.forEach((page, p) => {
    const locator = parsed.pages ? `p${p + 1}` : null;
    const lines = page.split(/\r?\n/);
    const bulletRun: string[] = [];
    let group: string | null = null;

    // Contacts are assembled over a WINDOW, not per line: a name, a title, a phone and an email
    // routinely arrive on four consecutive lines, and a per-line scan captures the email alone.
    const pending: { name?: string; title?: string; phone?: string; email?: string; locator: string | null } = { locator };
    const flushContact = () => {
      if (pending.email || pending.phone) {
        const values: Record<string, string> = {};
        for (const field of ["name", "title", "phone", "email"] as const) if (pending[field]) values[field] = pending[field]!;
        if (values.name || values.email) {
          fragments.push(fragment(file, "contacts", values, { key: values.name ?? values.email!, locator, confidence: 0.75 }));
        }
      }
      delete pending.name;
      delete pending.title;
      delete pending.phone;
      delete pending.email;
    };

    lines.forEach((raw, li) => {
      const line = norm(raw);
      if (!line) {
        flushContact();
        return;
      }

      const bullet = line.match(BULLET);
      if (bullet) {
        bulletRun.push(norm(bullet[1]!));
        return;
      }

      const email = line.match(EMAIL);
      const phone = line.match(PHONE);
      const nameLike = line.match(/^([A-Z][a-z'’-]+(?:\s+[A-Z][a-z'’-]+){1,2})(?:,\s*(.{2,60}))?$/);
      if (email || phone || nameLike) {
        if (nameLike && !email && !phone) {
          // A bare name (optionally "Name, Title") opens a contact window.
          flushContact();
          pending.name = nameLike[1]!;
          if (nameLike[2]) pending.title = norm(nameLike[2]);
          return;
        }
        if (email) pending.email = email[0];
        if (phone) pending.phone = norm(phone[0]);
        if (!pending.name) {
          const inner = line.match(/([A-Z][a-z'’-]+(?:\s+[A-Z][a-z'’-]+){1,2})/);
          if (inner) pending.name = inner[1]!;
        }
        // An email plus everything gathered so far is a complete contact.
        if (pending.email) flushContact();
        return;
      }

      const labelled = line.match(LABELLED);
      if (labelled) {
        const label = norm(labelled[1]!);
        const value = norm(labelled[2]!);
        if (value && value.length <= 80 && !/^https?:/i.test(value)) {
          fragments.push(fragment(file, "facts", { label, value }, { key: label, locator, confidence: 0.7 }));
          return;
        }
      }

      const trailing = line.match(TRAILING_FIGURES);
      if (trailing) {
        const label = norm(trailing[1]!);
        const figures = norm(trailing[2]!).split(/\s{2,}|\s(?=\$)/).map(norm).filter(Boolean);
        if (figures.length === 1) {
          fragments.push(fragment(file, "facts", { label, value: figures[0]! }, { key: label, locator, confidence: 0.65 }));
        } else if (figures.length > 1) {
          // Several figures against one label is a ledger row. Without a model there is no
          // confident typed home for it, so it lands in extras under its own heading — lossless.
          fragments.push(
            fragment(file, "extras", { label, value: figures.join(" · ") }, { key: label, group: group ?? "Figures", locator, confidence: 0.5 }),
          );
        }
        return;
      }

      if (/^https?:\/\/\S+$/i.test(line)) {
        fragments.push(fragment(file, "links", { value: line }, { locator, confidence: 0.9 }));
        return;
      }

      // A heading groups the rows that follow it.
      if (isHeading(line)) {
        flushContact();
        group = norm(line.replace(/^#{1,4}\s*/, ""));
      }
      void li;
    });
    flushContact();

    // A run of bullets is an amenity list — the most common shape in a property flyer.
    for (const item of bulletRun) {
      if (item.length <= 90) fragments.push(fragment(file, "amenities", { value: item }, { key: item, locator, confidence: 0.75 }));
    }

    for (const paragraph of reflowParagraphs(lines)) {
      if (paragraph.text.length >= 120) paragraphs.push({ text: paragraph.text, locator: locator ?? "" });
    }
  });

  // The document's title is a property-name candidate. Several sources agreeing on it is exactly
  // what identity clustering is for; one source alone stays a low-confidence guess.
  if (allowNarrative) {
    const title = titleCandidate(pages[0]?.split(/\r?\n/) ?? []);
    if (title) fragments.push(fragment(file, "property.name", { value: title }, { locator: "title", confidence: 0.55 }));
  }

  // The two long-prose slots. The location-flavoured paragraph becomes locationDescription; the
  // longest remaining one becomes the description. Same signal prepareContent already uses.
  const sorted = allowNarrative ? [...paragraphs].sort((a, b) => b.text.length - a.text.length) : [];
  const locationIdx = sorted.findIndex((p) => LOCATION_HINT.test(p.text));
  const description = sorted.find((_, i) => i !== locationIdx);
  if (description) {
    fragments.push(fragment(file, "description", { value: description.text }, { locator: description.locator || null, confidence: 0.6 }));
  }
  if (locationIdx >= 0) {
    const location = sorted[locationIdx]!;
    fragments.push(fragment(file, "locationDescription", { value: location.text }, { locator: location.locator || null, confidence: 0.6 }));
  }

  return fragments;
}

/** A canonical data.json contributes its fields directly — it is already our format. */
function fromCanonical(file: SourceFile, record: Record<string, unknown>): FieldFragment[] {
  const fragments: FieldFragment[] = [];
  const push = (target: FieldTarget, values: Record<string, string>, key?: string | null) =>
    fragments.push(fragment(file, target, values, { key: key ?? null, confidence: 0.95, locator: target }));

  const property = record.property as { name?: string; address?: string } | undefined;
  if (property?.name) push("property.name", { value: property.name });
  if (property?.address) push("property.address", { value: property.address });
  for (const field of ["description", "locationDescription", "legal"] as const) {
    const value = record[field];
    if (typeof value === "string" && value.trim()) push(field, { value });
  }
  const rows = (value: unknown) => (Array.isArray(value) ? (value as Record<string, unknown>[]) : []);
  const strings = (value: unknown) => (Array.isArray(value) ? value.filter((v): v is string => typeof v === "string") : []);

  for (const row of rows(record.facts)) if (row.label && row.value) push("facts", { label: String(row.label), value: String(row.value) }, String(row.label));
  for (const value of strings(record.amenities)) push("amenities", { value }, value);
  for (const row of rows(record.availability)) {
    const values: Record<string, string> = {};
    for (const field of ["suite", "floor", "area", "rent", "status", "use"]) if (row[field]) values[field] = String(row[field]);
    if (values.suite) push("availability", values, values.suite);
  }
  for (const row of rows(record.contacts)) {
    const values: Record<string, string> = {};
    for (const field of ["name", "title", "phone", "email"]) if (row[field]) values[field] = String(row[field]);
    if (values.name) push("contacts", values, values.name);
  }
  for (const row of rows(record.pois)) if (row.place) push("pois", { place: String(row.place), time: String(row.time ?? "") }, String(row.place));
  for (const row of rows(record.tenants)) {
    const values: Record<string, string> = { name: String(row.name ?? "") };
    for (const field of ["area", "note"]) if (row[field]) values[field] = String(row[field]);
    if (values.name) push("tenants", values, values.name);
  }
  for (const row of rows(record.contents)) if (row.label) push("contents", { label: String(row.label), page: String(row.page ?? "") }, String(row.label));
  for (const value of strings(record.links)) push("links", { value }, value);
  for (const value of strings(record.images)) push("images", { value }, value);

  const financials = record.financials as Record<string, unknown> | undefined;
  if (financials) {
    if (typeof financials.heading === "string") push("financials.heading", { value: financials.heading });
    if (typeof financials.body === "string") push("financials.body", { value: financials.body });
    for (const row of rows(financials.kpis)) push("financials.kpis", { value: String(row.value ?? ""), label: String(row.label ?? "") }, String(row.label ?? ""));
    for (const row of rows(financials.lines)) {
      push("financials.lines", { label: String(row.label ?? ""), value: String(row.value ?? ""), note: String(row.note ?? "") }, String(row.label ?? ""));
    }
  }
  const market = record.market as Record<string, unknown> | undefined;
  if (market) {
    for (const field of ["heading", "body", "quote"] as const) {
      const value = market[field];
      if (typeof value === "string" && value.trim()) push(`market.${field}` as FieldTarget, { value });
    }
    for (const row of rows(market.kpis)) push("market.kpis", { value: String(row.value ?? ""), label: String(row.label ?? "") }, String(row.label ?? ""));
    for (const row of rows(market.comps)) {
      push("market.comps", { label: String(row.label ?? ""), value: String(row.value ?? ""), note: String(row.note ?? "") }, String(row.label ?? ""));
    }
    for (const row of rows(market.highlights)) {
      push("market.highlights", { title: String(row.title ?? ""), body: String(row.body ?? "") }, String(row.title ?? ""));
    }
  }
  return fragments;
}

/**
 * Extract fragments from a parsed source. `canonical` short-circuits everything else: a canonical
 * data.json IS our format, so guessing at it would be worse than reading it.
 */
export function extractFragments(file: SourceFile, parsed: ParsedSource, opts: { canonical?: Record<string, unknown> } = {}): FieldFragment[] {
  if (opts.canonical) return fromCanonical(file, opts.canonical);
  const fragments: FieldFragment[] = [];
  if (parsed.tables.length) fragments.push(...fromTables(file, parsed));
  if (parsed.text) fragments.push(...fromProse(file, parsed, parsed.shape !== "table"));
  return dedupeFragments(fragments);
}

/** Collapse fragments that say the same thing about the same key within one source. */
export function dedupeFragments(fragments: FieldFragment[]): FieldFragment[] {
  const seen = new Map<string, FieldFragment>();
  for (const fragment of fragments) {
    const key = `${fragment.target}·${(fragment.key ?? "").toLowerCase()}·${JSON.stringify(fragment.values).toLowerCase()}`;
    const existing = seen.get(key);
    if (!existing || fragment.confidence > existing.confidence) seen.set(key, fragment);
  }
  return [...seen.values()];
}
