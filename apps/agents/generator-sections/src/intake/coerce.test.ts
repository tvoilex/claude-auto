// The lane boundary's tests, written from a live 16-image run that lost three files.
//
// Every envelope below is the shape a real model actually produced: a floor plan described in 240
// characters because it is covered in labels, a site map with no dedupeKey, a facet with a role that
// is not in our enum. The old boundary rejected each of them, called the rejection a PROVIDER_ERROR,
// retried it twice — a schema violation being perfectly reproducible — and then dropped the file from
// both the record and the skip list. The pile's only floor plan and only site map disappeared from a
// brochure that had them.
//
// So these tests assert two things: that a repairable envelope is repaired, and that an unrepairable
// one still leaves the FILE in the record with what its name implies. Losing data is the failure the
// lane exists to prevent.
import { describe, expect, it } from "vitest";
import { imageLaneResultSchema, textLaneResultSchema } from "../tools/submit_lane_result";
import { SchemaError, clip, coerceImageArgs, coerceTextArgs, slugify, suitabilityFromName } from "./coerce";
import { runImageWorker } from "./image/vision";
import { RepeatableError } from "./text/parse";
import type { SourceFile } from "./types";

const imageFile = (name: string): SourceFile => ({
  sourceId: `images/${name}`,
  path: `/tmp/${name}`,
  name,
  ext: name.split(".").pop()!,
  bytes: 120_000,
  sha256: "d3adb33fcafe1234567890abcdef",
  head: null,
});

/** What the vision model returned for images/floor-plan.png on the run that lost it. */
const LIVE_FLOOR_PLAN = {
  sourceId: "images/floor-plan.png",
  facets: [
    {
      path: "images/floor-plan.png",
      subject:
        "Architectural floor plan drawing of level 12 showing suite 1200 with reception, four private offices, an open workstation area, a conference room, a break room, restrooms, elevator lobby and stair cores, with dimension strings and room labels throughout",
      orientation: "landscape",
      cropSafe: false,
      suitability: ["floorplan"],
      alt: "Floor plan of level 12 showing suite 1200 divided into reception, four private offices, an open workspace, a conference room, a break room and the elevator lobby, annotated with dimensions and room names for each space in the tenancy",
      confidence: 0.9,
    },
  ],
};

