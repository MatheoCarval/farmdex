import { TraceStepSchema } from '@farmdex/schema';
import { describe, expect, it } from 'vitest';
import { evaluateCriteria, parseCriteriaExpression } from './criteria.ts';
import { dropChance, dropChanceValue, levelGapFactor, type DropInput } from './drop.ts';
import { hypothesesOf } from './explain.ts';
import { allocateCopies, cappedCopies, successDistribution } from './limited.ts';
import { DEFAULT_DROP_PARAMS, NO_BONUSES, type DropParams } from './params.ts';

const input = (extra: Partial<DropInput> = {}): DropInput => ({
  baseRatePercent: 10,
  fixedRate: false,
  pp: 100,
  referenceLevel: 100,
  monsterLevel: 100,
  bonuses: NO_BONUSES,
  ...extra,
});
const legacy = DEFAULT_DROP_PARAMS;
const v1: DropParams = { ...DEFAULT_DROP_PARAMS, model: 'dofus3-v1' };

describe('dropChance', () => {
  it('linear-legacy: base × PP/100 × bonuses, capped at 100 %', () => {
    expect(dropChanceValue(input({ pp: 200 }), legacy)).toBeCloseTo(0.2);
    expect(
      dropChanceValue(input({ bonuses: { ...NO_BONUSES, starsPercent: 100 } }), legacy),
    ).toBeCloseTo(0.2);
    expect(dropChanceValue(input({ baseRatePercent: 60, pp: 300 }), legacy)).toBe(1);
  });

  it('fixed rates ignore prospection and bonuses (H-DROP-04)', () => {
    const fixed = input({ fixedRate: true, pp: 500, bonuses: { ...NO_BONUSES, otherPercent: 50 } });
    expect(dropChanceValue(fixed, legacy)).toBeCloseTo(0.1);
    expect(dropChanceValue(fixed, v1)).toBeCloseTo(0.1);
    expect(hypothesesOf(dropChance(fixed, v1).trace)).toEqual(['H-DROP-04']);
  });

  it('dofus3-v1 equals linear-legacy without level gap', () => {
    for (const pp of [0, 50, 100, 250, 600]) {
      expect(dropChanceValue(input({ pp }), v1)).toBeCloseTo(
        dropChanceValue(input({ pp }), legacy),
      );
    }
  });

  it('dofus3-v1 fades the prospection above 100 with the level gap (H-DROP-01)', () => {
    expect(levelGapFactor(25, 0, 50)).toBe(0.5);
    expect(dropChanceValue(input({ pp: 300, referenceLevel: 125 }), v1)).toBeCloseTo(0.2);
    expect(dropChanceValue(input({ pp: 300, referenceLevel: 160 }), v1)).toBeCloseTo(0.1);
    // A monster above the character: no gap.
    expect(dropChanceValue(input({ pp: 300, referenceLevel: 50 }), v1)).toBeCloseTo(0.3);
  });

  it('applies the PP cap and the bonus weight', () => {
    expect(dropChanceValue(input({ pp: 600 }), { ...v1, ppCap: 400 })).toBeCloseTo(0.4);
    const stars = input({ bonuses: { ...NO_BONUSES, starsPercent: 100 } });
    expect(dropChanceValue(stars, { ...v1, bonusWeight: 0.5 })).toBeCloseTo(0.15);
  });

  it('never lowers the chance when PP rises, nor raises it when the gap grows', () => {
    for (const params of [legacy, v1, { ...v1, d0: 10, d1: 30, ppCap: 350 }]) {
      for (const level of [50, 100, 120, 160, 200]) {
        let previous = -1;
        for (let pp = 0; pp <= 800; pp += 20) {
          const p = dropChanceValue(
            input({ pp, referenceLevel: level, baseRatePercent: 3 }),
            params,
          );
          expect(p).toBeGreaterThanOrEqual(previous);
          previous = p;
        }
      }
      for (const pp of [100, 200, 400]) {
        let previous = 2;
        for (let level = 100; level <= 220; level += 5) {
          const p = dropChanceValue(input({ pp, referenceLevel: level }), params);
          expect(p).toBeLessThanOrEqual(previous);
          previous = p;
        }
      }
    }
  });

  it('explains dofus3-v1 step by step', () => {
    const r = dropChance(input({ pp: 300, referenceLevel: 125 }), v1);
    for (const s of r.trace) expect(TraceStepSchema.safeParse(s).success).toBe(true);
    expect(r.trace.at(-1)?.result).toBe(r.value);
    expect(hypothesesOf(r.trace)).toEqual(['H-DROP-01', 'H-DROP-02', 'H-DROP-05', 'H-DROP-06']);
  });
});

