import {
  GameDataSchema,
  type Area,
  type Dungeon,
  type GameData,
  type Item,
  type MapCell,
  type Monster,
  type MonsterDrop,
  type MonsterGrade,
  type Recipe,
  type SubArea,
} from '@farmdex/schema';
import type { z } from 'zod';
import { classifySubArea, isKnownSuperArea, monsterSetKey } from '../../game/classify.ts';
import { readUnityObjects } from '../../util/unity.ts';
import {
  RAW_FILES,
  RawAreaSchema,
  RawDungeonSchema,
  RawItemSchema,
  RawItemTypeSchema,
  RawMapSchema,
  RawMonsterRaceSchema,
  RawMonsterSchema,
  RawRecipeSchema,
  RawSubAreaSchema,
  RawSuperAreaSchema,
  RawTranslationsSchema,
  type RawFileKey,
  type RawMonster,
} from './raw.ts';

/** Parsed JSON of each release file, keyed like RAW_FILES, plus `fr` (translations). */
export type RawGameFiles = Record<RawFileKey, unknown> & { fr: unknown };

export interface NormalizeReport {
  version: string;
  counts: Record<string, number>;
  /** Sub-areas whose super-area is not in the classification tables. */
  unknownSuperAreas: number[];
  /** nameIds with no French text. */
  missingTranslations: number;
}

/** Monster booleans packed in `m_flags` (inferred from known bosses/archmonsters, H-DATA-01). */
export const MONSTER_FLAG_BITS = { isBoss: 2, isMiniBoss: 3, isQuestMonster: 4 } as const;

const hasBit = (flags: number, bit: number) => ((flags >>> bit) & 1) === 1;
const positiveOrNull = (n: number) => (n > 0 ? n : null);

function parseRows<S extends z.ZodType>(files: RawGameFiles, key: RawFileKey, schema: S) {
  const { file, classes } = RAW_FILES[key];
  return readUnityObjects(files[key], classes).map((row, index) => {
    const parsed = schema.safeParse(row);
    if (!parsed.success) {
      const issue = parsed.error.issues[0];
      throw new Error(
        `dofusdude format change in ${file} row ${index}: ${issue?.path.join('.')} ${issue?.message}`,
      );
    }
    return parsed.data as z.infer<S>;
  });
}

function normalizeGrade(g: RawMonster['grades'][number]): MonsterGrade {
  return {
    grade: g.grade,
    level: g.level,
    lifePoints: g.lifePoints,
    xp: g.xp,
    wisdom: g.wisdom,
    actionPoints: g.actionPoints,
    movementPoints: g.movementPoints,
    resistances: {
      neutral: g.reductionNeutral,
      earth: g.reductionEarth,
      fire: g.reductionFire,
      water: g.reductionWater,
      air: g.reductionAir,
    },
    flatResistances: {
      neutral: g.reductionNeutralFlat,
      earth: g.reductionEarthFlat,
      fire: g.reductionFireFlat,
      water: g.reductionWaterFlat,
      air: g.reductionAirFlat,
    },
  };
}

function normalizeDrop(d: RawMonster['drops'][number]): MonsterDrop {
  return {
    itemId: d.objectId,
    ratesByGrade: d.percentDropsForGrades,
    count: d.count,
    criteria: d.criterions.trim() === '' ? null : d.criterions,
    fixedRate: d.disableDropModificator === 1,
  };
}

