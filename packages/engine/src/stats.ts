/** Median of a non-empty list (mean of the two middle values for an even length). */
export function median(values: readonly number[]): number {
  if (values.length === 0) throw new Error('median of an empty list');
  const sorted = [...values].sort((a, b) => a - b);
  const mid = sorted.length >> 1;
  return sorted.length % 2 === 1 ? sorted[mid]! : (sorted[mid - 1]! + sorted[mid]!) / 2;
}

/**
 * Weighted quantile, midpoint rule: each value sits at the middle of its weight on the
 * cumulative scale, with linear interpolation in between. With equal weights this is the
 * Hazen quantile (type 5): the median of [a, b] is (a + b) / 2, its p25 is a and its p75 is b.
 */
export function weightedQuantile(
  values: readonly number[],
  weights: readonly number[],
  q: number,
): number {
  if (values.length === 0) throw new Error('quantile of an empty list');
  if (values.length !== weights.length) throw new Error('values and weights differ in length');
  const order = values.map((_, i) => i).sort((a, b) => values[a]! - values[b]!);
  const total = weights.reduce((s, w) => s + w, 0);
  if (!(total > 0)) throw new Error('weights must sum to a positive number');
  let cumulative = 0;
  const positions = order.map((i) => {
    const w = weights[i]!;
    const at = (cumulative + w / 2) / total;
    cumulative += w;
    return at;
  });
  if (q <= positions[0]!) return values[order[0]!]!;
  for (let k = 1; k < order.length; k++) {
    if (q <= positions[k]!) {
      const lo = positions[k - 1]!;
      const hi = positions[k]!;
      const a = values[order[k - 1]!]!;
      const b = values[order[k]!]!;
      return hi === lo ? b : a + ((b - a) * (q - lo)) / (hi - lo);
    }
  }
  return values[order[order.length - 1]!]!;
}

/**
 * Modified z-scores (Iglewicz & Hoaglin): 0.6745 × (x − median) / MAD. When the MAD is 0,
 * the mean absolute deviation is used instead (× 1.253314); when both are 0, scores are 0.
 */
export function modifiedZScores(values: readonly number[]): number[] {
  const med = median(values);
  const deviations = values.map((v) => Math.abs(v - med));
  const mad = median(deviations);
  if (mad > 0) return values.map((v) => (0.6745 * (v - med)) / mad);
  const meanAd = deviations.reduce((s, d) => s + d, 0) / values.length;
  if (meanAd > 0) return values.map((v) => (v - med) / (1.253314 * meanAd));
  return values.map(() => 0);
}

export const DAY_MS = 86_400_000;
