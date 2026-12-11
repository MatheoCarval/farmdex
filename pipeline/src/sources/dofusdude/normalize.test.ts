import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { beforeAll, describe, expect, it } from 'vitest';
import { readRawFiles } from './index.ts';
import { normalizeGameData, type RawGameFiles } from './normalize.ts';
import type { GameData } from '@farmdex/schema';

const FIXTURES = path.join(path.dirname(fileURLToPath(import.meta.url)), '__fixtures__', '3.8.4.8');

let raw: RawGameFiles;
let game: GameData;

beforeAll(async () => {
  raw = await readRawFiles(FIXTURES);
  game = normalizeGameData(raw, '3.8.4.8', '2026-12-11T00:00:00.000Z').data;
});

const monster = (id: number) => {
  const m = game.monsters.find((x) => x.id === id);
  if (!m) throw new Error(`monster ${id} missing`);
  return m;
};
const subAreaNamed = (name: string) => game.subAreas.find((s) => s.name === name);

describe('normalizeGameData (dofusdude 3.8.4.8 fixtures)', () => {
  it('reads names, grades and resistances of the Drakoalak', () => {
    const drako = monster(763);
    expect(drako.name).toBe('Drakoalak');
    expect(drako.grades.map((g) => g.level)).toEqual([90, 92, 94, 96, 98]);
    expect(drako.grades[0]?.resistances).toEqual({
      neutral: 30,
      earth: -9,
      fire: -9,
      water: -9,
      air: -18,
    });
    expect(drako.grades[0]?.xp).toBeGreaterThan(0);
  });

  it('keeps base drop rates per grade, count, criteria and fixed-rate flag', () => {
    const peau = monster(763).drops.find((d) => d.itemId === 8054);
    expect(peau).toEqual({
      itemId: 8054,
      ratesByGrade: [37, 37, 37, 37, 37],
      count: 63,
      criteria: null,
      fixedRate: false,
    });
    expect(monster(763).drops.some((d) => d.criteria?.includes('PL>69'))).toBe(true);
    expect(monster(102).drops.some((d) => d.fixedRate)).toBe(true);
  });

  it('decodes boss, archmonster and quest flags from m_flags', () => {
    expect(monster(147).isBoss).toBe(true);
    expect(monster(763)).toMatchObject({ isBoss: false, isMiniBoss: false, archMonsterId: 2462 });
    expect(monster(2462).isMiniBoss).toBe(true);
    expect(monster(2829).isQuestMonster).toBe(true);
  });

  it('classifies sub-areas (open, dungeon, expedition)', () => {
    expect(subAreaNamed('Canyon sauvage')?.kind).toBe('open');
    expect(subAreaNamed('Caverne du Koulosse')).toMatchObject({ kind: 'dungeon', dungeonId: 30 });
    const expedition = subAreaNamed('Expédition - Caverne du Koulosse');
    expect(expedition?.kind).toBe('expedition');
    expect(expedition?.dungeonId).not.toBeNull();
  });

  it('links dungeons to their boss, key and sub-areas', () => {
    const cour = game.dungeons.find((d) => d.bossIds.includes(147));
    const key = game.items.find((i) => i.id === cour?.keys[0]?.itemId);
    expect(key?.name).toBe('Clef de la Cour du Bouftou Royal');
    expect(cour?.subareaIds.length).toBeGreaterThan(0);
  });

  it('only keeps sub-area monsters that exist, and builds a stable monster-set key', () => {
    const known = new Set(game.monsters.map((m) => m.id));
    for (const s of game.subAreas) {
      expect(s.monsterIds.every((id) => known.has(id) || !raw)).toBe(true);
      expect(s.monsterSetKey).toBe([...s.monsterIds].sort((a, b) => a - b).join('-'));
    }
  });

  it('stops loudly when the upstream format changes', () => {
    const broken = structuredClone(raw) as RawGameFiles & {
      monsters: { references: { RefIds: { data: Record<string, unknown> }[] } };
    };
    const first = broken.monsters.references.RefIds[0];
    if (first) delete first.data.grades;
    expect(() => normalizeGameData(broken, '3.8.4.8', '2026-12-11T00:00:00.000Z')).toThrow(
      /format change in monsters\.json row 0: grades/,
    );
  });
});
