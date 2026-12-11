import { TraceStepSchema } from '@farmdex/schema';
import { describe, expect, it } from 'vitest';
import { checkReadings, fitDropParams, type DropReading } from './calibration.ts';
import { dropChanceValue } from './drop.ts';
import { hypothesesOf } from './explain.ts';
import { monsterValue, monsterValueNumbers, type ValueContext } from './monster.ts';
import { DEFAULT_DROP_PARAMS, DEFAULT_ZONE_PARAMS, NO_BONUSES, type DropParams } from './params.ts';
import { drop, fixedPrices, monster, subArea } from './test-helpers.ts';
import { rankSubAreas, zoneMonsters, zoneValue, zoneValueNumbers } from './zone.ts';

const prices = fixedPrices({ 1: 1000, 2: 50_000, 3: 200, 5: 99, 6: 10, 7: 300 });

const drako = monster(
  763,
  [90, 92, 94, 96, 98],
  [
    drop(1, 37),
    drop(2, 1),
    drop(3, 50, { count: 1 }),
    drop(4, 10),
    drop(5, 37, { criteria: 'Pj>41,99&CU>0' }),
    drop(6, 5, { criteria: 'PL>0&PL<76' }),
    drop(7, 2, { fixedRate: true }),
  ],
);

const ctx = (extra: Partial<ValueContext> = {}): ValueContext => ({
  team: [{ level: 100, pp: 100 }],
  bonuses: NO_BONUSES,
  drop: DEFAULT_DROP_PARAMS,
  prices,
  serverType: 0,
  ...extra,
});

