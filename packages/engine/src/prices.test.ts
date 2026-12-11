import { TraceStepSchema, type PricesBundle } from '@farmdex/schema';
import { describe, expect, it } from 'vitest';
import { hypothesesOf } from './explain.ts';
import { DEFAULT_PRICE_PARAMS } from './params.ts';
import {
  createPriceBook,
  estimatePrice,
  pickPrice,
  samplesFromBundle,
  type PriceSample,
} from './prices.ts';
import { median, modifiedZScores, weightedQuantile } from './stats.ts';
import { DAY, NOW } from './test-helpers.ts';

const sample = (unitPrice: number, daysAgo = 0, lotSize: number | null = 1): PriceSample => ({
  unitPrice,
  lotSize,
  observedAt: NOW - daysAgo * DAY,
  source: 'huzounet',
});

describe('stats', () => {
  it('computes medians', () => {
    expect(median([3, 1, 2])).toBe(2);
    expect(median([4, 1, 3, 2])).toBe(2.5);
  });

  it('computes Hazen quantiles with equal weights', () => {
    expect(weightedQuantile([10, 20], [1, 1], 0.25)).toBe(10);
    expect(weightedQuantile([10, 20], [1, 1], 0.5)).toBe(15);
    expect(weightedQuantile([20, 10], [1, 1], 0.75)).toBe(20);
    expect(weightedQuantile([7], [0.3], 0.5)).toBe(7);
  });

  it('moves the weighted median toward heavier values', () => {
    expect(weightedQuantile([10, 20], [3, 1], 0.5)).toBeLessThan(15);
    expect(weightedQuantile([10, 20], [1, 3], 0.5)).toBeGreaterThan(15);
  });

  it('flags outliers with modified z-scores, with a fallback when the MAD is 0', () => {
    const z = modifiedZScores([10, 11, 10.5, 50]);
    expect(Math.abs(z[3]!)).toBeGreaterThan(3.5);
    expect(Math.abs(z[0]!)).toBeLessThan(3.5);
    const flat = modifiedZScores([5, 5, 5, 9]);
    expect(flat[3]).toBeGreaterThan(0);
    expect(modifiedZScores([2, 2, 2])).toEqual([0, 0, 0]);
  });
});

describe('estimatePrice', () => {
  it('returns null without usable readings', () => {
    expect(estimatePrice([], NOW).value).toBeNull();
    expect(estimatePrice([sample(1)], NOW).value).toBeNull();
  });

  it('drops noise and outliers, then takes the weighted median', () => {
    const e = estimatePrice(
      [sample(1), sample(100), sample(110), sample(105), sample(5000)],
      NOW,
    ).value!;
    expect(e.rejected).toEqual({ noise: 1, lotSize: 0, outliers: 1 });
    expect(e.used).toBe(3);
    expect(e.median).toBe(105);
    expect(e.p25).toBeLessThanOrEqual(e.median);
    expect(e.p75).toBeGreaterThanOrEqual(e.median);
  });

  it('weights recent readings more', () => {
    const e = estimatePrice([sample(100, 0), sample(200, 60)], NOW).value!;
    expect(e.median).toBeLessThan(110);
    expect(e.latest).toBe(100);
    expect(e.ageDays).toBe(0);
  });

  it('can keep a single lot size', () => {
    const params = { ...DEFAULT_PRICE_PARAMS, lotSize: 100 as const };
    const e = estimatePrice(
      [sample(10, 0, 1), sample(8, 0, 100), sample(9, 0, null)],
      NOW,
      params,
    ).value!;
    expect(e.used).toBe(1);
    expect(e.median).toBe(8);
    expect(e.rejected.lotSize).toBe(2);
  });

  it('scores confidence from count, freshness and dispersion (H-PRICE-06)', () => {
    const two = estimatePrice([sample(100), sample(100)], NOW).value!;
    expect(two.confidence).toBeCloseTo(0.75);
    expect(two.reliability).toBe('reliable');
    const one = estimatePrice([sample(100)], NOW).value!;
    expect(one.confidence).toBeCloseTo(0.5);
    expect(one.reliability).toBe('indicative');
    const old = estimatePrice([sample(100, 90)], NOW).value!;
    expect(old.confidence).toBeCloseTo(0.5 * 0.125);
    expect(old.reliability).toBe('unknown');
    const spread = estimatePrice([sample(100), sample(300)], NOW).value!;
    expect(spread.confidence).toBeLessThan(two.confidence);
  });

  it('explains itself with valid trace steps and hypotheses', () => {
    const r = estimatePrice([sample(1), sample(100), sample(120), sample(110)], NOW);
    for (const s of r.trace) expect(TraceStepSchema.safeParse(s).success).toBe(true);
    expect(hypothesesOf(r.trace)).toEqual([
      'H-PRICE-01',
      'H-PRICE-02',
      'H-PRICE-03',
      'H-PRICE-06',
      'H-PRICE-07',
    ]);
  });
});

describe('pickPrice / createPriceBook', () => {
  const samples = [sample(100, 0), sample(200, 0), sample(150, 1)];

  it('applies the price mode', () => {
    const e = estimatePrice(samples, NOW);
    expect(pickPrice(e, 'conservative').value).toBe(e.value!.p25);
    expect(pickPrice(e, 'median').value).toBe(e.value!.median);
    expect(pickPrice(e, 'optimistic').value).toBe(e.value!.p75);
    expect(pickPrice(e, 'latest').value).toBe(150);
    expect(pickPrice(e, 'median', 42).value).toBe(42);
  });

  it('quotes prices, overrides first', () => {
    const book = createPriceBook(new Map([[1, samples]]), {
      now: NOW,
      mode: 'median',
      overrides: { 2: 500 },
    });
    expect(book.quote(1)?.unitPrice).toBe(book.explain(1).value);
    expect(book.quote(2)).toEqual({
      unitPrice: 500,
      confidence: 1,
      reliability: 'reliable',
      override: true,
    });
    expect(book.quote(3)).toBeNull();
  });

  it('reads compact bundle rows', () => {
    const bundle: PricesBundle = {
      schemaVersion: 1,
      kind: 'prices',
      server: 295,
      generatedAt: '2026-12-11T12:00:00.000Z',
      sources: ['huzounet', 'manual'],
      observations: [
        [8054, 3429, 1, 1_765_000_000, 0],
        [8054, 3500, 0, 1_765_100_000, 1],
      ],
    };
    expect(samplesFromBundle(bundle).get(8054)).toEqual([
      { unitPrice: 3429, lotSize: 1, observedAt: 1_765_000_000_000, source: 'huzounet' },
      { unitPrice: 3500, lotSize: null, observedAt: 1_765_100_000_000, source: 'manual' },
    ]);
  });
});
