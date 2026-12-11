import type { Explained, Monster, SubArea, TraceStep } from '@farmdex/schema';
import { explained, step } from './explain.ts';
import {
  monsterValueNumbers,
  REGULAR_GRADES,
  type MonsterValue,
  type ValueContext,
} from './monster.ts';
import { DEFAULT_ZONE_PARAMS, type ZoneParams } from './params.ts';
import { median } from './stats.ts';

/** Race « Poutchs » (training dummies) in monster_races.json, dofusdude 3.8.4.8. */
export const POUTCH_RACE_ID = 250;

export type ExclusionReason =
  'boss' | 'archmonster' | 'quest' | 'chest' | 'poutch' | 'level-outlier' | 'zero-weight';

export const EXCLUSION_LABEL: Record<ExclusionReason, string> = {
  boss: 'boss',
  archmonster: 'archimonstre',
  quest: 'monstre de quête',
  chest: 'coffre',
  poutch: 'Poutch',
  'level-outlier': 'niveau éloigné de la zone',
  'zero-weight': 'poids nul',
};

/** A monster's level for zone rules: the mean level of its regular grades (H-ZONE-05). */
export function monsterLevel(monster: Monster): number {
  const grades = monster.grades.slice(0, REGULAR_GRADES);
  return grades.reduce((s, g) => s + g.level, 0) / grades.length;
}

/** Rare spawn by nature, whatever the zone (H-ZONE-03); the level rule needs the zone. */
export function rareSpawnReason(monster: Monster): ExclusionReason | null {
  if (monster.isBoss) return 'boss';
  if (monster.isMiniBoss) return 'archmonster';
  if (monster.isQuestMonster) return 'quest';
  if (monster.name.startsWith('Coffre')) return 'chest';
  if (monster.raceId === POUTCH_RACE_ID) return 'poutch';
  return null;
}

export interface ZoneMonsters {
  included: { monster: Monster; weight: number }[];
  excluded: { monster: Monster; reason: ExclusionReason }[];
  /** Median monster level of the sub-area, null when it has no monster. */
  medianLevel: number | null;
}

/** Monsters that count in a sub-area, with normalized spawn weights (H-ZONE-01, H-ZONE-03). */
export function zoneMonsters(
  subArea: SubArea,
  monstersById: ReadonlyMap<number, Monster>,
  params: ZoneParams = DEFAULT_ZONE_PARAMS,
): ZoneMonsters {
  const monsters = subArea.monsterIds
    .map((id) => monstersById.get(id))
    .filter((m): m is Monster => m !== undefined);
  const medianLevel = monsters.length > 0 ? median(monsters.map(monsterLevel)) : null;

  const reasonOf = (m: Monster): ExclusionReason | null => {
    if ((params.weights[m.id] ?? 1) <= 0) return 'zero-weight';
    if (!params.excludeRare) return null;
    const rare = rareSpawnReason(m);
    if (rare) return rare;
    if (medianLevel !== null && Math.abs(monsterLevel(m) - medianLevel) > params.rareLevelGap) {
      return 'level-outlier';
    }
    return null;
  };

  const included: ZoneMonsters['included'] = [];
  const excluded: ZoneMonsters['excluded'] = [];
  for (const m of monsters) {
    const reason = reasonOf(m);
    if (reason) excluded.push({ monster: m, reason });
    else included.push({ monster: m, weight: params.weights[m.id] ?? 1 });
  }
  const total = included.reduce((s, x) => s + x.weight, 0);
  for (const x of included) x.weight /= total;
  return { included, excluded, medianLevel };
}

export interface ZoneValue {
  subAreaId: number;
  /** Expected kamas per monster killed (spawn-weighted mix). */
  perMonster: number;
  perMonsterSd: number;
  /** Expected kamas per fight. */
  perFight: number;
  perFightSd: number;
  groupSize: { mean: number; variance: number };
  monsters: { monsterId: number; weight: number; mean: number; sd: number }[];
  excluded: { monsterId: number; reason: ExclusionReason }[];
  /** Price confidence weighted by value; null when the value is 0. */
  confidence: number | null;
  /** Counted drops without a price, over the included monsters. */
  unpricedDrops: number;
}

/** Uniform group size between min and max (H-ZONE-02). */
export function groupSizeMoments(params: ZoneParams): { mean: number; variance: number } {
  const span = params.groupSizeMax - params.groupSizeMin + 1;
  return {
    mean: (params.groupSizeMin + params.groupSizeMax) / 2,
    variance: (span * span - 1) / 12,
  };
}

