// Reading a composed artifact back, WITHOUT vision.
//
// compose.mjs renames each slot marker `data-slot-role="fact.value"` to `data-role="fact.value"`
// as it fills it, so the finished HTML still says exactly where every value landed. That is what
// makes a vision-free placement audit possible at all: the artifact is self-describing, and the
// audit reads the same markers the editor does rather than guessing from pixels.
import { readFileSync } from "node:fs";
import { JSDOM } from "jsdom";

export interface PlacedValue {
  page: number;
  /** Index of the section among the page's [data-component] children. */
  sectionIndex: number;
  sectionType: string;
  variant: string;
  role: string;
  /** role family — "fact" for "fact.value". The unit type-appropriateness is judged on. */
  family: string;
  /** Text content, or the src for an image slot. */
  value: string;
}

export interface ArtifactPage {
  page: number;
  label: string | null;
  furniture: string | null;
  sections: { sectionIndex: number; type: string; variant: string; headings: string[]; valueCount: number }[];
}

export interface ArtifactRead {
  pages: ArtifactPage[];
  values: PlacedValue[];
  /** Every non-furniture page's section count — an empty content page is a finding. */
  pageCount: number;
}

const familyOf = (role: string): string => role.split(".")[0] ?? role;

/** Normalize for comparison: collapse whitespace, drop the characters that differ only in
 * typography (nbsp, curly quotes, en/em dashes), and casefold. A value that survived compose
 * intact must compare equal to the record's own copy of it. */
export function normalizeValue(raw: string): string {
  return String(raw)
    .replace(/[   ]/g, " ")
    .replace(/[‘’‛]/g, "'")
    .replace(/[“”]/g, '"')
    .replace(/[‐-―]/g, "-")
    .replace(/\s+/g, " ")
    .trim()
    .toLowerCase();
}

/** Read a composed brochure.html into its placement facts. */
export function readArtifact(htmlPath: string): ArtifactRead {
  const dom = new JSDOM(readFileSync(htmlPath, "utf8"));
  const doc = dom.window.document;
  const pages: ArtifactPage[] = [];
  const values: PlacedValue[] = [];

  const pageEls = [...doc.querySelectorAll("section.page")];
  pageEls.forEach((pageEl, pageIdx) => {
    const page = pageIdx + 1;
    const sections: ArtifactPage["sections"] = [];
    const sectionEls = [...pageEl.querySelectorAll(":scope > [data-component]")];
    sectionEls.forEach((sectionEl, sectionIndex) => {
      const sectionType = sectionEl.getAttribute("data-component") ?? "";
      const variant = sectionEl.getAttribute("data-variant") ?? "";
      const headings: string[] = [];
      let valueCount = 0;
      for (const slot of sectionEl.querySelectorAll("[data-role]")) {
        const role = slot.getAttribute("data-role") ?? "";
        const kind = slot.getAttribute("data-kind") ?? "text";
        const value = kind === "image" ? (slot.getAttribute("src") ?? "") : (slot.textContent ?? "");
        if (!value.trim()) continue;
        valueCount += 1;
        if (role === "copy.heading" || role === "copy.eyebrow" || role === "copy.subhead") headings.push(value.trim());
        values.push({
          page,
          sectionIndex,
          sectionType,
          variant,
          role,
          family: familyOf(role),
          value: value.trim(),
        });
      }
      sections.push({ sectionIndex, type: sectionType, variant, headings, valueCount });
    });
    pages.push({
      page,
      label: pageEl.getAttribute("data-label"),
      furniture: pageEl.getAttribute("data-furniture"),
      sections,
    });
  });

  dom.window.close();
  return { pages, values, pageCount: pageEls.length };
}

/** An index from normalized value → where it landed. Many values repeat (a heading and a
 * fact label can share text), so this is one-to-many by design. */
export function indexByValue(values: PlacedValue[]): Map<string, PlacedValue[]> {
  const index = new Map<string, PlacedValue[]>();
  for (const placed of values) {
    const key = normalizeValue(placed.value);
    if (!key) continue;
    const bucket = index.get(key);
    if (bucket) bucket.push(placed);
    else index.set(key, [placed]);
  }
  return index;
}