describe("the image lane boundary", () => {
  it("repairs the envelope that cost a live run its floor plan", () => {
    const { args, notes } = coerceImageArgs(LIVE_FLOOR_PLAN, imageFile("floor-plan.png"));
    const parsed = imageLaneResultSchema.safeParse(args);
    expect(parsed.success, parsed.success ? "" : JSON.stringify(parsed.error?.issues)).toBe(true);

    const facet = parsed.data!.facets[0]!;
    expect(facet.subject.length).toBeLessThanOrEqual(120);
    expect(facet.alt.length).toBeLessThanOrEqual(200);
    // The clip keeps the front of the description — where a model puts the subject.
    expect(facet.subject.startsWith("Architectural floor plan drawing of level 12")).toBe(true);
    expect(facet.subject.endsWith("…")).toBe(true);
    // The role it reported survives: this is the file the Floor Plan section needs.
    expect(facet.suitability).toEqual(["floorplan"]);
    expect(facet.dedupeKey).toBe("file:d3adb33fcafe");
    // Every repair is stated. A boundary that rewrites silently is worse than one that rejects.
    expect(notes.some((n) => /subject was \d+ chars/.test(n))).toBe(true);
    expect(notes.some((n) => /dedupeKey/.test(n))).toBe(true);
  });

  it("infers the role from the filename when the model's role is not one of ours", () => {
    const { args, notes } = coerceImageArgs(
      { facets: [{ subject: "a site map", suitability: ["diagram", "infographic"], dedupeKey: "k" }] },
      imageFile("location-map.png"),
    );
    const facet = imageLaneResultSchema.parse(args).facets[0]!;
    expect(facet.suitability).toEqual(["map"]);
    expect(notes.some((n) => /suitability/.test(n))).toBe(true);
  });

  it("never invents crop-safety, because a bad bleed hero is a ruined cover", () => {
    const { args } = coerceImageArgs({ facets: [{ subject: "tower at dusk", dedupeKey: "k" }] }, imageFile("exterior-dusk.jpg"));
    expect(imageLaneResultSchema.parse(args).facets[0]!.cropSafe).toBe(false);
  });

  it("reads a bare facet that came back without the envelope around it", () => {
    const { args, notes } = coerceImageArgs(
      { subject: "glass lobby", orientation: "portrait", cropSafe: true, suitability: ["gallery"], alt: "a lobby", dedupeKey: "k", confidence: 0.8 },
      imageFile("lobby.jpg"),
    );
    const parsed = imageLaneResultSchema.parse(args);
    expect(parsed.facets).toHaveLength(1);
    expect(parsed.facets[0]!.orientation).toBe("portrait");
    expect(notes.some((n) => /`facets` array/.test(n))).toBe(true);
  });

  it("keeps the file when the reply cannot be salvaged at all", async () => {
    const result = await runImageWorker(imageFile("skyline-strip.png"), {
      describe: async () => {
        throw new SchemaError("submit_lane_result did not validate: expected string, received undefined");
      },
    });
    expect(result.isError).toBe(false);
    if (result.isError) return;
    // The whole point: one fragment, carrying what the name implies, instead of a lost file.
    expect(result.fragments).toHaveLength(1);
    expect(result.partial).toBe(true);
    expect(result.warnings.join(" ")).toMatch(/did not fit the lane schema/);
    // And it must not claim we looked at it — we did, and the look failed.
    expect((result.fragments[0] as { subject: string }).subject).toMatch(/did not fit the lane schema/);
  });

  it("still retries a fault that a retry could actually fix", async () => {
    await expect(
      runImageWorker(imageFile("aerial.jpg"), {
        describe: async () => {
          throw new RepeatableError("RATE_LIMIT", "429 slow down");
        },
      }),
    ).rejects.toThrow(RepeatableError);
  });

  it("routes by filename the same way in both fallbacks", () => {
    expect(suitabilityFromName("floor-plan-level-3.png")).toEqual(["floorplan"]);
    expect(suitabilityFromName("site-map.png")).toEqual(["map"]);
    expect(suitabilityFromName("CBRE-logo.svg")).toEqual(["logo"]);
    expect(suitabilityFromName("team.jpg")).toEqual(["portrait"]);
    expect(suitabilityFromName("kitchen-panorama.jpg")).toEqual(["hero", "gallery"]);
  });
});

describe("the proposed name", () => {
  it("is filename-safe whatever the model wrote", () => {
    expect(slugify("Glass Office Tower, from the Plaza!", "x")).toBe("glass-office-tower-from-the-plaza");
    expect(slugify("  LEVEL 12 — Floor Plan  ", "x")).toBe("level-12-floor-plan");
    expect(slugify("café façade", "x")).toBe("cafe-facade");
    // Six words is the cap: a name is a label, not a caption.
    expect(slugify("one two three four five six seven eight", "x")).toBe("one-two-three-four-five-six");
    expect(slugify("lobby.jpg", "x")).toBe("lobby");
  });

  it("falls back to the filename, and never to a string of digits", () => {
    // "hsjoah12673" is not a name — but a slug of digits is no better, so a name with no letters
    // in it at all is refused and the file keeps whatever the drop called it.
    expect(slugify("", "hsjoah12673.png")).toBe("hsjoah12673");
    expect(slugify("2024 08 11", "4823.jpg")).toBe("image");
    expect(slugify("", "")).toBe("image");
  });

  it("is derived when the model omits it, and noted", () => {
    const { args, notes } = coerceImageArgs({ facets: [{ subject: "Glass office tower from the plaza", dedupeKey: "k" }] }, imageFile("IMG_4823.jpg"));
    expect(imageLaneResultSchema.parse(args).facets[0]!.slug).toBe("glass-office-tower-from-the-plaza");
    expect(notes.some((n) => /no slug/.test(n))).toBe(true);
  });

  it("marks a described image as seen — the model cannot claim otherwise", () => {
    const { args } = coerceImageArgs({ facets: [{ subject: "a tower", dedupeKey: "k", seen: false }] }, imageFile("a.jpg"));
    expect(imageLaneResultSchema.parse(args).facets[0]!.seen).toBe(true);
  });
});

