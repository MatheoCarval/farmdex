import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { RateLimiter, type FetchLike } from '../../util/http.ts';
import { chunk, createHuzounetSource, parseHuzounetPrices } from './index.ts';

const fixture = JSON.parse(
  readFileSync(
    path.join(path.dirname(fileURLToPath(import.meta.url)), '__fixtures__', 'prices-295.json'),
    'utf8',
  ),
) as { prices: Record<string, unknown> };

describe('parseHuzounetPrices (recorded response, Draconiros, 11/12/2026)', () => {
  const result = parseHuzounetPrices(fixture, 295);

  it('emits one observation per lot reading, with the unit price and lot size', () => {
    const ble = result.observations.filter((o) => o.itemId === 289);
    expect(ble).toHaveLength(3);
    expect(ble.find((o) => o.lotSize === 100)?.unitPrice).toBeCloseTo(6.99);
    expect(ble.find((o) => o.lotSize === 1000)?.unitPrice).toBeCloseTo(9.996);
    expect(ble.every((o) => o.source === 'huzounet' && o.server === 295)).toBe(true);
  });

  it('counts covered items and skips items without price', () => {
    expect(result.coveredItemIds.has(289)).toBe(true);
    expect(result.coveredItemIds.has(1)).toBe(false);
    expect(result.coveredItemIds.size).toBe(4);
  });

  it('rejects noise readings (≤ 1 kama)', () => {
    const noisy = structuredClone(fixture) as {
      prices: Record<string, { lots: { numerator: string; denominator: string }[] }>;
    };
    const lot = noisy.prices['289']?.lots[0];
    if (lot) Object.assign(lot, { numerator: '1', denominator: '1' });
    const parsed = parseHuzounetPrices(noisy, 295);
    expect(parsed.rejected).toBe(1);
    expect(parsed.observations.filter((o) => o.itemId === 289)).toHaveLength(2);
  });

  it('detects a format change', () => {
    expect(() => parseHuzounetPrices({ prices: { '289': { cost: 3 } } }, 295)).toThrow(
      /Huzounet format change/,
    );
  });
});

describe('createHuzounetSource', () => {
  it('requests at most 50 items per call, rate-limited', async () => {
    const urls: string[] = [];
    const fetchImpl: FetchLike = async (url) => {
      urls.push(url);
      return new Response(JSON.stringify(fixture));
    };
    let waits = 0;
    const limiter = new RateLimiter(0);
    limiter.wait = async () => {
      waits++;
    };
    const source = createHuzounetSource({ fetchImpl, limiter });
    const ids = Array.from({ length: 120 }, (_, i) => i + 1);
    await source.fetchPrices(295, ids);
    expect(urls).toHaveLength(3);
    expect(urls[0]).toMatch(/server=295&items=1,2,/);
    expect(urls.every((u) => (u.split('items=')[1] ?? '').split(',').length <= 50)).toBe(true);
    expect(waits).toBe(3);
  });

  it('chunks evenly', () => {
    expect(chunk([1, 2, 3, 4, 5], 2)).toEqual([[1, 2], [3, 4], [5]]);
  });
});
