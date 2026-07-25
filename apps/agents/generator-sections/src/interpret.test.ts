// interpret is an LLM node, so it is tested the way the candidates judge is: the model call is
// an injected seam and every case runs with a frozen response — no API key, no network. The
// heuristic path gets the same treatment, because it is what a keyless run actually uses.
import { describe, expect, it } from "vitest";
import { heuristicIntent, interpretRequest } from "./interpret";

describe("heuristicIntent", () => {
  it("resolves the brand from the installed design systems", () => {
    expect(heuristicIntent("smart CBRE brochure for the Dallas Parkway property").ds).toBe("CBRE");
    expect(heuristicIntent("a Savills flyer for rock creek village").ds).toBe("Savills");
  });

  it("strips filler and the brand from the property hint", () => {
    const intent = heuristicIntent("smart CBRE brochure for the Dallas Parkway property");
    expect(intent.data).toBe("Dallas Parkway");
    expect(intent.kind).toBe("brochure");
  });

  it("reads the kind from the request", () => {
    expect(heuristicIntent("CBRE flyer for westgate").kind).toBe("flyer");
    expect(heuristicIntent("a CBRE one-pager for westgate").kind).toBe("onepager");
    expect(heuristicIntent("CBRE leave-behind for westgate").kind).toBe("leavebehind");
    expect(heuristicIntent("CBRE brochure for westgate").kind).toBe("brochure");
  });

  it("treats a plan.json path as a resume, with no data/ds", () => {
    const intent = heuristicIntent("re-run my edited plan at artifacts/rock-creek--cbre--smart/plan.json");
    expect(intent.planPath).toBe("artifacts/rock-creek--cbre--smart/plan.json");
    expect(intent.data).toBeNull();
    expect(intent.ds).toBeNull();
  });

  it("only asks for candidates when the request does", () => {
    expect(heuristicIntent("CBRE brochure for westgate").candidates).toBeNull();
    expect(heuristicIntent("compose 3 candidates for westgate on CBRE").candidates).toBe(3);
    expect(heuristicIntent("give me options for westgate on CBRE").candidates).toBe(3);
  });

  it("picks up seed, front and back only when named", () => {
    const plain = heuristicIntent("CBRE brochure for westgate");
    expect([plain.seed, plain.front, plain.back]).toEqual([null, "auto", "auto"]);
    expect(heuristicIntent("CBRE brochure for westgate seed 42").seed).toBe(42);
    expect(heuristicIntent("CBRE bleed cover brochure for westgate").front).toBe("bleed");
    expect(heuristicIntent("CBRE brochure for westgate with no back cover").back).toBe("off");
  });

  it("keeps street numbers in the hint but drops a candidate count", () => {
    expect(heuristicIntent("CBRE brochure for 2300 Valley View").data).toContain("2300");
    expect(heuristicIntent("compose 3 candidates for 2300 Valley View on CBRE").data).not.toMatch(/\b3\b/);
  });

  it("says in `why` that it was a heuristic parse — a surprising run must be explainable", () => {
    expect(heuristicIntent("CBRE brochure for westgate").why).toMatch(/heuristic parse \(no model\)/);
  });
});

describe("interpretRequest with an injected model", () => {
  const frozen = {
    data: "Dallas Parkway",
    ds: "CBRE",
    kind: "brochure" as const,
    seed: null,
    front: "auto" as const,
    back: "auto" as const,
    planPath: null,
    candidates: null,
    why: 'model: "Dallas Parkway" named the property, "CBRE" the brand',
  };

  it("uses the model's arguments verbatim", async () => {
    const intent = await interpretRequest("something wordy about the Colonnade", { resolve: async () => frozen });
    expect(intent.data).toBe("Dallas Parkway");
    expect(intent.ds).toBe("CBRE");
    expect(intent.why).toMatch(/^model:/);
  });

  it("fills a null hint from the heuristic rather than failing the run", async () => {
    const intent = await interpretRequest("CBRE brochure for westgate", {
      resolve: async () => ({ ...frozen, data: null, ds: null }),
    });
    expect(intent.ds).toBe("CBRE");
    expect(intent.data).toBe("westgate");
  });

  it("does NOT invent data/ds when the model chose a plan resume", async () => {
    const intent = await interpretRequest("re-run artifacts/x/plan.json", {
      resolve: async () => ({ ...frozen, data: null, ds: null, planPath: "artifacts/x/plan.json" }),
    });
    expect(intent.planPath).toBe("artifacts/x/plan.json");
    expect(intent.data).toBeNull();
    expect(intent.ds).toBeNull();
  });

  it("falls back to the heuristic when the provider throws, and says so", async () => {
    const intent = await interpretRequest("smart CBRE brochure for Dallas Parkway", {
      resolve: async () => {
        throw new Error("429 rate limited");
      },
    });
    expect(intent.ds).toBe("CBRE");
    expect(intent.data).toBe("Dallas Parkway");
    expect(intent.why).toMatch(/model call failed \(429 rate limited\)/);
  });
});
