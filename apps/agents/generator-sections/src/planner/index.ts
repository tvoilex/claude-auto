// planSmart — the deterministic smart planner: content prep → theme → scored builders →
// DP packing with ladder swaps → page-budget shedding → emit. Same inputs (data, ds context,
// kind, seed) always produce the same plan; no Date/random anywhere.
import { loadCatalog } from "../catalog";
import { USABLE_PX, USABLE_WITH_FOOT_PX } from "../geometry";
import { calibrationStale, loadCalibration, predictHeight } from "../heights";
import { prepareContent } from "./content";
import { DROP_ORDER, MAX_PAGES, buildSections } from "./builders";
import { packWithLadders, type PackResult } from "./pack";
import { emitPlan } from "./emit";
import { Selector } from "./score";
import { fnv1a, pickTheme } from "./theme";
import type { BuiltSection, PlanJson, PlanReport, PlannerInput } from "./types";

export interface PlanOutput {
  plan: PlanJson;
  report: PlanReport;
  /** Packer ladder swaps, for the pipeline log. */
  swaps: string[];
}

export function planSmart(input: PlannerInput): PlanOutput {
  const catalog = loadCatalog();
  const { data, context, kind } = input;
  const seed = input.seed ?? fnv1a(`${data.property.name}·${kind}`);
  const prep = prepareContent(data, input.htmlDir, input.dataPath, input.brief);

  // Kit anatomy gates — a CONVENTION of the DS brochure kit (plan_auto:112-118).
  const kitFrontWanted =
    input.front === "kit" ||
    (input.front === "auto" && !!context.chrome?.hasKit && ["brochure", "flyer", "leavebehind"].includes(kind));
  const backWanted =
    input.back === "on" ? !!context.chrome : input.back === "auto" && !!context.chrome?.hasKit && kind === "brochure";

  const theme = pickTheme(context, kind, seed);
  const sel = new Selector(catalog, theme, seed);
  const build = buildSections(data, prep, sel, catalog, kind, { kitFrontWanted, backWanted, brief: input.brief });

  const heroOwnsPage =
    !!build.hero.bleed || !!build.hero.kitFront || kind === "brochure" || kind === "leavebehind";
  const usablePx = context.chrome ? USABLE_WITH_FOOT_PX : USABLE_PX;
  const maxFlowPages = Math.max(1, MAX_PAGES[kind] - (heroOwnsPage ? 1 : 0));

  let flow: BuiltSection[] = heroOwnsPage ? build.flow : [build.hero, ...build.flow];
  const usedVariants = new Set(
    [build.hero, ...build.coverExtras, ...flow].map((s) => s.variant),
  );

  // Page budget: shrink the close first (contact → footer bar), then shed the most
  // decorative types (never facts/contact), re-packing after each change — plan_auto:557-583.
  const dropped: string[] = [];
  let footerTried = false;
  let packed: PackResult = packWithLadders(flow, usablePx, maxFlowPages, usedVariants);
  while (!packed.feasible) {
    if (!footerTried) {
      footerTried = true;
      const ci = flow.findIndex((s) => s.type === "contact" && s.variant !== "contact-footer");
      if (ci >= 0 && !usedVariants.has("contact-footer")) {
        const c = flow[ci]!;
        usedVariants.delete(c.variant);
        usedVariants.add("contact-footer");
        const predicted = predictHeight("contact/contact-footer", { items: 1, proseChars: 0 });
        const footer: BuiltSection = {
          ...c,
          variant: "contact-footer",
          hPx: predicted?.hPx ?? null,
          weight: 0.18,
          ladder: [],
          why: `${c.why} → footer bar (page budget)`,
        };
        flow = [...flow.slice(0, ci), footer, ...flow.slice(ci + 1)];
        packed = packWithLadders(flow, usablePx, maxFlowPages, usedVariants);
        continue;
      }
    }
    // The page budget sheds the most decorative type first. An emphasised type moves to the BACK of
    // that order, so "lead with the rent roll" survives a shed that would otherwise have taken it.
    const emphasised = new Set<string>(input.brief?.emphasis ?? []);
    const shedOrder = [...DROP_ORDER].sort((a, b) => Number(emphasised.has(a)) - Number(emphasised.has(b)));
    const dropType = shedOrder.find((t) => flow.some((s) => s.type === t));
    if (!dropType) break;
    dropped.push(dropType);
    for (const s of flow.filter((s) => s.type === dropType)) usedVariants.delete(s.variant);
    flow = flow.filter((s) => s.type !== dropType);
    packed = packWithLadders(flow, usablePx, maxFlowPages, usedVariants);
  }

  const { plan, report } = emitPlan({
    catalog,
    data,
    context,
    kind,
    seed,
    theme,
    build,
    prep,
    heroOwnsPage,
    packed,
    dropped,
    dataNotes: prep.dataNotes,
    calibrationStale: !loadCalibration() || calibrationStale(catalog.hash),
    facetsStale: sel.facetsStale,
    brief: input.brief ?? null,
  });
  return { plan, report, swaps: packed.swaps };
}
