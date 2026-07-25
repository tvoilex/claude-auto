import type { ContentBrief } from "../brief/types";

export type Kind = "brochure" | "flyer" | "onepager" | "leavebehind";

export const KINDS: Record<Kind, string> = {
  brochure: "Brochure",
  flyer: "Flyer",
  onepager: "One-Pager",
  leavebehind: "Leave-Behind",
};

/** Canonical data.json (spec/data.schema.json) — the fields the planner reads. */
export interface DataJson {
  property: { name: string; address?: string };
  description?: string;
  locationDescription?: string;
  facts?: { label: string; value: string }[];
  amenities?: string[];
  availability?: { suite: string; area?: string; rent?: string; status?: string }[];
  pois?: { place: string; time: string }[];
  contacts?: { name: string; title?: string; phone?: string; email?: string }[];
  contactMasked?: boolean;
  images?: string[];
  /** What each image IS, from the vision lane. Alt text and slugs live here; routing reads roles. */
  imageFacets?: {
    path: string;
    subject?: string;
    orientation?: "landscape" | "portrait" | "square";
    cropSafe?: boolean;
    suitability?: string[];
    alt?: string;
    slug?: string;
    /** False when nothing looked at the image and the role came from its filename. */
    seen?: boolean;
    confidence?: number;
  }[];
  /** role → image paths, best first. The lane's fold ranked these; the planner does not re-rank. */
  imageRoles?: Record<string, string[]>;
  links?: string[];
  legal?: string | null;
  financials?: {
    heading?: string;
    body?: string;
    kpis?: { value: string; label: string }[];
    lines?: { label: string; value: string; note?: string }[];
  };
  tenants?: { name: string; area?: string; note?: string }[];
  market?: {
    heading?: string;
    body?: string;
    quote?: string;
    kpis?: { value: string; label: string }[];
    comps?: { label: string; value: string; note?: string }[];
    highlights?: { title: string; body: string }[];
  };
  contents?: { label: string; page?: string }[];
  meta?: { kind?: Kind };
  baseDir?: string;
}

/** emit_plan_context.mjs's output — brand + chrome resolution done by the v4 libs in place. */
export interface ChromeProfile {
  brand: string;
  footerMarkSvg: string | null;
  headLogoSvg: string | null;
  coverLogoSvg: string | null;
  disclaimer: string | null;
  pageNumbers: boolean;
  hasKit: boolean;
  /** Synthesized by the planner (plan_auto:589-605 logic), not by the DS libs. */
  front?: { kicker: string };
  back?: {
    name: string;
    address: string;
    contacts: { name: string; title: string; phone: string; email: string }[];
    link: string | null;
  };
}

export interface PlanContext {
  dsDir: string | null;
  brand: { tokens: string; fontFace: string };
  mappingNotes: string[];
  chrome: ChromeProfile | null;
}

export interface PlannerInput {
  data: DataJson;
  /** select_content's constraints. Absent → the planner behaves exactly as it always has. */
  brief?: ContentBrief | null;
  context: PlanContext;
  kind: Kind;
  seed?: number;
  front: "kit" | "bleed" | "auto";
  back: "on" | "off" | "auto";
  /** Directory brochure.html will live in — media srcs are emitted relative to it. */
  htmlDir: string;
  /** Absolute path of data.json (relative image paths resolve against its dir/baseDir). */
  dataPath: string;
}

/** A planned section before emit: content is UNTRIMMED (raw), height is the predicted
 * natural render height at the trimmed volumes. */
export interface BuiltSection {
  type: string;
  variant: string;
  content: Record<string, unknown>;
  /** Predicted natural height; null → no calibration (fallback weight drives packing). */
  hPx: number | null;
  /** plan_auto-style page-fraction guess, the degraded-mode packing signal. */
  weight: number;
  /** Volumes used for the height prediction (ladder swaps re-predict with these). */
  volumes: { items: number; proseChars: number };
  /** Same-type alternatives (eligible, score-acceptable), for packer ladder swaps. */
  ladder: string[];
  bleed?: boolean;
  kitFront?: boolean;
  grow?: boolean;
  /** Continuation pin — sections sharing a pin must land on the same or consecutive pages. */
  pin?: string;
  why: string;
}

export interface PlannedPage {
  label?: string;
  sections: BuiltSection[];
  /** Projected fill of the usable content run (1.0 = perfectly full), null on cover pages. */
  projectedFill: number | null;
}

export interface DataCoverage {
  fullyPlaced: string[];
  split: { section: string; into: number; rows: number }[];
  trimmed: { section: string; shown: number; of: number; reason: string }[];
}

export interface Theme {
  tone: "light" | "dark-accented";
  structures: string[];
  darkBudget: number;
  note: string;
}

export interface PlanReport {
  seed: number;
  kind: Kind;
  theme: Theme;
  /** Every placed section with the builder's why line — the "section support" report. */
  placed: { type: string; variant: string; why: string }[];
  skips: [string, string][];
  dropped: string[];
  dataNotes: string[];
  mappingNotes: string[];
  dataCoverage: DataCoverage;
  pages: { label?: string; sections: string[]; projectedFill: number | null }[];
  calibrationStale: boolean;
  facetsStale: boolean;
  kitFront: boolean;
  backCover: boolean;
  /** What the brief asked for and what the planner did with it — reported, never silent. */
  brief: { emphasis: string[]; excluded: string[]; honoured: string[]; ignored: string[]; notes: string[] } | null;
  /**
   * Where every image went, and WHY it went there.
   *
   * "hsjoah12673.png → floor (vision: floorplan)" vs "→ gallery (filename only, no vision call)".
   * Without the evidence a reader cannot tell whether the agent knew or guessed, which is the only
   * question worth asking when a photograph lands somewhere odd.
   */
  images: { path: string; section: string; role: string; evidence: string }[];
}

/** The plan.json shape compose.mjs consumes (plus this package's `grow` extension). */
export interface PlanJson {
  title: string;
  /**
   * src → alt text, for every image the plan placed.
   *
   * A sidecar rather than a content role: the same photograph used twice has the same alt, and the
   * role vocabulary should not grow a parallel entry for every media family. compose.mjs looks alt up
   * by src when filling an image slot.
   */
  alt?: Record<string, string>;
  /** The brief this plan was built from, recorded so a re-run from the plan needs no model call.
   * compose.mjs reads only title/page/brand/chrome/pages, so an extra key is inert to it. */
  brief?: ContentBrief;
  page: { width: string; height: string };
  brand: { tokens: string; fontFace: string };
  chrome?: ChromeProfile;
  pages: {
    label?: string;
    sections: {
      type: string;
      variant: string;
      content: Record<string, unknown>;
      bleed?: boolean;
      grow?: boolean;
    }[];
  }[];
}
