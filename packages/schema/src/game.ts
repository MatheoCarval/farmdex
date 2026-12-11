import { z } from 'zod';

const id = z.number().int().nonnegative();
const positiveId = z.number().int().positive();

export const ELEMENTS = ['neutral', 'earth', 'fire', 'water', 'air'] as const;
export const ElementSchema = z.enum(ELEMENTS);
export type Element = z.infer<typeof ElementSchema>;

const ResistancesSchema = z.object({
  neutral: z.number(),
  earth: z.number(),
  fire: z.number(),
  water: z.number(),
  air: z.number(),
});
export type Resistances = z.infer<typeof ResistancesSchema>;

export const MonsterGradeSchema = z.object({
  grade: z.number().int().min(1),
  level: z.number().int().nonnegative(),
  lifePoints: z.number().int().nonnegative(),
  xp: z.number().nonnegative(),
  wisdom: z.number(),
  actionPoints: z.number().int(),
  movementPoints: z.number().int(),
  /** Percent resistances. */
  resistances: ResistancesSchema,
  /** Flat damage reductions. */
  flatResistances: ResistancesSchema,
});
export type MonsterGrade = z.infer<typeof MonsterGradeSchema>;

export const MonsterDropSchema = z.object({
  itemId: positiveId,
  /** Base drop rate in percent, one value per grade (may have one more entry than grades). */
  ratesByGrade: z.array(z.number().min(0).max(100)).min(1),
  /** Max copies per fight; 63 means unlimited (hypothesis H-DROP-03). */
  count: z.number().int().positive(),
  /** Game criteria string, null when the drop is unconditional. */
  criteria: z.string().min(1).nullable(),
  /** `disableDropModificator`: rate not affected by prospection or bonuses (H-DROP-04). */
  fixedRate: z.boolean(),
});
export type MonsterDrop = z.infer<typeof MonsterDropSchema>;

export const MonsterSchema = z.object({
  id: positiveId,
  name: z.string(),
  /** Graphic id; the image is `img/monsters/<gfxId>.webp`. */
  gfxId: z.number().int().nonnegative(),
  raceId: z.number().int(),
  isBoss: z.boolean(),
  /** Archmonster (decoded from m_flags bit 3, hypothesis H-DATA-01). */
  isMiniBoss: z.boolean(),
  isQuestMonster: z.boolean(),
  /** The archmonster variant of this monster, if any. */
  archMonsterId: positiveId.nullable(),
  subareaIds: z.array(id),
  favoriteSubareaId: positiveId.nullable(),
  /** Aggression radius; 0 = not aggressive. */
  aggressiveZoneSize: z.number().int().nonnegative(),
  aggressiveLevelDiff: z.number().int(),
  grades: z.array(MonsterGradeSchema).min(1),
  drops: z.array(MonsterDropSchema),
});
export type Monster = z.infer<typeof MonsterSchema>;

export const PLACE_KINDS = [
  'open',
  'dungeon',
  'expedition',
  'seasonal',
  'dimension',
  'raid',
  'temporis',
  'technical',
] as const;
export const PlaceKindSchema = z.enum(PLACE_KINDS);
export type PlaceKind = z.infer<typeof PlaceKindSchema>;

export const SubAreaSchema = z.object({
  id,
  name: z.string(),
  areaId: id,
  level: z.number().int().nonnegative(),
  monsterIds: z.array(positiveId),
  dungeonId: positiveId.nullable(),
  zaapMapId: positiveId.nullable(),
  subscriberOnly: z.boolean(),
  harvestableIds: z.array(id),
  neighborIds: z.array(id),
  kind: PlaceKindSchema,
  /** Sub-areas with the same key have exactly the same monster list (grouped in rankings). */
  monsterSetKey: z.string(),
});
export type SubArea = z.infer<typeof SubAreaSchema>;

export const AreaSchema = z.object({ id, name: z.string(), superAreaId: id });
export type Area = z.infer<typeof AreaSchema>;

export const SuperAreaSchema = z.object({
  id,
  name: z.string(),
  worldMapId: positiveId.nullable(),
});
export type SuperArea = z.infer<typeof SuperAreaSchema>;

const ItemQuantitySchema = z.object({ itemId: positiveId, quantity: z.number().int().positive() });

export const DungeonSchema = z.object({
  id: positiveId,
  name: z.string(),
  minLevel: z.number().int().nonnegative(),
  optimalPlayerLevel: z.number().int().nonnegative(),
  bossIds: z.array(positiveId),
  keys: z.array(ItemQuantitySchema),
  mapIds: z.array(positiveId),
  subareaIds: z.array(id),
});
export type Dungeon = z.infer<typeof DungeonSchema>;

export const ItemSchema = z.object({
  id: positiveId,
  name: z.string(),
  typeId: z.number().int(),
  level: z.number().int().nonnegative(),
  /** The image is `img/items/<iconId>.webp`. */
  iconId: z.number().int().nonnegative(),
  itemSetId: positiveId.nullable(),
  /** Price paid by NPC shops (game data `price`). */
  npcPrice: z.number().nonnegative(),
  recyclingNuggets: z.number().nonnegative(),
  /** Number of recipes using this item as an ingredient (demand indicator). */
  usedInRecipes: z.number().int().nonnegative(),
});
export type Item = z.infer<typeof ItemSchema>;

export const ItemTypeSchema = z.object({
  id: z.number().int(),
  name: z.string(),
  superTypeId: z.number().int(),
  categoryId: z.number().int(),
});
export type ItemType = z.infer<typeof ItemTypeSchema>;

export const RecipeSchema = z.object({
  resultId: positiveId,
  jobId: z.number().int(),
  level: z.number().int().nonnegative(),
  ingredients: z.array(ItemQuantitySchema).min(1),
});
export type Recipe = z.infer<typeof RecipeSchema>;

export const MonsterRaceSchema = z.object({
  id: z.number().int(),
  name: z.string(),
  superRaceId: z.number().int(),
});
export type MonsterRace = z.infer<typeof MonsterRaceSchema>;

/** Map cell: [mapId, posX, posY, subAreaId, worldMap]. */
export const MapCellSchema = z.tuple([
  positiveId,
  z.number().int(),
  z.number().int(),
  id,
  z.number().int(),
]);
export type MapCell = z.infer<typeof MapCellSchema>;

export const GameDataSchema = z.object({
  version: z.string().regex(/^\d+(\.\d+)+$/),
  source: z.literal('dofusdude'),
  extractedAt: z.iso.datetime(),
  superAreas: z.array(SuperAreaSchema),
  areas: z.array(AreaSchema),
  subAreas: z.array(SubAreaSchema),
  monsters: z.array(MonsterSchema),
  monsterRaces: z.array(MonsterRaceSchema),
  dungeons: z.array(DungeonSchema),
  items: z.array(ItemSchema),
  itemTypes: z.array(ItemTypeSchema),
  recipes: z.array(RecipeSchema),
  maps: z.array(MapCellSchema),
});
export type GameData = z.infer<typeof GameDataSchema>;
