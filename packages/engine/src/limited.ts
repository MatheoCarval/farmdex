import type { LimitedDropStrategy } from './params.ts';

/** `count` value meaning "no limit" in the game data (H-DROP-03). */
export const UNLIMITED_COUNT = 63;

export const isLimited = (count: number) => count < UNLIMITED_COUNT;

/** Distribution of the number of successes of independent rolls (Poisson binomial). */
export function successDistribution(probs: readonly number[]): number[] {
  let dist = [1];
  for (const p of probs) {
    const next = new Array<number>(dist.length + 1).fill(0);
    for (let k = 0; k < dist.length; k++) {
      next[k]! += dist[k]! * (1 - p);
      next[k + 1]! += dist[k]! * p;
    }
    dist = next;
  }
  return dist;
}

/** Mean and variance of the copies obtained: min(count, successes) (H-DROP-03). */
export function cappedCopies(
  probs: readonly number[],
  count: number,
): { mean: number; variance: number } {
  if (!isLimited(count)) {
    return {
      mean: probs.reduce((s, p) => s + p, 0),
      variance: probs.reduce((s, p) => s + p * (1 - p), 0),
    };
  }
  let mean = 0;
  let second = 0;
  successDistribution(probs).forEach((pk, k) => {
    const copies = Math.min(count, k);
    mean += pk * copies;
    second += pk * copies * copies;
  });
  return { mean, variance: Math.max(0, second - mean * mean) };
}

/**
 * Expected copies each character gets (H-DROP-07). The sum always equals
 * `cappedCopies(probs, count).mean`; only the split between characters depends on the strategy:
 * - `independent-capped`: every successful roll has the same chance to be kept;
 * - `pp-desc`: highest prospection served first (ties: team order).
 */
export function allocateCopies(
  probs: readonly number[],
  count: number,
  strategy: LimitedDropStrategy,
  pps: readonly number[],
): number[] {
  if (!isLimited(count)) return [...probs];
  if (strategy === 'pp-desc') {
    const order = probs.map((_, i) => i).sort((a, b) => pps[b]! - pps[a]! || a - b);
    const result = new Array<number>(probs.length).fill(0);
    order.forEach((i, rank) => {
      const before = successDistribution(order.slice(0, rank).map((j) => probs[j]!));
      const roomLeft = before.slice(0, count).reduce((s, p) => s + p, 0);
      result[i] = probs[i]! * roomLeft;
    });
    return result;
  }
  return probs.map((p, i) => {
    const others = successDistribution(probs.filter((_, j) => j !== i));
    const kept = others.reduce((s, pk, k) => s + pk * Math.min(1, count / (k + 1)), 0);
    return p * kept;
  });
}
