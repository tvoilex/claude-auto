// Repair's two halves: proposing a diff from findings, and applying one to a plan.
//
// The applying half is where the safety lives — the model proposes, this refuses. So the tests
// lean on the refusals: a variant that does not exist, a section that carries the record's spine,
// a move that would empty a page, and above all a "fix" for fabrication that fabricates something
// else. Each of those is a way a repair round could make the artifact worse while reporting success.
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { applyRepair, type RepairOp } from "./apply";
import { deterministicDiff, proposeRepair, stripUnsupportedSentences } from "./diff";
import type { PlanShape } from "../validate/placement";
import type { Finding } from "../validate/types";

const dirs: string[] = [];
afterEach(() => {
  for (const dir of dirs.splice(0)) rmSync(dir, { recursive: true, force: true });
});

const RECORD = {
  property: { name: "Spaces The Colonnade" },
  facts: [
    { label: "Total Building Area", value: "312,000 SF" },
    { label: "Year Built", value: "1985" },
  ],
  availability: [
    { suite: "1200", area: "2,430 SF", rent: "$28.00" },
    { suite: "1450", area: "5,120 SF", rent: "$29.50" },
  ],
};

const PLAN: PlanShape = {
  pages: [
    { label: "Cover", sections: [{ type: "hero", variant: "hero-stat", content: { "copy.heading": "Spaces The Colonnade" } }] },
    {
      sections: [
        {
          type: "summary",
          variant: "summary-lede",
          content: { "copy.heading": "Property Overview", "copy.body": "A renovated tower. It offers 480,000 SF of space." },
        },
        {
          type: "gallery",
          variant: "gallery-triptych",
          content: { "media.photo": ["images/1.webp", "images/2.webp", "images/3.webp"] },
        },
      ],
    },
    {
      sections: [
        {
          type: "availability",
          variant: "availability-table",
          content: { "suite.name": ["1200", "1450", "0900", "0700", "0500"], "suite.area": ["2,430 SF", "5,120 SF", "1,880 SF", "900 SF", "1,200 SF"] },
        },
      ],
    },
  ],
};

function planDir(plan: PlanShape = PLAN, record: Record<string, unknown> = RECORD) {
  const dir = mkdtempSync(join(tmpdir(), "repair-"));
  dirs.push(dir);
  writeFileSync(join(dir, "plan.json"), JSON.stringify(plan, null, 2));
  writeFileSync(join(dir, "data.json"), JSON.stringify(record));
  return dir;
}

const apply = (dir: string, ops: RepairOp[]) => applyRepair(join(dir, "plan.json"), join(dir, "data.json"), ops);
const readPlan = (dir: string) => JSON.parse(readFileSync(join(dir, "plan.json"), "utf8")) as PlanShape;

const finding = (over: Partial<Finding>): Finding => ({
  kind: "UNDERFILLED",
  severity: "warn",
  page: 2,
  sectionIndex: null,
  sectionType: null,
  variant: null,
  detail: "x",
  fix: "grow-section",
  ...over,
});

