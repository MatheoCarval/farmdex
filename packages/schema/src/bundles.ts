import { z } from 'zod';
import {
  AreaSchema,
  DungeonSchema,
  ItemSchema,
  ItemTypeSchema,
  MapCellSchema,
  MonsterRaceSchema,
  MonsterSchema,
  RecipeSchema,
  SubAreaSchema,
  SuperAreaSchema,
} from './game.ts';
import { ServerIdSchema } from './servers.ts';

/** Bump when a bundle format changes incompatibly; the site refuses other versions. */
export const BUNDLE_SCHEMA_VERSION = 1;

/** Monster bundles are split by the monster's highest grade level, for progressive loading. */
export const LEVEL_BANDS = [
  { id: '1-50', min: 1, max: 50 },
  { id: '51-100', min: 51, max: 100 },
  { id: '101-150', min: 101, max: 150 },
  { id: '151-199', min: 151, max: 199 },
  { id: '200+', min: 200, max: Number.POSITIVE_INFINITY },
] as const;
export type LevelBandId = (typeof LEVEL_BANDS)[number]['id'];

export function levelBandOf(level: number): LevelBandId {
  const band = LEVEL_BANDS.find((b) => level >= b.min && level <= b.max);
  return (band ?? LEVEL_BANDS[0]).id;
}

const header = {
  schemaVersion: z.literal(BUNDLE_SCHEMA_VERSION),
  gameVersion: z.string(),
};

export const CoreBundleSchema = z.object({
  ...header,
  kind: z.literal('core'),
  superAreas: z.array(SuperAreaSchema),
  areas: z.array(AreaSchema),
  subAreas: z.array(SubAreaSchema),
  dungeons: z.array(DungeonSchema),
  itemTypes: z.array(ItemTypeSchema),
  monsterRaces: z.array(MonsterRaceSchema),
});
export type CoreBundle = z.infer<typeof CoreBundleSchema>;

export const MonstersBundleSchema = z.object({
  ...header,
  kind: z.literal('monsters'),
  band: z.string(),
  monsters: z.array(MonsterSchema),
});
export type MonstersBundle = z.infer<typeof MonstersBundleSchema>;

export const ItemsBundleSchema = z.object({
  ...header,
  kind: z.literal('items'),
  items: z.array(ItemSchema),
  recipes: z.array(RecipeSchema),
});
export type ItemsBundle = z.infer<typeof ItemsBundleSchema>;

export const MapsBundleSchema = z.object({
  ...header,
  kind: z.literal('maps'),
  maps: z.array(MapCellSchema),
});
export type MapsBundle = z.infer<typeof MapsBundleSchema>;

/**
 * Price observations of one server, compact rows:
 * [itemId, unitPrice, lotSize (0 = unknown), observedAt (unix seconds), sourceIndex].
 */
export const PriceRowSchema = z.tuple([
  z.number().int().positive(),
  z.number().positive(),
  z.union([z.literal(0), z.literal(1), z.literal(10), z.literal(100), z.literal(1000)]),
  z.number().int().nonnegative(),
  z.number().int().nonnegative(),
]);
export type PriceRow = z.infer<typeof PriceRowSchema>;

export const PricesBundleSchema = z.object({
  schemaVersion: z.literal(BUNDLE_SCHEMA_VERSION),
  kind: z.literal('prices'),
  server: ServerIdSchema,
  generatedAt: z.iso.datetime(),
  sources: z.array(z.string()),
  observations: z.array(PriceRowSchema),
});
export type PricesBundle = z.infer<typeof PricesBundleSchema>;

export const ManifestFileSchema = z.object({
  path: z.string(),
  kind: z.enum(['core', 'monsters', 'items', 'maps', 'prices']),
  bytes: z.number().int().nonnegative(),
  sha256: z.string().regex(/^[0-9a-f]{64}$/),
  band: z.string().optional(),
  server: ServerIdSchema.optional(),
});
export type ManifestFile = z.infer<typeof ManifestFileSchema>;

const ImageSetSummarySchema = z.object({
  /** Folder relative to the bundle root, e.g. `img/monsters`. */
  dir: z.string(),
  size: z.number().int().positive(),
  count: z.number().int().nonnegative(),
  bytes: z.number().int().nonnegative(),
  /** Ids (gfxId / iconId) wanted but absent from the archive. */
  missing: z.array(z.number().int()),
});
export type ImageSetSummary = z.infer<typeof ImageSetSummarySchema>;

export const ManifestSchema = z.object({
  schemaVersion: z.literal(BUNDLE_SCHEMA_VERSION),
  generatedAt: z.iso.datetime(),
  gameVersion: z.string(),
  files: z.array(ManifestFileSchema),
  images: z.object({ monsters: ImageSetSummarySchema, items: ImageSetSummarySchema }).optional(),
  prices: z.array(
    z.object({
      server: ServerIdSchema,
      observations: z.number().int().nonnegative(),
      items: z.number().int().nonnegative(),
      latestObservedAt: z.iso.datetime().nullable(),
    }),
  ),
});
export type Manifest = z.infer<typeof ManifestSchema>;
