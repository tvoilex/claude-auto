import { describe, expect, it } from "vitest";
import { loadCatalog } from "./catalog";
import { calibrationStale, loadCalibration, predictHeight } from "./heights";

describe("heights", () => {
  const calibration = loadCalibration();

  it("loads the checked-in calibration and it matches the live catalog", () => {
    expect(calibration).toBeTruthy();
    expect(calibrationStale(loadCatalog().hash)).toBe(false);
  });

  it("returns the measured sample exactly at a grid point", () => {
    const entry = calibration!.variants["availability/availability-table"]!;
    const sample = entry.samples[0]!;
    const predicted = predictHeight("availability/availability-table", {
      items: sample.items,
      proseChars: sample.proseChars,
    });
    expect(predicted?.confidence).toBe("measured");
    expect(predicted?.hPx).toBe(sample.hPx);
  });

  it("interpolates inside the sampled range close to the per-row slope", () => {
    // Samples at 2/6/12 suites — ask for 9.
    const predicted = predictHeight("availability/availability-table", { items: 9, proseChars: 0 });
    expect(predicted?.confidence).toBe("interpolated");
    // 43px/row model: 9 rows ≈ 82.8 + 9·43 = 469.8 ± a few px.
    expect(predicted!.hPx).toBeGreaterThan(440);
    expect(predicted!.hPx).toBeLessThan(500);
  });

  it("extrapolates beyond the range on the fitted line", () => {
    const predicted = predictHeight("facts/facts-table", { items: 20, proseChars: 0 });
    expect(predicted?.confidence).toBe("extrapolated");
    expect(predicted!.hPx).toBeGreaterThan(700);
  });

  it("returns null for an uncalibrated key", () => {
    expect(predictHeight("nope/never-existed", { items: 1 })).toBeNull();
  });
});
