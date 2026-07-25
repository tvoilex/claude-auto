// The record gate, and what it may fail the run over.
//
// From the same live run: `contacts[0].name is required (non-empty string)`. One contact mined from an
// email address that had no name beside it, and a sixteen-image pile composed nothing at all. Worse,
// the report came back `status: error` — which reads as "the tool is broken", so the next person
// debugs the machine instead of adding a name to a spreadsheet.
//
// Two rules, tested here: a row the spec would reject is dropped and NAMED, and a record that still
// cannot pass is a verdict about the pile (fail, exit 1), never an error about the machine.
import { describe, expect, it } from "vitest";
import { deterministicNarrative } from "../report-fallback";
import { pruneUnusableRows, readRowRequirements } from "./prune";
import { plausibleIdentity, resolveIdentity } from "./reconcile";
import type { FieldFragment } from "./types";

describe("the spec's row requirements", () => {
  it("are read out of lib-spec.mjs, so there is only one definition of valid", () => {
    const requirements = readRowRequirements();
    expect(requirements.get("contacts")).toEqual(["name"]);
    expect(requirements.get("facts")).toEqual(["label", "value"]);
    expect(requirements.get("availability")).toEqual(["suite"]);
    expect(requirements.get("pois")).toEqual(["place", "time"]);
    // Including the nested blocks, which is where a hand-copied table would have gone stale first.
    expect(requirements.get("financials.kpis")).toEqual(["value", "label"]);
    expect(requirements.get("market.highlights")).toEqual(["title"]);
  });
});

describe("pruning the rows the gate would reject", () => {
  it("drops the nameless contact that failed a live run, and keeps the real one", () => {
    const { record, dropped } = pruneUnusableRows({
      property: { name: "Westgate Commons" },
      contacts: [
        { email: "marcus.idowu@example.com", phone: "214-555-0142" },
        { name: "Dana Whitfield", title: "Leasing Director" },
      ],
    });
    expect((record.contacts as unknown[])).toHaveLength(1);
    expect((record.contacts as { name: string }[])[0]!.name).toBe("Dana Whitfield");
    // Named, with a trace back to what was lost — not a silent deletion.
    expect(dropped).toHaveLength(1);
    expect(dropped[0]).toMatch(/contacts\[0\]/);
    expect(dropped[0]).toMatch(/marcus\.idowu@example\.com/);
    expect(dropped[0]).toMatch(/no name/);
  });

  it("removes a family that pruning emptied, so 'is there any availability?' still means something", () => {
    const { record, dropped } = pruneUnusableRows({
      property: { name: "X" },
      availability: [{ area: "2,430 SF" }, { rent: "$26.50" }],
    });
    expect("availability" in record).toBe(false);
    expect(dropped).toHaveLength(2);
  });

  it("leaves a valid record byte-identical", () => {
    const input = {
      property: { name: "Westgate Commons" },
      facts: [{ label: "Year Built", value: "1998" }],
      contacts: [{ name: "Dana Whitfield" }],
      amenities: ["Fitness center", "Conference center"],
    };
    const { record, dropped } = pruneUnusableRows(input);
    expect(dropped).toEqual([]);
    expect(JSON.stringify(record)).toBe(JSON.stringify(input));
  });

  it("does not mutate the dossier it was given", () => {
    const input = { property: { name: "X" }, contacts: [{ email: "a@b.c" }] };
    pruneUnusableRows(input);
    expect(input.contacts).toHaveLength(1);
  });

  it("prunes non-string entries out of the string families", () => {
    const { record, dropped } = pruneUnusableRows({ property: { name: "X" }, amenities: ["Fitness center", null, 42] });
    expect(record.amenities).toEqual(["Fitness center"]);
    expect(dropped[0]).toMatch(/2 amenities entries/);
  });

  it("prunes nothing when it cannot read the requirements — the gate still has the final word", () => {
    const input = { property: { name: "X" }, contacts: [{ email: "a@b.c" }] };
    const { record, dropped } = pruneUnusableRows(input, new Map());
    expect(record.contacts).toHaveLength(1);
    expect(dropped).toEqual([]);
  });

  it("never touches a required TOP-LEVEL field: a nameless record must still fail", () => {
    const { record, dropped } = pruneUnusableRows({ facts: [{ label: "a", value: "b" }] });
    expect("property" in record).toBe(false);
    expect(dropped).toEqual([]);
  });
});

describe("what can be a property's name", () => {
  const fragment = (value: string, confidence = 0.9): FieldFragment => ({
    target: "property.name",
    key: null,
    values: { value },
    unit: null,
    group: null,
    sourceId: "property copy.txt",
    locator: null,
    confidence,
  });

  it("rejects the JSON debris that became a real brochure's title", () => {
    expect(plausibleIdentity('"attributes": {')).toBe(false);
    expect(plausibleIdentity("{")).toBe(false);
    expect(plausibleIdentity("</div>")).toBe(false);
    expect(plausibleIdentity("Name__c")).toBe(false);
    expect(plausibleIdentity("property.name")).toBe(false);
    expect(plausibleIdentity("214,600")).toBe(false);
    expect(plausibleIdentity("—")).toBe(false);
  });

  it("accepts the names a real pile actually carries", () => {
    expect(plausibleIdentity("Westgate Commons")).toBe(true);
    expect(plausibleIdentity("1200 Dallas Parkway")).toBe(true);
    // Parentheses are not debris on their own — the test is the SHAPE of the whole string.
    expect(plausibleIdentity("The Offices at Clearfork (Building B)")).toBe(true);
    expect(plausibleIdentity("Tour Montparnasse")).toBe(true);
    expect(plausibleIdentity("PS Business Parks — Sterling")).toBe(true);
  });

  it("leaves the record nameless rather than crowning the only candidate when it is debris", () => {
    const identity = resolveIdentity([fragment('"attributes": {')]);
    // Honest failure: persist_dossier then fails with `property.name`, which someone can act on.
    expect(identity.name).toBe("");
  });

  it("still picks the real name when debris and a name arrive together", () => {
    const identity = resolveIdentity([fragment('"attributes": {', 0.95), fragment("Westgate Commons", 0.6)]);
    expect(identity.name).toBe("Westgate Commons");
  });
});

describe("a pile that yields no record", () => {
  const fatal = { message: "the pile did not yield a valid property record — property.name is required (non-empty string)", kind: "record" as const };

  it("is a verdict about the data, not an error about the machine", () => {
    const narrative = deterministicNarrative({
      result: null,
      fatal,
      skippedSources: [{ sourceId: "scan-of-flyer.pdf", code: "EMPTY", reason: "no text layer (4 page(s)) — a scan needs OCR" }],
    });
    // status fail → exit 1 → "we shipped nothing and here is why", not "the tool broke".
    expect(narrative.status).toBe("fail");
    expect(narrative.summary).toMatch(/property\.name is required/);
    expect(narrative.summary).toMatch(/scan-of-flyer\.pdf \(EMPTY\)/);
    // The unread sources are in the report body too, so the fix is obvious without reading a log.
    expect(narrative.dataNotes[0]).toMatch(/no text layer/);
  });

  it("stays an error when the machine really did fail", () => {
    const narrative = deterministicNarrative({ result: null, fatal: { message: "CHROME is not set", kind: "env" } });
    expect(narrative.status).toBe("error");
    expect(narrative.summary).toMatch(/CHROME is not set/);
  });

  it("says something useful even with no fatal recorded at all", () => {
    expect(deterministicNarrative({ result: null }).status).toBe("error");
  });
});
