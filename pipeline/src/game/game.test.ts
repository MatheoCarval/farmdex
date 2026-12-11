import { describe, expect, it } from 'vitest';
import { classifySubArea, monsterSetKey } from './classify.ts';
import { parseCriteria } from './criteria.ts';

describe('classifySubArea', () => {
  const area = (id: number, superAreaId: number) => ({ id, superAreaId });

  it('applies the precedence technical > area rule > dungeon > super-area > open', () => {
    expect(classifySubArea({ dungeonId: 3 }, area(58, 0))).toBe('technical');
    expect(classifySubArea({ dungeonId: 158 }, area(97, 0))).toBe('expedition');
    expect(classifySubArea({ dungeonId: 7 }, area(42, 0))).toBe('seasonal');
    expect(classifySubArea({ dungeonId: 30 }, area(28, 0))).toBe('dungeon');
    expect(classifySubArea({ dungeonId: null }, area(53, 5))).toBe('dimension');
    expect(classifySubArea({ dungeonId: null }, area(102, 12))).toBe('raid');
    expect(classifySubArea({ dungeonId: null }, area(0, 0))).toBe('open');
  });
});

describe('monsterSetKey', () => {
  it('ignores order and duplicates', () => {
    expect(monsterSetKey([3, 1, 2, 1])).toBe('1-2-3');
    expect(monsterSetKey([])).toBe('');
  });
});

describe('parseCriteria', () => {
  it('splits tokens and labels known codes', () => {
    const tokens = parseCriteria('PL>69&PL<91&PO=21619&(HA=50|HS=3383)');
    expect(tokens.map((t) => `${t.code}${t.operator}${t.value}`)).toEqual([
      'PL>69',
      'PL<91',
      'PO=21619',
      'HA=50',
      'HS=3383',
    ]);
    expect(tokens[0]?.info.category).toBe('level');
    expect(tokens[3]?.info.label).toBe('Condition inconnue');
  });

  it('returns nothing for unconditional drops', () => {
    expect(parseCriteria(null)).toEqual([]);
  });
});
