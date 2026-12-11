import type { PriceObservation, ServerId } from '@farmdex/schema';
import { z } from 'zod';
import { PRICE_SOURCE_MIN_INTERVAL_MS } from '../../config.ts';
import { getJson, RateLimiter, type FetchLike } from '../../util/http.ts';
import type { PriceFetchResult, PriceSource } from '../types.ts';

/** Undocumented API used by huzounet.fr/market. More than 50 items per call is refused. */
export const HUZOUNET_API = 'https://huzounet.fr/api/market';
export const HUZOUNET_MAX_ITEMS = 50;

const FractionString = z.string().regex(/^\d+$/);

const LotSchema = z.object({
  receivedAt: z.string(),
  lotQuantity: z.number().int().nullable(),
  numerator: FractionString,
  denominator: FractionString,
});

const ItemPriceSchema = z.object({
  price: z.object({ numerator: FractionString, denominator: FractionString }).nullable(),
  support: z.number().int().nonnegative(),
  stale: z.boolean(),
  lots: z.array(LotSchema),
});

export const HuzounetPricesResponseSchema = z.object({
  prices: z.record(z.string(), ItemPriceSchema),
  snapshotAt: z.string().optional(),
});

const LOT_SIZES = new Set([1, 10, 100, 1000]);

/** Turns one `prices` response into observations: one per lot reading, noise (≤ 1 kama) rejected. */
export function parseHuzounetPrices(json: unknown, server: ServerId): PriceFetchResult {
  const parsed = HuzounetPricesResponseSchema.safeParse(json);
  if (!parsed.success) {
    const issue = parsed.error.issues[0];
    throw new Error(`Huzounet format change: ${issue?.path.join('.')} ${issue?.message}`);
  }
  const observations: PriceObservation[] = [];
  const coveredItemIds = new Set<number>();
  let rejected = 0;
  for (const [key, entry] of Object.entries(parsed.data.prices)) {
    const itemId = Number(key);
    if (!Number.isInteger(itemId) || itemId <= 0) continue;
    for (const lot of entry.lots) {
      const denominator = Number(lot.denominator);
      const unitPrice = denominator > 0 ? Number(lot.numerator) / denominator : 0;
      const observedAt = new Date(lot.receivedAt);
      if (!(unitPrice > 1) || Number.isNaN(observedAt.getTime())) {
        rejected++;
        continue;
      }
      const lotSize =
        lot.lotQuantity !== null && LOT_SIZES.has(lot.lotQuantity)
          ? (lot.lotQuantity as 1 | 10 | 100 | 1000)
          : null;
      observations.push({
        source: 'huzounet',
        server,
        itemId,
        unitPrice,
        lotSize,
        observedAt: observedAt.toISOString(),
      });
      coveredItemIds.add(itemId);
    }
  }
  return { observations, coveredItemIds, rejected };
}

export function chunk<T>(values: readonly T[], size: number): T[][] {
  const out: T[][] = [];
  for (let i = 0; i < values.length; i += size) out.push(values.slice(i, i + size));
  return out;
}

export function createHuzounetSource(
  options: { fetchImpl?: FetchLike; limiter?: RateLimiter } = {},
): PriceSource {
  const limiter = options.limiter ?? new RateLimiter(PRICE_SOURCE_MIN_INTERVAL_MS);
  return {
    id: 'huzounet',
    label: 'Huzounet',
    homepage: 'https://huzounet.fr/market',
    enabled: true,
    async fetchPrices(server, itemIds) {
      const result: PriceFetchResult = { observations: [], coveredItemIds: new Set(), rejected: 0 };
      for (const ids of chunk([...new Set(itemIds)], HUZOUNET_MAX_ITEMS)) {
        const url = `${HUZOUNET_API}/prices?server=${server}&items=${ids.join(',')}`;
        const json = await getJson(url, {
          limiter,
          ...(options.fetchImpl ? { fetchImpl: options.fetchImpl } : {}),
        });
        const part = parseHuzounetPrices(json, server);
        result.observations.push(...part.observations);
        part.coveredItemIds.forEach((id) => result.coveredItemIds.add(id));
        result.rejected += part.rejected;
      }
      return result;
    },
  };
}
