// Emit: trim content to the chosen variant's real capacity (plan_auto's trimContent,
// ported), strip planner-only fields, synthesize the chrome front/back blocks, and produce
// plan.json byte-compatible with compose.mjs plus the machine-readable PlanReport.
import type { Catalog } from "../catalog";
import { roleCapacity } from "../catalog";
import type { BuildOutput } from "./builders";
import type { ContentPrep } from "./content";
import type { PackResult } from "./pack";
import {
  KINDS,
  type BuiltSection,
  type DataJson,
  type Kind,
  type PlanContext,
  type PlanJson,
  type PlanReport,
  type Theme,
} from "./types";

/** Drop roles the variant has no slot for; slice `many` arrays to the real capacity. */
export function trimContent(
  catalog: Catalog,
  type: string,
  variantId: string,
  content: Record<string, unknown>,
): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  for (const [role, value] of Object.entries(content)) {
    const cap = roleCapacity(catalog, type, variantId, role);
    if (cap === 0) continue; // this variant has no slot for the role — content would vanish
    out[role] = Array.isArray(value) ? value.slice(0, cap) : value;
  }
  return out;
}

export interface EmitInput {
  catalog: Catalog;
  /** Recorded into plan.json so a re-run from the plan needs no model call. */
  brief?: import("../brief/types").ContentBrief | null;
  data: DataJson;
  context: PlanContext;
  kind: Kind;
  seed: number;
  theme: Theme;
  build: BuildOutput;
  /** The same prep the builders used — `toSrc` must agree with the srcs already in the content. */
  prep: ContentPrep;
  heroOwnsPage: boolean;
  packed: PackResult;
  dropped: string[];
  dataNotes: string[];
  calibrationStale: boolean;
  facetsStale: boolean;
}

export function emitPlan(input: EmitInput): { plan: PlanJson; report: PlanReport } {
  const { catalog, data, context, kind, seed, theme, build, heroOwnsPage, packed, prep } = input;
  const name = data.property.name;
  const address = data.property.address || "";

  const chrome = context.chrome ? { ...context.chrome } : undefined;
  if (chrome && build.hero.kitFront) {
    chrome.front = {
      kicker: data.financials ? "For Sale" : data.availability?.length ? "For Lease" : KINDS[kind],
    };
  }
  if (chrome && build.backWanted) {
    const team = (data.contacts || []).filter((c) => c.phone || c.email).slice(0, 3);
    chrome.back = {
      name,
      address,
      contacts: team.map((c) => ({ name: c.name, title: c.title || "", phone: c.phone || "", email: c.email || "" })),
      link: (data.links || [])[0] || null,
    };
  }

  const toPlanSection = (s: BuiltSection) => ({
    type: s.type,
    variant: s.variant,
    content: trimContent(catalog, s.type, s.variant, s.content),
    ...(s.bleed ? { bleed: true } : {}),
    ...(s.grow ? { grow: true } : {}),
  });

  const pages: PlanJson["pages"] = [];
  const reportPages: PlanReport["pages"] = [];
  if (heroOwnsPage) {
    pages.push({ label: "Cover", sections: [build.hero, ...build.coverExtras].map(toPlanSection) });
    reportPages.push({
      label: "Cover",
      sections: [build.hero, ...build.coverExtras].map((s) => `${s.type}/${s.variant}`),
      projectedFill: null,
    });
  }
  packed.pages.forEach((pageSections, i) => {
    pages.push({ sections: pageSections.map(toPlanSection) });
    reportPages.push({
      sections: pageSections.map((s) => `${s.type}/${s.variant}${s.bleed ? " [bleed]" : ""}`),
      projectedFill: packed.fills[i] ?? null,
    });
  });

  // Keyed by the artifact-relative src, because that is what compose.mjs sees in the plan.
  const alt: Record<string, string> = {};
  for (const facet of data.imageFacets ?? []) {
    if (facet.alt && facet.alt.trim()) alt[prep.toSrc(facet.path)] = facet.alt.trim();
  }

  const plan: PlanJson = {
    title: `${name} — ${KINDS[kind]}`,
    ...(Object.keys(alt).length ? { alt } : {}),
    page: { width: "8.5in", height: "11in" },
    brand: context.brand,
    ...(chrome ? { chrome } : {}),
    // Recorded, not re-derived: a re-run through planPath reproduces this plan byte-for-byte with no
    // model call, which is what keeps an LLM in the loop from costing determinism.
    ...(input.brief ? { brief: input.brief } : {}),
    pages,
  };

  const placedSections = [
    ...(heroOwnsPage ? [build.hero, ...build.coverExtras] : []),
    ...packed.pages.flat(),
  ];
  const report: PlanReport = {
    seed,
    kind,
    theme,
    placed: placedSections.map((s) => ({ type: s.type, variant: s.variant, why: s.why })),
    skips: build.skips,
    dropped: input.dropped,
    dataNotes: input.dataNotes,
    mappingNotes: context.mappingNotes,
    dataCoverage: build.dataCoverage,
    images: build.images,
    pages: reportPages,
    calibrationStale: input.calibrationStale,
    facetsStale: input.facetsStale,
    kitFront: !!build.hero.kitFront,
    backCover: !!chrome?.back,
    brief: build.briefOutcome,
  };
  return { plan, report };
}