describe("clip", () => {
  it("cuts on a word boundary and counts the ellipsis", () => {
    const clipped = clip("the quick brown fox jumps over the lazy dog", 20);
    expect(clipped.length).toBeLessThanOrEqual(20);
    expect(clipped).toBe("the quick brown fox…");
  });

  it("leaves a string that already fits completely alone", () => {
    expect(clip("  glass office tower  ", 120)).toBe("glass office tower");
  });

  it("cuts mid-word rather than losing most of the budget to one long token", () => {
    expect(clip("Bahnhofstrasse-Grossmünsterplatz-Uraniastrasse", 20)).toHaveLength(20);
  });
});

describe("the text lane boundary", () => {
  it("files an unrecognised target under extras instead of dropping the fact", () => {
    const { args, notes } = coerceTextArgs(
      { fragments: [{ target: "property.yearRenovated", values: { value: "2019" }, confidence: 0.8 }] },
      { sourceId: "om.pdf" },
    );
    const fragment = textLaneResultSchema.parse(args).fragments[0]!;
    expect(fragment.target).toBe("extras");
    expect(fragment.group).toBe("property yearRenovated");
    expect(fragment.values.value).toBe("2019");
    expect(notes.some((n) => /is not a target/.test(n))).toBe(true);
  });

  it("drops a value that is not a string rather than reformatting it", () => {
    // 2430 where the source said "2,430 SF" has already lost the formatting the record promises.
    const { args, notes } = coerceTextArgs(
      { fragments: [{ target: "availability", key: "1200", values: { suite: "1200", area: 2430 }, confidence: 0.9 }] },
      { sourceId: "rent-roll.csv" },
    );
    const fragment = textLaneResultSchema.parse(args).fragments[0]!;
    expect(fragment.values).toEqual({ suite: "1200" });
    expect(notes.some((n) => /other than a string/.test(n))).toBe(true);
  });

  it("fills the sourceId the worker re-stamps anyway", () => {
    const { args } = coerceTextArgs({ fragments: [{ target: "facts", values: { label: "Year Built", value: "1998" }, confidence: 0.9 }] }, { sourceId: "spec.docx" });
    const parsed = textLaneResultSchema.parse(args);
    expect(parsed.sourceId).toBe("spec.docx");
    expect(parsed.fragments[0]!.sourceId).toBe("spec.docx");
  });

  it("drops a fragment with nothing left in it, and keeps the rest", () => {
    const { args } = coerceTextArgs(
      {
        fragments: [
          { target: "facts", values: {}, confidence: 0.9 },
          { target: "facts", values: { label: "Parking", value: "3.5/1,000 SF" }, confidence: 0.9 },
        ],
      },
      { sourceId: "spec.docx" },
    );
    const parsed = textLaneResultSchema.parse(args);
    expect(parsed.fragments).toHaveLength(1);
    expect(parsed.fragments[0]!.values.label).toBe("Parking");
  });

  it("sends a row target that arrived as a bare value to extras, not into the table as a nameless row", () => {
    const { args } = coerceTextArgs({ fragments: [{ target: "contacts", values: { value: "someone@example.com" }, confidence: 0.5 }] }, { sourceId: "om.pdf" });
    const fragment = textLaneResultSchema.parse(args).fragments[0]!;
    expect(fragment.target).toBe("extras");
    expect(fragment.group).toBe("contacts");
  });

  it("clamps a confidence outside the range instead of failing on it", () => {
    const { args } = coerceTextArgs({ fragments: [{ target: "facts", values: { label: "a", value: "b" }, confidence: 4 }] }, { sourceId: "x.md" });
    expect(textLaneResultSchema.parse(args).fragments[0]!.confidence).toBe(1);
  });
});
