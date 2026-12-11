import type { PriceObservation } from '@farmdex/schema';
import { describe, expect, it } from 'vitest';
import { collectPrices } from '../collect.ts';
import { parseManualPrices } from '../sources/manual/index.ts';
import type { PriceSource } from '../sources/types.ts';
import { PriceStore } from './store.ts';

const obs = (overrides: Partial<PriceObservation> = {}): PriceObservation => ({
  source: 'huzounet',
  server: 295,
  itemId: 289,
  unitPrice: 6.99,
  lotSize: 100,
  observedAt: '2026-11-10T21:38:41.231Z',
  ...overrides,
});

describe('PriceStore', () => {
  it('deduplicates observations across runs', () => {
    const store = new PriceStore(':memory:');
    expect(store.insertObservations([obs(), obs({ lotSize: 10, unitPrice: 5.9 })], 't1')).toBe(2);
    expect(
      store.insertObservations([obs(), obs({ observedAt: '2026-12-01T00:00:00.000Z' })], 't2'),
    ).toBe(1);
    expect(store.observationsForServer(295, '2026-01-01T00:00:00.000Z')).toHaveLength(3);
    expect(store.observationsForServer(351, '2026-01-01T00:00:00.000Z')).toHaveLength(0);
    store.close();
  });

  it('keeps unknown lot sizes', () => {
    const store = new PriceStore(':memory:');
    store.insertObservations([obs({ lotSize: null })], 't');
    expect(store.observationsForServer(295, '2000-01-01T00:00:00.000Z')[0]?.lotSize).toBeNull();
    store.close();
  });
});

describe('manual price import', () => {
  it('accepts the website export format', () => {
    const parsed = parseManualPrices({
      format: 'farmdex-manual-prices',
      version: 1,
      observations: [
        {
          server: 295,
          itemId: 8054,
          unitPrice: 3500,
          lotSize: 1,
          observedAt: '2026-12-11T10:00:00+01:00',
        },
      ],
    });
    expect(parsed[0]).toMatchObject({ source: 'manual', observedAt: '2026-12-11T09:00:00.000Z' });
  });

  it('rejects unknown servers', () => {
    expect(() =>
      parseManualPrices({
        format: 'farmdex-manual-prices',
        version: 1,
        observations: [
          { server: 1, itemId: 1, unitPrice: 2, lotSize: 1, observedAt: '2026-12-11T10:00:00Z' },
        ],
      }),
    ).toThrow();
  });
});

describe('collectPrices', () => {
  const source = (covered: number[], fail = false): PriceSource => ({
    id: 'fake',
    label: 'Fake',
    homepage: 'https://example.invalid',
    enabled: true,
    fetchPrices: async (server) => {
      if (fail) throw new Error('boom');
      return {
        observations: covered.map((itemId) => obs({ source: 'fake', server, itemId })),
        coveredItemIds: new Set(covered),
        rejected: 0,
      };
    },
  });
  const items = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10];
  let tick = 0;
  const now = () => new Date(Date.UTC(2026, 11, 11, 0, 0, tick++));

  it('records coverage, flags a coverage drop and survives a failing source', async () => {
    const store = new PriceStore(':memory:');
    const [first] = await collectPrices(
      store,
      [source([1, 2, 3, 4, 5, 6, 7, 8])],
      [295],
      items,
      undefined,
      now,
    );
    expect(first).toMatchObject({ status: 'ok', covered: 8, newObservations: 8 });

    const [second] = await collectPrices(store, [source([1, 2, 3])], [295], items, undefined, now);
    expect(second?.status).toBe('degraded');
    expect(second?.message).toMatch(/80\.0 % → 30\.0 %/);

    const [third] = await collectPrices(store, [source([], true)], [295], items, undefined, now);
    expect(third).toMatchObject({ status: 'down', message: 'boom' });
    store.close();
  });

  it('skips disabled sources', async () => {
    const store = new PriceStore(':memory:');
    const report = await collectPrices(store, [{ ...source([1]), enabled: false }], [295], items);
    expect(report).toEqual([]);
    store.close();
  });
});
