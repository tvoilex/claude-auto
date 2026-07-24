// Height prediction from data/calibration.json: nearest-sample interpolation inside the
// measured range (grid samples beat the fitted line there), linear model outside it.
import { readFileSync } from "node:fs";
import { CALIBRATION_JSON } from "./config";
import type { HeightModel } from "./calibrate/fit";

export interface CalibrationFile {
  catalogHash: string;
  pageBox: {
    widthPx: number;
    heightPx: number;
    padYPx: number;
    gapPx: number;
    footPadPx: number;
    usablePx: number;
    usableWithFootPx: number;
  };
  variants: Record<
    string,
    { samples: { items: number; proseChars: number; hPx: number }[]; model: HeightModel; family: string | null }
  >;
}

export type Confidence = "measured" | "interpolated" | "extrapolated" | "fallback";

export interface HeightPrediction {
  hPx: number;
  confidence: Confidence;
}

let cached: CalibrationFile | null | undefined;

export function loadCalibration(): CalibrationFile | null {
  if (cached !== undefined) return cached;
  try {
    cached = JSON.parse(readFileSync(CALIBRATION_JSON, "utf8")) as CalibrationFile;
  } catch {
    cached = null;
  }
  return cached;
}

/** True when the checked-in calibration was generated from a different library catalog. */
export function calibrationStale(catalogHash: string): boolean {
  const calibration = loadCalibration();
  return !!calibration && calibration.catalogHash !== catalogHash;
}

/** Predict the natural rendered height of `type/variantId` holding `items` rows of its
 * dominant repeat family and `proseChars` of body text. Null when never calibrated. */
export function predictHeight(
  variantKey: string,
  volumes: { items?: number; proseChars?: number },
): HeightPrediction | null {
  const calibration = loadCalibration();
  const entry = calibration?.variants[variantKey];
  if (!entry) return null;
  const items = volumes.items ?? 0;
  const proseChars = volumes.proseChars ?? 0;

  const exact = entry.samples.find((s) => s.items === items && s.proseChars === proseChars);
  if (exact) return { hPx: exact.hPx, confidence: "measured" };

  const { model, samples } = entry;
  const line = (i: number, p: number) =>
    model.basePx + (Object.values(model.perItem)[0] ?? 0) * i + model.perProseChar * p;

  const itemsRange = [Math.min(...samples.map((s) => s.items)), Math.max(...samples.map((s) => s.items))] as const;
  const proseRange = [
    Math.min(...samples.map((s) => s.proseChars)),
    Math.max(...samples.map((s) => s.proseChars)),
  ] as const;
  const inRange = items >= itemsRange[0] && items <= itemsRange[1] && proseChars >= proseRange[0] && proseChars <= proseRange[1];

  if (inRange && model.r2 >= 0.5) {
    // Anchor the line to the nearest sample so grid measurements dominate locally: predict
    // the delta along the line from that sample's coordinates.
    const nearest = [...samples].sort(
      (a, b) =>
        Math.abs(a.items - items) + Math.abs(a.proseChars - proseChars) / 300 -
        (Math.abs(b.items - items) + Math.abs(b.proseChars - proseChars) / 300),
    )[0]!;
    const hPx = nearest.hPx + (line(items, proseChars) - line(nearest.items, nearest.proseChars));
    return { hPx: Math.max(0, hPx), confidence: "interpolated" };
  }
  if (model.r2 >= 0.5) {
    return { hPx: Math.max(0, line(items, proseChars)), confidence: "extrapolated" };
  }
  const nearest = [...samples].sort(
    (a, b) =>
      Math.abs(a.items - items) + Math.abs(a.proseChars - proseChars) / 300 -
      (Math.abs(b.items - items) + Math.abs(b.proseChars - proseChars) / 300),
  )[0]!;
  return { hPx: nearest.hPx, confidence: "fallback" };
}
