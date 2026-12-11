import type { Monster, MonsterDrop, SubArea } from '@farmdex/schema';
import { createPriceBook, type PriceBook, type PriceSample } from './prices.ts';

/** Test helpers only (not exported by the package). */

export const NOW = Date.UTC(2026, 11, 11, 12, 0, 0);
export const DAY = 86_400_000;

export function drop(itemId: number, rate: number, extra: Partial<MonsterDrop> = {}): MonsterDrop {
  return { itemId, ratesByGrade: [rate], count: 63, criteria: null, fixedRate: false, ...extra };
}

export function monster(
  id: number,
  levels: number[],
  drops: MonsterDrop[],
  extra: Partial<Monster> = {},
): Monster {
  return {
    id,
    name: `Monstre ${id}`,
    gfxId: id,
    raceId: 1,
    isBoss: false,
    isMiniBoss: false,
    isQuestMonster: false,
    archMonsterId: null,
    subareaIds: [1],
    favoriteSubareaId: null,
    aggressiveZoneSize: 0,
    aggressiveLevelDiff: 0,
    grades: levels.map((level, i) => ({
      grade: i + 1,
      level,
      lifePoints: 100,
      xp: 100,
      wisdom: 0,
      actionPoints: 6,
      movementPoints: 3,
      resistances: { neutral: 0, earth: 0, fire: 0, water: 0, air: 0 },
      flatResistances: { neutral: 0, earth: 0, fire: 0, water: 0, air: 0 },
    })),
    drops,
    ...extra,
  };
}

export function subArea(id: number, monsterIds: number[], key = monsterIds.join(',')): SubArea {
  return {
    id,
    name: `Sous-zone ${id}`,
    areaId: 1,
    level: 1,
    monsterIds,
    dungeonId: null,
    zaapMapId: null,
    subscriberOnly: false,
    harvestableIds: [],
    neighborIds: [],
    kind: 'open',
    monsterSetKey: key,
  };
}

/** A price book with one fresh reading per item: the median is exactly that price. */
export function fixedPrices(prices: Record<number, number>): PriceBook {
  const samples = new Map<number, PriceSample[]>(
    Object.entries(prices).map(([id, unitPrice]) => [
      Number(id),
      [
        { unitPrice, lotSize: 1, observedAt: NOW, source: 'test' },
        { unitPrice, lotSize: 1, observedAt: NOW, source: 'test' },
      ],
    ]),
  );
  return createPriceBook(samples, { now: NOW, mode: 'median' });
}