describe("applyRepair", () => {
  it("grows a section and writes the plan", () => {
    const dir = planDir();
    const result = apply(dir, [{ op: "grow", page: 2, sectionIndex: 1 }]);
    expect(result.changed).toBe(true);
    expect(result.applied[0]).toMatch(/grow gallery\/gallery-triptych/);
    expect(readPlan(dir).pages[1]!.sections[1]!.grow).toBe(true);
  });

  it("refuses to grow twice — a no-op round would burn the budget", () => {
    const dir = planDir();
    apply(dir, [{ op: "grow", page: 2, sectionIndex: 1 }]);
    const again = apply(dir, [{ op: "grow", page: 2, sectionIndex: 1 }]);
    expect(again.changed).toBe(false);
    expect(again.rejected[0]).toMatch(/already grows/);
  });

  it("swaps to a real variant and trims each list to its capacity", () => {
    const dir = planDir();
    const result = apply(dir, [{ op: "swap-variant", page: 3, sectionIndex: 0, variant: "availability-cards" }]);
    expect(result.changed).toBe(true);
    const section = readPlan(dir).pages[2]!.sections[0]!;
    expect(section.variant).toBe("availability-cards");
    // Whatever availability-cards holds, the plan must not carry more than that.
    const names = section.content["suite.name"] as string[];
    expect(names.length).toBeLessThanOrEqual(5);
    if (names.length < 5) expect(result.applied[0]).toMatch(/trimmed to capacity/);
  });

  it("refuses a variant that does not exist", () => {
    const dir = planDir();
    const result = apply(dir, [{ op: "swap-variant", page: 3, sectionIndex: 0, variant: "availability-does-not-exist" }]);
    expect(result.changed).toBe(false);
    expect(result.rejected[0]).toMatch(/is not a variant of availability/);
  });

  it("refuses to drop a section carrying the record's spine", () => {
    const dir = planDir();
    const result = apply(dir, [{ op: "drop-section", page: 3, sectionIndex: 0 }]);
    expect(result.changed).toBe(false);
    expect(result.rejected[0]).toMatch(/carries the record's spine/);
  });

  it("refuses to drop the only section on a page — that trades a finding for a worse one", () => {
    const dir = planDir();
    const result = apply(dir, [{ op: "drop-section", page: 1, sectionIndex: 0 }]);
    expect(result.changed).toBe(false);
    expect(result.rejected.join(" ")).toMatch(/spine|empty page/);
  });

  it("drops a droppable section and says where its content is recorded", () => {
    const dir = planDir();
    const result = apply(dir, [{ op: "drop-section", page: 2, sectionIndex: 1 }]);
    expect(result.changed).toBe(true);
    expect(result.applied[0]).toMatch(/recorded in dataCoverage, not lost silently/);
    expect(readPlan(dir).pages[1]!.sections).toHaveLength(1);
  });

  it("trims a list role", () => {
    const dir = planDir();
    const result = apply(dir, [{ op: "trim-role", page: 3, sectionIndex: 0, role: "suite.name", keep: 3 }]);
    expect(result.changed).toBe(true);
    expect((readPlan(dir).pages[2]!.sections[0]!.content["suite.name"] as string[]).length).toBe(3);
  });

  it("moves a section between content pages and removes the page it emptied", () => {
    const dir = planDir();
    const result = apply(dir, [{ op: "move-section", page: 3, sectionIndex: 0, toPage: 2 }]);
    expect(result.changed).toBe(true);
    const plan = readPlan(dir);
    expect(plan.pages).toHaveLength(2);
    expect(plan.pages[1]!.sections.map((s) => s.type)).toEqual(["summary", "gallery", "availability"]);
  });

  it("refuses to restructure the cover", () => {
    const dir = planDir();
    const result = apply(dir, [{ op: "move-section", page: 2, sectionIndex: 0, toPage: 1 }]);
    expect(result.changed).toBe(false);
    expect(result.rejected[0]).toMatch(/cover's anatomy is fixed/);
  });

  it("rewrites authored copy that drops the unsupported figure", () => {
    const dir = planDir();
    const result = apply(dir, [{ op: "rewrite-copy", page: 2, sectionIndex: 0, role: "copy.body", text: "A renovated tower in Addison." }]);
    expect(result.changed).toBe(true);
    expect(readPlan(dir).pages[1]!.sections[0]!.content["copy.body"]).toBe("A renovated tower in Addison.");
  });

  it("refuses a rewrite that fabricates something ELSE — repair must not fix fabrication by fabricating", () => {
    const dir = planDir();
    const result = apply(dir, [{ op: "rewrite-copy", page: 2, sectionIndex: 0, role: "copy.body", text: "A renovated tower of 275,000 SF." }]);
    expect(result.changed).toBe(false);
    expect(result.rejected[0]).toMatch(/still states "275,000"/);
  });

  it("allows a rewrite that restates a figure the record holds", () => {
    const dir = planDir();
    const result = apply(dir, [{ op: "rewrite-copy", page: 2, sectionIndex: 0, role: "copy.body", text: "312,000 SF, built in 1985." }]);
    expect(result.changed).toBe(true);
  });

  it("refuses to rewrite a non-copy role", () => {
    const dir = planDir();
    const result = apply(dir, [{ op: "rewrite-copy", page: 3, sectionIndex: 0, role: "suite.name", text: "whatever" }]);
    expect(result.changed).toBe(false);
    expect(result.rejected[0]).toMatch(/only authored prose may be rewritten/);
  });

  it("leaves the plan untouched when every op is refused", () => {
    const dir = planDir();
    const before = readFileSync(join(dir, "plan.json"), "utf8");
    apply(dir, [{ op: "swap-variant", page: 3, sectionIndex: 0, variant: "nope" }]);
    expect(readFileSync(join(dir, "plan.json"), "utf8")).toBe(before);
  });

  it("reports a missing section rather than throwing", () => {
    const dir = planDir();
    const result = apply(dir, [{ op: "grow", page: 99, sectionIndex: 4 }]);
    expect(result.changed).toBe(false);
    expect(result.rejected[0]).toMatch(/no section at page 99/);
  });
});

describe("deterministicDiff", () => {
  it("grows the page's last media-bearing section to close a blank band", () => {
    const diff = deterministicDiff([finding({ kind: "BLANK_RUN", severity: "hard", page: 2, measured: { gapPx: 300 } })], PLAN);
    expect(diff.ops).toEqual([{ op: "grow", page: 2, sectionIndex: 1 }]);
    expect(diff.why).toMatch(/grow gallery/);
  });

  it("swaps to a denser variant when the section already grows", () => {
    const grown: PlanShape = {
      pages: PLAN.pages.map((p, i) => (i === 1 ? { ...p, sections: p.sections.map((s, j) => (j === 1 ? { ...s, grow: true } : s)) } : p)),
    };
    const diff = deterministicDiff([finding({ kind: "UNDERFILLED", page: 2 })], grown);
    expect(diff.ops[0]!.op).toBe("swap-variant");
  });

  it("sheds the tail of the longest list on a clipped page", () => {
    const diff = deterministicDiff([finding({ kind: "CLIPPED", severity: "hard", page: 3 })], PLAN);
    expect(diff.ops[0]).toMatchObject({ op: "trim-role", page: 3, sectionIndex: 0, role: "suite.name", keep: 3 });
  });

  it("drops a section that shows nothing but its heading", () => {
    const diff = deterministicDiff([finding({ kind: "ORPHAN_HEAD", severity: "hard", page: 2, sectionIndex: 1 })], PLAN);
    expect(diff.ops).toEqual([{ op: "drop-section", page: 2, sectionIndex: 1 }]);
  });

  it("strips the sentence carrying an unsupported figure", () => {
    const diff = deterministicDiff(
      [
        finding({
          kind: "FABRICATION",
          severity: "hard",
          page: 2,
          sectionIndex: 0,
          detail: 'authored copy.body states "480,000", which appears nowhere in the record',
          field: { target: "copy.body", key: null, value: "A renovated tower. It offers 480,000 SF of space." },
        }),
      ],
      PLAN,
    );
    expect(diff.ops[0]).toMatchObject({ op: "rewrite-copy", role: "copy.body", text: "A renovated tower." });
  });

  it("proposes nothing for findings with no mechanical move, and says so", () => {
    const diff = deterministicDiff([finding({ kind: "MISSING", severity: "hard", page: null })], PLAN);
    expect(diff.ops).toEqual([]);
    expect(diff.why).toMatch(/nothing mechanical applies/);
  });

  it("never proposes two ops for the same section in one round", () => {
    const diff = deterministicDiff(
      [finding({ kind: "BLANK_RUN", severity: "hard", page: 2 }), finding({ kind: "UNDERFILLED", severity: "warn", page: 2 })],
      PLAN,
    );
    const keys = diff.ops.map((o) => `${o.page}:${o.sectionIndex}`);
    expect(new Set(keys).size).toBe(keys.length);
  });
});

describe("proposeRepair", () => {
  it("uses an injected proposal over the mechanical one", async () => {
    const diff = await proposeRepair([finding({ kind: "BLANK_RUN", severity: "hard", page: 2 })], PLAN, {
      propose: async () => ({ ops: [{ op: "swap-variant", page: 2, sectionIndex: 1, variant: "gallery-mosaic" }], why: "model" }),
    });
    expect(diff.ops[0]).toMatchObject({ op: "swap-variant", variant: "gallery-mosaic" });
  });

  it("keeps the mechanical floor when the model gives up but a move exists", async () => {
    const diff = await proposeRepair([finding({ kind: "BLANK_RUN", severity: "hard", page: 2 })], PLAN, {
      propose: async () => ({ ops: [], why: "nothing to do" }),
    });
    expect(diff.ops).toEqual([{ op: "grow", page: 2, sectionIndex: 1 }]);
  });

  it("falls back to the floor when the model throws", async () => {
    const diff = await proposeRepair([finding({ kind: "BLANK_RUN", severity: "hard", page: 2 })], PLAN, {
      propose: async () => {
        throw new Error("provider down");
      },
    });
    expect(diff.ops).toEqual([{ op: "grow", page: 2, sectionIndex: 1 }]);
  });
});

describe("stripUnsupportedSentences", () => {
  it("removes only the sentence carrying the quoted specific", () => {
    expect(stripUnsupportedSentences("One. Two 480,000 SF. Three.", 'states "480,000"')).toBe("One. Three.");
  });

  it("leaves text alone when the quoted specific is not in it", () => {
    expect(stripUnsupportedSentences("One. Two.", 'states "999"')).toBe("One. Two.");
  });
});
