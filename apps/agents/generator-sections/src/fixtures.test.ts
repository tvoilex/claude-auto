// The golden record, and determinism.
//
// These two together are what make the rest of the suite trustworthy. Every other test asserts a
// rule; this one asserts the OUTCOME — the committed pile still produces the committed record, field
// for field. An extraction regression that no unit test happens to cover shows up here as a diff,
// and accepting it takes a deliberate `pnpm fixture:golden --write` in the same commit.
import { tmpdir } from "node:os";
import { describe, expect, it } from "vitest";
import { buildGolden, readGolden } from "./fixtures";
import { planSmart } from "./planner/index";
import type { DataJson, PlanContext, PlannerInput } from "./planner/types";

describe("the golden record", () => {
  it("still produces the committed record, field for field", async () => {
    const current = await buildGolden();
    const golden = readGolden();
    // Deep-equal on the whole shape, so a new field or a lost one both fail. The message names the
    // command that accepts a deliberate change.
    expect(current, "the pile produces a different record — run `pnpm fixture:golden --write` to accept it").toEqual(golden);
  }, 120_000);

  it("keeps the record complete enough to compose from", () => {
    const { record, identity, skipped, assumptions, provenance } = readGolden();
    const r = record as Record<string, any>;
    expect(identity.name).toBe("Westgate Commons");
    expect(r.availability).toHaveLength(8);
    expect(r.facts.length).toBeGreaterThanOrEqual(9);
    expect(r.amenities).toHaveLength(6);
    expect(r.contacts[0].email).toBe("marcus.idowu@example.com");
    expect(r.images).toHaveLength(2);
    // Every value verbatim: the record's one promise.
    expect(r.availability[0].rent).toBe("$26.50");
    expect(r.facts.find((f: { label: string }) => f.label === "Total Building Area").value).toBe("214,600 SF");
    // The corrupt file and the archive are both accounted for, with codes.
    expect(skipped.map((s) => s.code).sort()).toEqual(["CORRUPT", "NOT_RELEVANT"]);
    // A computed total is an assumption, not a fact from nowhere.
    expect(assumptions.some((a) => a.about === "total available area")).toBe(true);
    // Provenance covers what was placed.
    expect(provenance.length).toBeGreaterThan(30);
  });
});

describe("determinism", () => {
  // The end-to-end check (`pnpm determinism`) composes twice with Chrome and compares bytes. This is
  // the fast half: the planner is where nondeterminism would actually creep in, via the seeded
  // jitter or an unsorted map iteration.
  const RECORD = readGolden().record as DataJson & Record<string, unknown>;
  const CONTEXT: PlanContext = {
    dsDir: null,
    brand: { tokens: ":root{--tpl-heading:#111116;}", fontFace: "" },
    mappingNotes: [],
    chrome: null,
  };
  const plan = (seed?: number) =>
    planSmart({
      data: RECORD,
      context: CONTEXT,
      kind: "brochure",
      front: "auto",
      back: "auto",
      htmlDir: tmpdir(),
      dataPath: `${tmpdir()}/data.json`,
      ...(seed != null ? { seed } : {}),
    } as PlannerInput);

  it("produces a byte-identical plan for the same record and seed", () => {
    expect(JSON.stringify(plan(4242).plan)).toBe(JSON.stringify(plan(4242).plan));
  });

  it("derives the same default seed from the record, so no seed is still deterministic", () => {
    expect(plan().report.seed).toBe(plan().report.seed);
    expect(JSON.stringify(plan().plan)).toBe(JSON.stringify(plan().plan));
  });

  it("actually varies with the seed — otherwise the previous test proves nothing", () => {
    const a = JSON.stringify(plan(1).plan);
    const b = JSON.stringify(plan(999_983).plan);
    expect(a).not.toBe(b);
  });
});
