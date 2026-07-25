// Content prep — a line-for-line port of plan_auto.mjs's data massaging (:84-189): the
// duplicate-narrative sentence-tail split, record-quirk notes, fact prioritization +
// near-duplicate figure suppression, and the photo cursor that flows images hero → story →
// gallery. Facts stay verbatim; nothing is rewritten.
import { dirname, isAbsolute, join, relative, resolve } from "node:path";
import type { DataJson } from "./types";

export interface ContentPrep {
  name: string;
  address: string;
  city: string;
  links: string[];
  legal: string | null;
  summaryBody: string;
  storyBody: string;
  dataNotes: string[];
  facts: { label: string; value: string }[];
  heroMetrics: { label: string; value: string }[];
  mapImg: string | null;
  planImg: string | null;
  photos: string[];
  /** Next unused photo as an artifact-relative src, or null when exhausted. */
  takePhoto: () => string | null;
  photosRemaining: () => number;
  toSrc: (rel: string) => string;
}

const SENT_SPLIT = /(?<=[.!?]["'”’)]?)\s+(?=["'“‘(]?[A-Z0-9])/;
const LOCATION_TAIL =
  /(position|situated|connectivit|subway|transit|commut|bus (?:lines?|routes?)|highway|interstate|airport|walking distance|walk score|neighborhood|surrounding|proximity|access to|steps (?:away|from)|minutes (?:away|from))/i;
const normWs = (s: string) => (s || "").replace(/\s+/g, " ").trim();

const FACT_PRIORITY = [
  /total building area/i,
  /total available area/i,
  /available direct/i,
  /year built/i,
  /floors|stories/i,
  /parking/i,
  /max contiguous/i,
  /tenancy/i,
  /building status/i,
  /land use/i,
  /property sub type/i,
  /average rent/i,
  /min available/i,
  /zoning/i,
];

export function prepareContent(
  data: DataJson,
  htmlDir: string,
  dataPath: string,
  brief?: { factOrder?: string[]; amenityOrder?: string[] } | null,
): ContentPrep {
  const name = data.property.name;
  const address = data.property.address || "";
  const city = address.split(",")[1]?.trim() || "";
  const links = data.links || [];
  const legal = data.legal || null;
  const dataNotes: string[] = [];

  // Duplicate-narrative guard: same paragraph as both description and locationDescription →
  // split at sentence boundaries, location-flavored TAIL becomes the story (verbatim subsets).
  let summaryBody = data.description || "";
  let storyBody = data.locationDescription || "";
  {
    const a = normWs(summaryBody);
    const b = normWs(storyBody);
    if (a && b && (a === b || a.includes(b) || b.includes(a))) {
      const sentences = (a.length >= b.length ? a : b).split(SENT_SPLIT);
      let tail = sentences.length;
      while (tail > Math.ceil(sentences.length / 2) && LOCATION_TAIL.test(sentences[tail - 1]!)) tail -= 1;
      if (tail === sentences.length) tail = Math.max(1, sentences.length - Math.max(1, Math.ceil(sentences.length / 3)));
      summaryBody = sentences.slice(0, tail).join(" ");
      storyBody = sentences.slice(tail).join(" ");
      dataNotes.push(
        `description and locationDescription were the same text — split it: ${tail} sentence(s) → summary, ${sentences.length - tail} → story (verbatim subsets, nothing rewritten)`,
      );
    }
  }

  // Record-internal sanity notes: available area exceeding building area etc.
  {
    const num = (v: unknown) => {
      const m = String(v).replace(/,/g, "").match(/[\d.]+/);
      return m ? parseFloat(m[0]) : null;
    };
    const building = (data.facts || []).find((f) => /total building area/i.test(f.label));
    const avail = (data.facts || []).find((f) => /total available area/i.test(f.label));
    const bN = building ? num(building.value) : null;
    const aN = avail ? num(avail.value) : null;
    if (bN != null && aN != null && aN > bN) {
      dataNotes.push(
        `record quirk: ${avail!.label} (${avail!.value}) exceeds ${building!.label} (${building!.value}) — both kept verbatim; worth a sentence to the user`,
      );
    }
  }

  // Facts: priority-sort, then suppress near-duplicate figures.
  //
  // A brief's factOrder replaces the built-in priority list for the labels it names — that is the
  // content DECISION select_content owns ("for this property, available area matters more than the
  // year built"). Labels it does not name keep their built-in rank, so a partial brief narrows the
  // order rather than discarding it, and trimming to a variant's capacity still happens in code.
  const briefRank = new Map((brief?.factOrder ?? []).map((label, i) => [label.trim().toLowerCase(), i]));
  const factScore = (f: { label: string }) => {
    const named = briefRank.get(f.label.trim().toLowerCase());
    if (named !== undefined) return named - briefRank.size; // ahead of everything unnamed
    const i = FACT_PRIORITY.findIndex((re) => re.test(f.label));
    return i < 0 ? FACT_PRIORITY.length : i;
  };
  const factsSorted = [...(data.facts || [])].sort((a, b) => factScore(a) - factScore(b));
  const facts: { label: string; value: string }[] = [];
  const seenDigits = new Set<string>();
  for (const f of factsSorted) {
    const digits = String(f.value).replace(/\D/g, "");
    if (digits.length > 2 && seenDigits.has(digits)) continue;
    if (digits.length > 2) seenDigits.add(digits);
    facts.push(f);
  }
  const heroMetrics = facts.filter((f) => String(f.value).length <= 12).slice(0, 4);

  // Images: reserve map/plan files for their sections; the rest flow hero → story → gallery.
  const toSrc = (rel: string) => {
    const abs = isAbsolute(rel) ? rel : join(data.baseDir || dirname(resolve(dataPath)), rel);
    return relative(htmlDir, abs)
      .split("/")
      .map((seg) => seg.replace(/ /g, "%20"))
      .join("/");
  };
  const allImages = data.images || [];
  const mapImg = allImages.find((f) => /map/i.test(f)) || null;
  const planImg = allImages.find((f) => /plan|floor/i.test(f)) || null;
  const photos = allImages.filter((f) => f !== mapImg && f !== planImg);
  let photoCursor = 0;
  const takePhoto = () => (photoCursor < photos.length ? toSrc(photos[photoCursor++]!) : null);

  return {
    name,
    address,
    city,
    links,
    legal,
    summaryBody,
    storyBody,
    dataNotes,
    facts,
    heroMetrics,
    mapImg,
    planImg,
    photos,
    takePhoto,
    photosRemaining: () => photos.length - photoCursor,
    toSrc,
  };
}
