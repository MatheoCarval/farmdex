import { z } from 'zod';

/**
 * Shapes of the raw dofusdude rows we rely on (after `unwrapArrays`). Unknown fields are
 * stripped. A parse failure means the upstream format changed: the pipeline stops loudly.
 */

const int = z.number().int();
const num = z.number();
const ids = z.array(int);

export const RawGradeSchema = z.object({
  grade: int,
  level: int,
  lifePoints: int,
  xp: num,
  wisdom: num,
  actionPoints: int,
  movementPoints: int,
  reductionNeutral: num,
  reductionEarth: num,
  reductionFire: num,
  reductionWater: num,
  reductionAir: num,
  reductionNeutralFlat: num,
  reductionEarthFlat: num,
  reductionFireFlat: num,
  reductionWaterFlat: num,
  reductionAirFlat: num,
});

export const RawDropSchema = z.object({
  objectId: int,
  percentDropsForGrades: z.array(num),
  count: int,
  criterions: z.string(),
  disableDropModificator: int,
});

export const RawMonsterSchema = z.object({
  id: int,
  nameId: int,
  gfxId: int,
  race: int,
  m_flags: int,
  correspondingMiniBossId: int,
  subareas: ids,
  favoriteSubareaId: int,
  aggressiveZoneSize: int,
  aggressiveLevelDiff: int,
  grades: z.array(RawGradeSchema),
  drops: z.array(RawDropSchema),
});
export type RawMonster = z.infer<typeof RawMonsterSchema>;

export const RawSubAreaSchema = z.object({
  id: int,
  nameId: int,
  areaId: int,
  level: int,
  monsters: ids,
  dungeonId: int,
  associatedZaapMapId: num,
  basicAccountAllowed: int,
  harvestables: ids,
  neighbors: ids,
});
export type RawSubArea = z.infer<typeof RawSubAreaSchema>;

export const RawAreaSchema = z.object({ id: int, nameId: int, superAreaId: int });
export type RawArea = z.infer<typeof RawAreaSchema>;

export const RawSuperAreaSchema = z.object({
  id: int,
  nameId: int,
  worldmapId: int,
  hasWorldMap: int,
});

export const RawDungeonSchema = z.object({
  id: int,
  nameId: int,
  minLevel: int,
  optimalPlayerLevel: int,
  bosses: ids,
  requiredObjects: z.array(z.object({ id: int, quantity: int })),
  mapIds: z.array(num),
});

export const RawItemSchema = z.object({
  id: int,
  nameId: int,
  typeId: int,
  level: int,
  iconId: int,
  itemSetId: int,
  price: num,
  recyclingNuggets: num,
});

export const RawItemTypeSchema = z.object({
  id: int,
  nameId: int,
  superTypeId: int,
  categoryId: int,
});

export const RawRecipeSchema = z.object({
  resultId: int,
  jobId: int,
  resultLevel: int,
  ingredientIds: ids,
  quantities: ids,
});

export const RawMonsterRaceSchema = z.object({ id: int, nameId: int, superRaceId: int });

export const RawMapSchema = z.object({
  id: num,
  posX: int,
  posY: int,
  subAreaId: int,
  worldMap: int,
});

export const RawTranslationsSchema = z.object({ entries: z.record(z.string(), z.string()) });

/** Unity class names to keep from each file (items.json also holds effect objects). */
export const RAW_FILES = {
  monsters: { file: 'monsters.json', classes: ['MonsterData'] },
  subareas: { file: 'subareas.json', classes: ['SubAreaData'] },
  areas: { file: 'areas.json', classes: ['AreaData'] },
  superareas: { file: 'superareas.json', classes: ['SuperAreaData'] },
  dungeons: { file: 'dungeons.json', classes: ['DungeonData'] },
  items: { file: 'items.json', classes: ['ItemData', 'WeaponData'] },
  itemTypes: { file: 'item_types.json', classes: ['ItemTypeData'] },
  recipes: { file: 'recipes.json', classes: ['RecipeData'] },
  monsterRaces: { file: 'monster_races.json', classes: ['MonsterRaceData'] },
  maps: { file: 'maps_information.json', classes: ['MapInformationData'] },
} as const;

export type RawFileKey = keyof typeof RAW_FILES;

/** Image archives: monsters are named `<gfxId>-128.png`, items `<iconId>-64.png`. */
export const IMAGE_ARCHIVES = {
  monsters: { file: 'monster_images_128.tar.gz', size: 128 },
  items: { file: 'items_images_64.tar.gz', size: 64 },
} as const;

/** Every file the adapter downloads from a release. */
export const RELEASE_FILES = [...Object.values(RAW_FILES).map((f) => f.file), 'fr.json'] as const;