describe('monsterValue', () => {
  it('sums expected copies × prices for one character', () => {
    const v = monsterValueNumbers(drako, ctx());
    expect(v.mean).toBeCloseTo(370 + 500 + 100 + 6);
    expect(v.drops.map((d) => d.status)).toEqual([
      'counted',
      'counted',
      'counted',
      'unpriced',
      'criteria-unknown',
      'criteria-false',
      'counted',
    ]);
    expect(v.unpriced).toBe(1);
    expect(v.drops[3]!.expectedCopies).toBeCloseTo(0.1);
    const variance = 1000 ** 2 * 0.37 * 0.63 + 50_000 ** 2 * 0.01 * 0.99 + 200 ** 2 * 0.25;
    expect(v.sd).toBeCloseTo(Math.sqrt(variance + 300 ** 2 * 0.02 * 0.98));
    expect(v.topShare).toBeCloseTo(500 / 976);
    expect(v.concentration).toBeCloseTo([370, 500, 100, 6].reduce((s, x) => s + (x / 976) ** 2, 0));
    expect(v.confidence).toBeCloseTo(0.75);
    expect(v.perCharacter[0]).toBeCloseTo(v.mean);
  });

  it('handles a team: level criteria per character and limited copies', () => {
    const team = [
      { level: 100, pp: 100 },
      { level: 60, pp: 200 },
    ];
    const v = monsterValueNumbers(drako, ctx({ team }));
    const levelCapped = v.drops[5]!;
    expect(levelCapped.status).toBe('counted');
    expect(levelCapped.chances[0]).toBe(0);
    expect(levelCapped.chances[1]).toBeCloseTo(0.1);
    const limited = v.drops[2]!;
    expect(limited.expectedCopies).toBeCloseTo(1);
    expect(limited.perCharacter.reduce((s, x) => s + x, 0)).toBeCloseTo(1);
    expect(v.drops[0]!.expectedCopies).toBeCloseTo(0.37 + 0.74);
    expect(v.perCharacter.reduce((s, x) => s + x, 0)).toBeCloseTo(v.mean);
  });

  it('includes unknown criteria on request', () => {
    const v = monsterValueNumbers(
      drako,
      ctx({ drop: { ...DEFAULT_DROP_PARAMS, unknownCriteria: 'include' } }),
    );
    expect(v.drops[4]!.status).toBe('counted');
    expect(v.drops[4]!.value).toBeCloseTo(0.37 * 99);
  });

  it('averages over grades, uniform or from the profile', () => {
    const m = monster(9, [10, 20], [{ ...drop(1, 0), ratesByGrade: [10, 30] }]);
    expect(monsterValueNumbers(m, ctx()).mean).toBeCloseTo(0.2 * 1000);
    expect(monsterValueNumbers(m, ctx({ gradeWeights: { 9: [3, 1] } })).mean).toBeCloseTo(
      0.15 * 1000,
    );
    // Mixture variance: Var = E[Var | grade] + Var(E | grade).
    const sd = monsterValueNumbers(m, ctx()).sd;
    const within = (1000 ** 2 * (0.1 * 0.9 + 0.3 * 0.7)) / 2;
    const between = ((100 - 200) ** 2 + (300 - 200) ** 2) / 2;
    expect(sd).toBeCloseTo(Math.sqrt(within + between));
  });

  it('leaves out grades beyond the fifth by default (H-ZONE-05)', () => {
    const wabbit = monster(
      64,
      [44, 46, 48, 50, 52, 75, 130, 200],
      [{ ...drop(1, 0), ratesByGrade: [10, 10, 10, 10, 10, 90, 90, 90] }],
    );
    expect(monsterValueNumbers(wabbit, ctx()).mean).toBeCloseTo(100);
    const r = monsterValue(wabbit, ctx());
    expect(r.trace[0]!.result).toBe(5);
    expect(r.trace[2]!.children).toHaveLength(5);
  });

  it('applies dofus3-v1 to each grade level', () => {
    const v1: DropParams = { ...DEFAULT_DROP_PARAMS, model: 'dofus3-v1' };
    const high = monsterValueNumbers(drako, ctx({ team: [{ level: 200, pp: 300 }], drop: v1 }));
    expect(high.drops[0]!.chances[0]).toBeCloseTo(0.37);
    const close = monsterValueNumbers(drako, ctx({ team: [{ level: 94, pp: 300 }], drop: v1 }));
    expect(close.drops[0]!.chances[0]).toBeGreaterThan(0.37 * 2.5);
  });

  it('explains the same numbers, with valid nested traces', () => {
    const team = [
      { level: 100, pp: 100 },
      { level: 60, pp: 200 },
    ];
    const r = monsterValue(drako, ctx({ team, itemName: (id) => `Objet n°${id}` }));
    expect(r.value).toEqual(monsterValueNumbers(drako, ctx({ team })));
    for (const s of r.trace) expect(TraceStepSchema.safeParse(s).success).toBe(true);
    expect(r.trace.map((s) => s.label)).toContain('Objet n°2');
    expect(r.trace.at(-1)?.result).toBe(r.value.mean);
    expect(hypothesesOf(r.trace)).toEqual([
      'H-DROP-03',
      'H-DROP-04',
      'H-DROP-07',
      'H-DROP-10',
      'H-DROP-11',
      'H-ZONE-05',
    ]);
    // Each grade step reproduces the expected copies from the per-character chances.
    const gradeStep = r.trace.find((s) => s.label === 'Objet n°1')!.children![0]!;
    expect(gradeStep.result).toBeCloseTo(0.37 + 0.74);
  });
});