export function normalizeGameData(
  files: RawGameFiles,
  version: string,
  extractedAt: string,
): { data: GameData; report: NormalizeReport } {
  const fr = RawTranslationsSchema.parse(files.fr).entries;
  let missingTranslations = 0;
  const text = (nameId: number): string => {
    const value = fr[String(nameId)];
    if (value === undefined) {
      missingTranslations++;
      return `#${nameId}`;
    }
    return value;
  };

  const rawMonsters = parseRows(files, 'monsters', RawMonsterSchema);
  const rawSubAreas = parseRows(files, 'subareas', RawSubAreaSchema);
  const rawAreas = parseRows(files, 'areas', RawAreaSchema);
  const rawSuperAreas = parseRows(files, 'superareas', RawSuperAreaSchema);
  const rawDungeons = parseRows(files, 'dungeons', RawDungeonSchema);
  const rawItems = parseRows(files, 'items', RawItemSchema);
  const rawItemTypes = parseRows(files, 'itemTypes', RawItemTypeSchema);
  const rawRecipes = parseRows(files, 'recipes', RawRecipeSchema);
  const rawRaces = parseRows(files, 'monsterRaces', RawMonsterRaceSchema);
  const rawMaps = parseRows(files, 'maps', RawMapSchema);

  const monsterById = new Map(rawMonsters.map((m) => [m.id, m]));

  // Areas and super-areas.
  const superAreas = rawSuperAreas.map((s) => ({
    id: s.id,
    name: text(s.nameId),
    worldMapId: s.hasWorldMap === 1 ? positiveOrNull(s.worldmapId) : null,
  }));
  const areas: Area[] = rawAreas.map((a) => ({
    id: a.id,
    name: text(a.nameId),
    superAreaId: a.superAreaId,
  }));
  const areaById = new Map(areas.map((a) => [a.id, a]));

  // Sub-areas, classified.
  const unknownSuperAreas = new Set<number>();
  const subAreas: SubArea[] = rawSubAreas.map((s) => {
    const area = areaById.get(s.areaId) ?? { id: s.areaId, superAreaId: -1 };
    if (!isKnownSuperArea(area.superAreaId)) unknownSuperAreas.add(area.superAreaId);
    const monsterIds = [...new Set(s.monsters)].filter((id) => monsterById.has(id));
    const dungeonId = positiveOrNull(s.dungeonId);
    return {
      id: s.id,
      name: text(s.nameId),
      areaId: s.areaId,
      level: s.level,
      monsterIds,
      dungeonId,
      zaapMapId: positiveOrNull(s.associatedZaapMapId),
      subscriberOnly: s.basicAccountAllowed !== 1,
      harvestableIds: s.harvestables,
      neighborIds: s.neighbors,
      kind: classifySubArea({ dungeonId }, area),
      monsterSetKey: monsterSetKey(monsterIds),
    };
  });

  // Dungeons, linked to their sub-areas.
  const subAreasByDungeon = new Map<number, number[]>();
  for (const s of subAreas) {
    if (s.dungeonId === null) continue;
    subAreasByDungeon.set(s.dungeonId, [...(subAreasByDungeon.get(s.dungeonId) ?? []), s.id]);
  }
  const dungeons: Dungeon[] = rawDungeons.map((d) => ({
    id: d.id,
    name: text(d.nameId),
    minLevel: d.minLevel,
    optimalPlayerLevel: d.optimalPlayerLevel,
    bossIds: d.bosses.filter((id) => monsterById.has(id)),
    keys: d.requiredObjects
      .filter((o) => o.id > 0 && o.quantity > 0)
      .map((o) => ({ itemId: o.id, quantity: o.quantity })),
    mapIds: d.mapIds,
    subareaIds: subAreasByDungeon.get(d.id) ?? [],
  }));

  // Monsters that can actually be met: located in a sub-area, or a dungeon boss, plus their archmonsters.
  const located = new Set<number>();
  for (const s of subAreas) s.monsterIds.forEach((id) => located.add(id));
  for (const m of rawMonsters) if (m.subareas.length > 0) located.add(m.id);
  for (const d of dungeons) d.bossIds.forEach((id) => located.add(id));
  for (const id of [...located]) {
    const arch = monsterById.get(id)?.correspondingMiniBossId ?? 0;
    if (arch > 0 && monsterById.has(arch)) located.add(arch);
  }

  const monsters: Monster[] = rawMonsters
    .filter((m) => located.has(m.id) && m.grades.length > 0)
    .map((m) => ({
      id: m.id,
      name: text(m.nameId),
      gfxId: Math.max(0, m.gfxId),
      raceId: m.race,
      isBoss: hasBit(m.m_flags, MONSTER_FLAG_BITS.isBoss),
      isMiniBoss: hasBit(m.m_flags, MONSTER_FLAG_BITS.isMiniBoss),
      isQuestMonster: hasBit(m.m_flags, MONSTER_FLAG_BITS.isQuestMonster),
      archMonsterId: positiveOrNull(m.correspondingMiniBossId),
      subareaIds: m.subareas,
      favoriteSubareaId: positiveOrNull(m.favoriteSubareaId),
      aggressiveZoneSize: Math.max(0, m.aggressiveZoneSize),
      aggressiveLevelDiff: m.aggressiveLevelDiff,
      grades: m.grades.map(normalizeGrade),
      drops: m.drops.filter((d) => d.objectId > 0).map(normalizeDrop),
    }));

  // Recipes and items (dropped items, dungeon keys, and everything appearing in a recipe).
  const recipes: Recipe[] = rawRecipes
    .filter((r) => r.ingredientIds.length > 0 && r.ingredientIds.length === r.quantities.length)
    .map((r) => ({
      resultId: r.resultId,
      jobId: r.jobId,
      level: r.resultLevel,
      ingredients: r.ingredientIds.map((itemId, i) => ({ itemId, quantity: r.quantities[i] ?? 1 })),
    }));
  const usedInRecipes = new Map<number, number>();
  for (const r of recipes) {
    for (const { itemId } of r.ingredients) {
      usedInRecipes.set(itemId, (usedInRecipes.get(itemId) ?? 0) + 1);
    }
  }
  const wantedItems = new Set<number>();
  for (const m of monsters) m.drops.forEach((d) => wantedItems.add(d.itemId));
  for (const d of dungeons) d.keys.forEach((k) => wantedItems.add(k.itemId));
  for (const r of recipes) {
    wantedItems.add(r.resultId);
    r.ingredients.forEach((i) => wantedItems.add(i.itemId));
  }
  const items: Item[] = rawItems
    .filter((i) => wantedItems.has(i.id))
    .map((i) => ({
      id: i.id,
      name: text(i.nameId),
      typeId: i.typeId,
      level: Math.max(0, i.level),
      iconId: Math.max(0, i.iconId),
      itemSetId: positiveOrNull(i.itemSetId),
      npcPrice: Math.max(0, i.price),
      recyclingNuggets: Math.max(0, i.recyclingNuggets),
      usedInRecipes: usedInRecipes.get(i.id) ?? 0,
    }));
  const itemIds = new Set(items.map((i) => i.id));
  const usedTypes = new Set(items.map((i) => i.typeId));

  const itemTypes = rawItemTypes
    .filter((t) => usedTypes.has(t.id))
    .map((t) => ({
      id: t.id,
      name: text(t.nameId),
      superTypeId: t.superTypeId,
      categoryId: t.categoryId,
    }));

  const usedRaces = new Set(monsters.map((m) => m.raceId));
  const monsterRaces = rawRaces
    .filter((r) => usedRaces.has(r.id))
    .map((r) => ({ id: r.id, name: text(r.nameId), superRaceId: r.superRaceId }));

  const maps: MapCell[] = rawMaps
    .filter((m) => m.id > 0)
    .map((m) => [m.id, m.posX, m.posY, m.subAreaId, m.worldMap]);

  const data = GameDataSchema.parse({
    version,
    source: 'dofusdude',
    extractedAt,
    superAreas,
    areas,
    subAreas,
    monsters,
    monsterRaces,
    dungeons,
    // Keep only recipes whose result we know, so the site never shows a dangling id.
    items,
    itemTypes,
    recipes: recipes.filter((r) => itemIds.has(r.resultId)),
    maps,
  });

  return {
    data,
    report: {
      version,
      counts: {
        superAreas: superAreas.length,
        areas: areas.length,
        subAreas: subAreas.length,
        monstersRaw: rawMonsters.length,
        monsters: monsters.length,
        drops: monsters.reduce((n, m) => n + m.drops.length, 0),
        dungeons: dungeons.length,
        items: items.length,
        recipes: data.recipes.length,
        maps: maps.length,
      },
      unknownSuperAreas: [...unknownSuperAreas].sort((a, b) => a - b),
      missingTranslations,
    },
  };
}