describe('limited drops', () => {
  it('computes the distribution of successes', () => {
    expect(successDistribution([0.5, 0.5])).toEqual([0.25, 0.5, 0.25]);
    expect(successDistribution([]).reduce((s, p) => s + p, 0)).toBe(1);
  });

  it('caps the copies (H-DROP-03)', () => {
    expect(cappedCopies([0.5, 0.5], 63)).toEqual({ mean: 1, variance: 0.5 });
    const capped = cappedCopies([0.5, 0.5], 1);
    expect(capped.mean).toBeCloseTo(0.75);
    expect(capped.variance).toBeCloseTo(0.1875);
  });

  it('splits limited copies between characters (H-DROP-07)', () => {
    const cases = [
      { probs: [0.5, 0.5], pps: [100, 100] },
      { probs: [0.9, 0.2, 0.6], pps: [300, 100, 200] },
      { probs: [0.3, 0.3, 0.3, 0.3, 0.3, 0.3, 0.3, 0.3], pps: [1, 2, 3, 4, 5, 6, 7, 8] },
    ];
    for (const { probs, pps } of cases) {
      for (const count of [1, 2]) {
        const total = cappedCopies(probs, count).mean;
        for (const strategy of ['independent-capped', 'pp-desc'] as const) {
          const split = allocateCopies(probs, count, strategy, pps);
          expect(split.reduce((s, x) => s + x, 0)).toBeCloseTo(total);
        }
      }
    }
    const [first, second] = allocateCopies([0.5, 0.5], 1, 'independent-capped', [100, 100]);
    expect(first).toBeCloseTo(0.375);
    expect(second).toBeCloseTo(0.375);
    const byPp = allocateCopies([0.5, 0.5], 1, 'pp-desc', [100, 300]);
    expect(byPp[1]).toBeCloseTo(0.5);
    expect(byPp[0]).toBeCloseTo(0.25);
  });
});

describe('criteria', () => {
  const ctx = (characterLevel: number) => ({ characterLevel, serverType: 0 });

  it('treats a drop without criteria as unconditional', () => {
    expect(evaluateCriteria(null, ctx(1))).toBe(true);
  });

  it('evaluates character level and server type', () => {
    expect(evaluateCriteria('PL>0&PL<76', ctx(50))).toBe(true);
    expect(evaluateCriteria('PL>0&PL<76', ctx(80))).toBe(false);
    expect(evaluateCriteria('(SC!5|ST!5)&PL>0&PL<71', ctx(50))).toBe(true);
    expect(evaluateCriteria('(SC!5|ST!5)&PL>0&PL<71', { characterLevel: 50, serverType: 5 })).toBe(
      null,
    );
  });

  it('returns null when the profile cannot decide, false as soon as one part fails', () => {
    expect(evaluateCriteria('Pj>41,99&CU>0', ctx(200))).toBeNull();
    expect(evaluateCriteria('PL>69&PL<91&DD<30,21172&Sc=944', ctx(50))).toBe(false);
    expect(evaluateCriteria('PL>69&PL<91&DD<30,21172&Sc=944', ctx(80))).toBeNull();
    expect(evaluateCriteria('Qa=1|PL>10', ctx(20))).toBe(true);
  });

  it('marks malformed strings as unknown', () => {
    expect(parseCriteriaExpression('(PL>1')).toBeNull();
    expect(evaluateCriteria('(PL>1', ctx(5))).toBeNull();
    expect(evaluateCriteria('Sc=19&POE8108', ctx(5))).toBeNull();
  });
});
