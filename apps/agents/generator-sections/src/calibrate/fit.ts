// Least-squares height model per variant: hPx ≈ basePx + perItem·items + perProseChar·chars.
// Raw samples are kept alongside the fitted line — prediction interpolates samples inside
// the measured range and only trusts the line outside it.
import type { SampleDescriptor } from "./plans";

export interface HeightModel {
  basePx: number;
  perItem: Record<string, number>;
  perProseChar: number;
  r2: number;
}

export interface VariantCalibration {
  samples: { items: number; proseChars: number; hPx: number }[];
  model: HeightModel;
  family: string | null;
}

/** Solve min ‖Xβ − y‖ for up to 3 columns via normal equations with a tiny ridge term
 * (degenerate batteries — single sample, constant axis — stay solvable). */
function leastSquares(X: number[][], y: number[]): number[] {
  const cols = X[0]!.length;
  const XtX: number[][] = Array.from({ length: cols }, () => Array(cols).fill(0));
  const Xty: number[] = Array(cols).fill(0);
  for (let r = 0; r < X.length; r++) {
    for (let i = 0; i < cols; i++) {
      Xty[i]! += X[r]![i]! * y[r]!;
      for (let j = 0; j < cols; j++) XtX[i]![j]! += X[r]![i]! * X[r]![j]!;
    }
  }
  for (let i = 0; i < cols; i++) XtX[i]![i]! += 1e-6;
  // Gaussian elimination.
  const A = XtX.map((row, i) => [...row, Xty[i]!]);
  for (let i = 0; i < cols; i++) {
    let pivot = i;
    for (let r = i + 1; r < cols; r++) if (Math.abs(A[r]![i]!) > Math.abs(A[pivot]![i]!)) pivot = r;
    [A[i], A[pivot]] = [A[pivot]!, A[i]!];
    const div = A[i]![i]!;
    if (Math.abs(div) < 1e-12) continue;
    for (let j = i; j <= cols; j++) A[i]![j]! /= div;
    for (let r = 0; r < cols; r++) {
      if (r === i) continue;
      const factor = A[r]![i]!;
      for (let j = i; j <= cols; j++) A[r]![j]! -= factor * A[i]![j]!;
    }
  }
  return A.map((row) => row[cols]!);
}

export function fitVariant(descriptors: SampleDescriptor[]): VariantCalibration | null {
  const measured = descriptors.filter((d) => typeof d.hPx === "number" && d.hPx! > 0);
  if (!measured.length) return null;
  const family = measured[0]!.family;
  const varyItems = new Set(measured.map((d) => d.items)).size > 1;
  const varyProse = new Set(measured.map((d) => d.proseChars)).size > 1;
  const X = measured.map((d) => {
    const row = [1];
    if (varyItems) row.push(d.items);
    if (varyProse) row.push(d.proseChars);
    return row;
  });
  const y = measured.map((d) => d.hPx!);
  const beta = leastSquares(X, y);
  let k = 1;
  const perItemSlope = varyItems ? beta[k++]! : 0;
  const perProse = varyProse ? beta[k]! : 0;
  const predict = (d: SampleDescriptor) =>
    beta[0]! + (varyItems ? perItemSlope * d.items : 0) + (varyProse ? perProse * d.proseChars : 0);
  const mean = y.reduce((a, b) => a + b, 0) / y.length;
  const ssTot = y.reduce((a, v) => a + (v - mean) ** 2, 0);
  const ssRes = measured.reduce((a, d) => a + (d.hPx! - predict(d)) ** 2, 0);
  const r2 = ssTot < 1e-9 ? 1 : Math.max(0, 1 - ssRes / ssTot);
  return {
    samples: measured.map((d) => ({ items: d.items, proseChars: d.proseChars, hPx: d.hPx! })),
    model: {
      basePx: +beta[0]!.toFixed(1),
      perItem: family && varyItems ? { [family]: +perItemSlope.toFixed(2) } : {},
      perProseChar: +perProse.toFixed(4),
      r2: +r2.toFixed(4),
    },
    family,
  };
}
