import type { GameData, ServerId } from '@farmdex/schema';
import type { PriceStore } from './db/store.ts';
import type { PriceSource, SourceHealth } from './sources/types.ts';

/** A coverage drop larger than this (in share of requested items) marks the source as degraded. */
export const COVERAGE_DROP_ALERT = 0.2;

/** Items whose price matters: everything monsters drop, dungeon keys, and the ingredients of keys. */
export function itemsToCollect(game: GameData): number[] {
  const ids = new Set<number>();
  for (const m of game.monsters) m.drops.forEach((d) => ids.add(d.itemId));
  const keyIds = new Set(game.dungeons.flatMap((d) => d.keys.map((k) => k.itemId)));
  keyIds.forEach((id) => ids.add(id));
  for (const r of game.recipes) {
    if (keyIds.has(r.resultId)) r.ingredients.forEach((i) => ids.add(i.itemId));
  }
  const known = new Set(game.items.map((i) => i.id));
  return [...ids].filter((id) => known.has(id)).sort((a, b) => a - b);
}

export async function collectPrices(
  store: PriceStore,
  sources: readonly PriceSource[],
  servers: readonly ServerId[],
  itemIds: readonly number[],
  log: (msg: string) => void = () => {},
  now: () => Date = () => new Date(),
): Promise<SourceHealth[]> {
  const report: SourceHealth[] = [];
  for (const source of sources.filter((s) => s.enabled)) {
    for (const server of servers) {
      const checkedAt = now().toISOString();
      const base = { source: source.id, server, checkedAt, requested: itemIds.length };
      let health: SourceHealth;
      try {
        const result = await source.fetchPrices(server, [...itemIds]);
        const newObservations = store.insertObservations(result.observations, checkedAt);
        const coverage = itemIds.length > 0 ? result.coveredItemIds.size / itemIds.length : 0;
        const previous = store.previousCoverage(source.id, server);
        const dropped = previous !== null && previous - coverage > COVERAGE_DROP_ALERT;
        health = {
          ...base,
          status: dropped ? 'degraded' : 'ok',
          covered: result.coveredItemIds.size,
          newObservations,
          rejected: result.rejected,
          message: dropped
            ? `Couverture en baisse : ${(previous * 100).toFixed(1)} % → ${(coverage * 100).toFixed(1)} %`
            : undefined,
        };
      } catch (error) {
        health = {
          ...base,
          status: 'down',
          covered: 0,
          newObservations: 0,
          rejected: 0,
          message: error instanceof Error ? error.message : String(error),
        };
      }
      store.recordHealth(health);
      report.push(health);
      log(
        `${source.id} serveur ${server} : ${health.status}, ${health.covered}/${health.requested} objets, ` +
          `${health.newObservations} nouveaux relevés${health.message ? ` — ${health.message}` : ''}`,
      );
    }
  }
  return report;
}