describe('zones', () => {
  const plain = (id: number, level: number, itemId: number, extra = {}) =>
    monster(id, [level], [drop(itemId, 100)], extra);
  const monsters = new Map(
    [
      plain(1, 50, 1),
      plain(2, 50, 1, { isBoss: true }),
      plain(3, 50, 1, { isMiniBoss: true }),
      plain(4, 50, 1, { isQuestMonster: true }),
      plain(5, 50, 1, { name: 'Coffre Piégé' }),
      plain(6, 50, 1, { raceId: 250 }),
      plain(7, 150, 1),
      plain(8, 52, 7),
    ].map((m) => [m.id, m]),
  );
  const zone = subArea(10, [1, 2, 3, 4, 5, 6, 7, 8]);

  it('excludes rare spawns and normalizes weights (H-ZONE-01, H-ZONE-03)', () => {
    const z = zoneMonsters(zone, monsters);
    expect(z.medianLevel).toBe(50);
    expect(z.excluded.map((x) => [x.monster.id, x.reason])).toEqual([
      [2, 'boss'],
      [3, 'archmonster'],
      [4, 'quest'],
      [5, 'chest'],
      [6, 'poutch'],
      [7, 'level-outlier'],
    ]);
    expect(z.included.map((x) => x.weight)).toEqual([0.5, 0.5]);
    const weighted = zoneMonsters(zone, monsters, {
      ...DEFAULT_ZONE_PARAMS,
      weights: { 1: 3, 6: 0 },
    });
    expect(weighted.included.map((x) => x.weight)).toEqual([0.75, 0.25]);
    expect(
      zoneMonsters(zone, monsters, { ...DEFAULT_ZONE_PARAMS, excludeRare: false }).included,
    ).toHaveLength(8);
  });

  it('computes value and spread per fight', () => {
    const book = fixedPrices({ 1: 100, 7: 300 });
    const v = zoneValueNumbers(zone, monsters, ctx({ prices: book }));
    expect(v.perMonster).toBeCloseTo(200);
    expect(v.perFight).toBeCloseTo(4.5 * 200);
    expect(v.perMonsterSd).toBeCloseTo(100);
    expect(v.perFightSd).toBeCloseTo(Math.sqrt(4.5 * 10_000 + 5.25 * 40_000));
    const r = zoneValue(zone, monsters, ctx({ prices: book }));
    expect(r.value).toEqual(v);
    for (const s of r.trace) expect(TraceStepSchema.safeParse(s).success).toBe(true);
    expect(hypothesesOf(r.trace)).toEqual(['H-ZONE-01', 'H-ZONE-02', 'H-ZONE-03']);
  });

  it('ranks sub-areas, grouping identical monster lists', () => {
    const book = fixedPrices({ 1: 100, 7: 300 });
    const ranking = rankSubAreas(
      [subArea(1, [1]), subArea(2, [8]), subArea(3, [1]), subArea(4, [])],
      monsters,
      ctx({ prices: book }),
    );
    expect(ranking.map((r) => r.subAreaIds)).toEqual([[2], [1, 3]]);
    expect(ranking[0]!.value.perFight).toBeCloseTo(4.5 * 300);
  });
});

describe('calibration', () => {
  const truth: DropParams = { ...DEFAULT_DROP_PARAMS, model: 'dofus3-v1', d0: 10, d1: 60 };
  const reading = (monsterLevel: number, extra: Partial<DropReading> = {}): DropReading => {
    const r: DropReading = {
      label: `Monstre niveau ${monsterLevel}`,
      baseRatePercent: 5,
      fixedRate: false,
      pp: 300,
      characterLevel: 150,
      monsterLevel,
      bonuses: NO_BONUSES,
      shownPercent: 0,
      ...extra,
    };
    const shown = 100 * dropChanceValue({ ...r, referenceLevel: r.characterLevel }, truth);
    return { ...r, shownPercent: Math.round(shown * 100) / 100 };
  };
  const readings = [150, 140, 130, 120, 110, 100, 90, 80].map((l) => reading(l));

  it('recovers the level-gap curve from readings', () => {
    const fit = fitDropParams(readings, DEFAULT_DROP_PARAMS).value;
    expect(fit.gapCovered).toBe(true);
    expect([fit.params.d0, fit.params.d1]).toEqual([10, 60]);
    expect(fit.report.passed).toBe(true);
    expect(fit.report.maxError).toBeLessThan(0.01);
  });

  it('shows how far linear-legacy is from the readings', () => {
    const r = checkReadings(readings, DEFAULT_DROP_PARAMS).value;
    expect(r.passed).toBe(false);
    expect(r.maxError).toBeCloseTo(10);
  });

  it('keeps d0 and d1 when no reading has a level gap', () => {
    const fit = fitDropParams([reading(150), reading(160)], DEFAULT_DROP_PARAMS).value;
    expect(fit.gapCovered).toBe(false);
    expect([fit.params.d0, fit.params.d1]).toEqual([0, 50]);
    expect(fit.report.passed).toBe(false);
  });
});