/** Value of a sub-area, numbers only. `cache` shares monster values between sub-areas. */
export function zoneValueNumbers(
  subArea: SubArea,
  monstersById: ReadonlyMap<number, Monster>,
  ctx: ValueContext,
  params: ZoneParams = DEFAULT_ZONE_PARAMS,
  cache: Map<number, MonsterValue> = new Map(),
): ZoneValue {
  const { included, excluded } = zoneMonsters(subArea, monstersById, params);
  const values = included.map(({ monster, weight }) => {
    let v = cache.get(monster.id);
    if (!v) {
      v = monsterValueNumbers(monster, ctx);
      cache.set(monster.id, v);
    }
    return { weight, v };
  });

  const perMonster = values.reduce((s, x) => s + x.weight * x.v.mean, 0);
  const second = values.reduce((s, x) => s + x.weight * (x.v.sd ** 2 + x.v.mean ** 2), 0);
  const varMonster = Math.max(0, second - perMonster ** 2);
  const group = groupSizeMoments(params);
  const perFight = group.mean * perMonster;
  // Compound sum: N monsters drawn independently, N independent of the monsters drawn.
  const varFight = group.mean * varMonster + group.variance * perMonster ** 2;
  const confidenceSum = values.reduce((s, x) => s + x.weight * x.v.mean * (x.v.confidence ?? 0), 0);

  return {
    subAreaId: subArea.id,
    perMonster,
    perMonsterSd: Math.sqrt(varMonster),
    perFight,
    perFightSd: Math.sqrt(varFight),
    groupSize: group,
    monsters: values.map((x) => ({
      monsterId: x.v.monsterId,
      weight: x.weight,
      mean: x.v.mean,
      sd: x.v.sd,
    })),
    excluded: excluded.map((x) => ({ monsterId: x.monster.id, reason: x.reason })),
    confidence: perMonster > 0 ? confidenceSum / perMonster : null,
    unpricedDrops: values.reduce((s, x) => s + x.v.unpriced, 0),
  };
}

/** Value of a sub-area per fight, with its explanation (SPEC 5.4, analytic version). */
export function zoneValue(
  subArea: SubArea,
  monstersById: ReadonlyMap<number, Monster>,
  ctx: ValueContext,
  params: ZoneParams = DEFAULT_ZONE_PARAMS,
): Explained<ZoneValue> {
  const value = zoneValueNumbers(subArea, monstersById, ctx, params);
  const nameOf = (id: number) => monstersById.get(id)?.name ?? `Monstre ${id}`;
  const customWeights = value.monsters.some((m) => params.weights[m.monsterId] !== undefined);

  const trace: TraceStep[] = [
    step(
      'Monstres exclus',
      {
        actif: params.excludeRare,
        écartDeNiveauMax: params.rareLevelGap,
        exclus: value.excluded
          .map((x) => `${nameOf(x.monsterId)} (${EXCLUSION_LABEL[x.reason]})`)
          .join(', '),
      },
      value.excluded.length,
      {
        formula: 'boss, archimonstres, monstres de quête, coffres, Poutchs, niveau éloigné',
        hypotheses: ['H-ZONE-03'],
      },
    ),
    ...value.monsters.map((m) =>
      step(
        nameOf(m.monsterId),
        { poids: m.weight, valeurParMonstre: m.mean, écartType: m.sd },
        m.weight * m.mean,
        {
          formula: 'poids × valeur par monstre tué',
          ...(customWeights ? {} : { hypotheses: ['H-ZONE-01'] }),
        },
      ),
    ),
    step(
      'Valeur par monstre (mélange de la zone)',
      { monstres: value.monsters.length, écartType: value.perMonsterSd },
      value.perMonster,
      { formula: 'Σ poids × valeur par monstre tué' },
    ),
    step(
      'Taille des groupes',
      { min: params.groupSizeMin, max: params.groupSizeMax, variance: value.groupSize.variance },
      value.groupSize.mean,
      { formula: 'taille uniforme entre min et max', hypotheses: ['H-ZONE-02'] },
    ),
    step(
      'Valeur par combat',
      {
        valeurParMonstre: value.perMonster,
        tailleMoyenne: value.groupSize.mean,
        écartType: value.perFightSd,
        confiance: value.confidence,
        objetsSansPrix: value.unpricedDrops,
      },
      value.perFight,
      {
        formula:
          'taille moyenne × valeur par monstre ; variance = taille × var(monstre) + var(taille) × valeur²',
      },
    ),
  ];
  return explained(value, trace);
}

export interface ZoneRanking {
  /** Sub-areas with this exact monster list (SubArea.monsterSetKey). */
  key: string;
  subAreaIds: number[];
  value: ZoneValue;
}

/**
 * Ranks sub-areas by value per fight. Sub-areas sharing a monster list are grouped and
 * computed once; each monster is computed once for all sub-areas.
 */
export function rankSubAreas(
  subAreas: readonly SubArea[],
  monstersById: ReadonlyMap<number, Monster>,
  ctx: ValueContext,
  params: ZoneParams = DEFAULT_ZONE_PARAMS,
): ZoneRanking[] {
  const groups = new Map<string, SubArea[]>();
  for (const s of subAreas) {
    if (s.monsterIds.length === 0) continue;
    const list = groups.get(s.monsterSetKey);
    if (list) list.push(s);
    else groups.set(s.monsterSetKey, [s]);
  }
  const cache = new Map<number, MonsterValue>();
  return [...groups]
    .map(([key, list]) => ({
      key,
      subAreaIds: list.map((s) => s.id),
      value: zoneValueNumbers(list[0]!, monstersById, ctx, params, cache),
    }))
    .sort((a, b) => b.value.perFight - a.value.perFight);
}
