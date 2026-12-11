import {
  DEFAULT_DROP_PARAMS,
  DEFAULT_SERVER_TYPE,
  DEFAULT_ZONE_PARAMS,
  NO_BONUSES,
  monsterLevel,
  monsterValueNumbers,
  rankSubAreas,
  rareSpawnReason,
  REGULAR_GRADES,
  type DropModelId,
  type PriceBook,
  type PriceSample,
  type ValueContext,
} from '@farmdex/engine';
import type { GameData } from '@farmdex/schema';
import type { StoredObservation } from '../db/store.ts';

export function samplesFromObservations(
  observations: readonly StoredObservation[],
): Map<number, PriceSample[]> {
  const byItem = new Map<number, PriceSample[]>();
  for (const o of observations) {
    let list = byItem.get(o.itemId);
    if (!list) byItem.set(o.itemId, (list = []));
    list.push({
      unitPrice: o.unitPrice,
      lotSize: o.lotSize,
      observedAt: Date.parse(o.observedAt),
      source: o.source,
    });
  }
  return byItem;
}

/** Level bands used to compare with the prototype's orders of magnitude (SPEC 10). */
export const COHERENCE_BANDS = [
  { label: '1–20', min: 1, max: 20 },
  { label: '21–50', min: 21, max: 50 },
  { label: '51–100', min: 51, max: 100 },
  { label: '101–150', min: 101, max: 150 },
  { label: '151–199', min: 151, max: 199 },
  { label: '200–250', min: 200, max: 250 },
] as const;

export interface CoherenceOptions {
  pp: number;
  model: DropModelId;
  /** Monsters to detail (prototype references: Typhomet 6789, Drakoalak 763). */
  monsterIds: number[];
  zones: number;
}

export const DEFAULT_COHERENCE_OPTIONS: CoherenceOptions = {
  pp: 100,
  model: 'linear-legacy',
  monsterIds: [6789, 763],
  zones: 10,
};

export interface CoherenceReport {
  bands: {
    label: string;
    monsters: number;
    mean: number;
    median: number;
    /** Mean with the drops of unknown criteria counted (H-DROP-10 switched). */
    meanWithUnknown: number;
  }[];
  /** Common monsters above the last band (special monsters with display levels in the hundreds). */
  aboveBands: string[];
  monsters: {
    id: number;
    name: string;
    level: number;
    value: number;
    top: { name: string; value: number; share: number }[];
  }[];
  zones: {
    names: string;
    kind: string;
    perMonster: number;
    perFight: number;
    confidence: number | null;
  }[];
}

/**
 * Sanity check of the engine on real data. One character per monster, at the monster's highest
 * grade level (so level criteria apply as they would), rare spawns left out.
 */
export function coherenceReport(
  game: GameData,
  prices: PriceBook,
  options: CoherenceOptions = DEFAULT_COHERENCE_OPTIONS,
): CoherenceReport {
  const items = new Map(game.items.map((i) => [i.id, i.name]));
  const ctxFor = (
    level: number,
    unknownCriteria: 'exclude' | 'include' = 'exclude',
  ): ValueContext => ({
    team: [{ level, pp: options.pp }],
    bonuses: NO_BONUSES,
    drop: { ...DEFAULT_DROP_PARAMS, model: options.model, unknownCriteria },
    prices,
    serverType: DEFAULT_SERVER_TYPE,
  });
  const maxLevel = (m: GameData['monsters'][number]) =>
    Math.max(...m.grades.slice(0, REGULAR_GRADES).map((g) => g.level));

  const common = game.monsters.filter(
    (m) => rareSpawnReason(m) === null && m.subareaIds.length > 0,
  );
  const valued = common.map((m) => ({
    m,
    level: monsterLevel(m),
    value: monsterValueNumbers(m, ctxFor(maxLevel(m))).mean,
    withUnknown: monsterValueNumbers(m, ctxFor(maxLevel(m), 'include')).mean,
  }));
  const last = COHERENCE_BANDS[COHERENCE_BANDS.length - 1]!;
  const bands = COHERENCE_BANDS.map((b) => {
    const inBand = valued.filter((x) => x.level >= b.min && x.level <= b.max);
    const values = inBand.map((x) => x.value).sort((a, c) => a - c);
    const avg = (xs: number[]) => (xs.length > 0 ? xs.reduce((s, v) => s + v, 0) / xs.length : 0);
    return {
      label: b.label,
      monsters: values.length,
      mean: avg(values),
      median: values.length > 0 ? values[Math.floor(values.length / 2)]! : 0,
      meanWithUnknown: avg(inBand.map((x) => x.withUnknown)),
    };
  });
  const aboveBands = valued
    .filter((x) => x.level > last.max)
    .map((x) => `${x.m.name} (${Math.round(x.level)})`);

  const byId = new Map(game.monsters.map((m) => [m.id, m]));
  const monsters = options.monsterIds.flatMap((id) => {
    const m = byId.get(id);
    if (!m) return [];
    const v = monsterValueNumbers(m, ctxFor(maxLevel(m)));
    return [
      {
        id,
        name: m.name,
        level: monsterLevel(m),
        value: v.mean,
        top: v.drops
          .filter((d) => d.status === 'counted')
          .sort((a, b) => b.value - a.value)
          .slice(0, 3)
          .map((d) => ({
            name: items.get(d.itemId) ?? String(d.itemId),
            value: d.value,
            share: d.share,
          })),
      },
    ];
  });

  const subAreas = new Map(game.subAreas.map((s) => [s.id, s]));
  const open = game.subAreas.filter((s) => s.kind === 'open');
  const zones = rankSubAreas(open, byId, ctxFor(200), DEFAULT_ZONE_PARAMS)
    .slice(0, options.zones)
    .map((r) => ({
      names: r.subAreaIds.map((id) => subAreas.get(id)?.name ?? String(id)).join(' / '),
      kind: subAreas.get(r.subAreaIds[0]!)?.kind ?? '?',
      perMonster: r.value.perMonster,
      perFight: r.value.perFight,
      confidence: r.value.confidence,
    }));

  return { bands, aboveBands, monsters, zones };
}
