import { createHash } from 'node:crypto';
import { mkdir, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { gzipSync } from 'node:zlib';
import {
  BUNDLE_SCHEMA_VERSION,
  CoreBundleSchema,
  ItemsBundleSchema,
  LEVEL_BANDS,
  ManifestSchema,
  MapsBundleSchema,
  MonstersBundleSchema,
  PricesBundleSchema,
  levelBandOf,
  type GameData,
  type ImageSetSummary,
  type Manifest,
  type ManifestFile,
  type PriceRow,
  type ServerId,
} from '@farmdex/schema';
import type { StoredObservation } from '../db/store.ts';

export interface BundleFile {
  path: string;
  kind: ManifestFile['kind'];
  content: unknown;
  band?: string;
  server?: ServerId;
}

export interface ServerPrices {
  server: ServerId;
  observations: StoredObservation[];
}

/** Builds and validates every bundle the website loads. Pure: no I/O. */
export function buildBundles(
  game: GameData,
  prices: readonly ServerPrices[],
  generatedAt: string,
): BundleFile[] {
  const header = { schemaVersion: BUNDLE_SCHEMA_VERSION, gameVersion: game.version } as const;
  const dir = `game/${game.version}`;
  const files: BundleFile[] = [];

  files.push({
    path: `${dir}/core.json.gz`,
    kind: 'core',
    content: CoreBundleSchema.parse({
      ...header,
      kind: 'core',
      superAreas: game.superAreas,
      areas: game.areas,
      subAreas: game.subAreas,
      dungeons: game.dungeons,
      itemTypes: game.itemTypes,
      monsterRaces: game.monsterRaces,
    }),
  });

  for (const band of LEVEL_BANDS) {
    const monsters = game.monsters.filter(
      (m) => levelBandOf(Math.max(...m.grades.map((g) => g.level))) === band.id,
    );
    files.push({
      path: `${dir}/monsters-${band.id.replace('+', 'plus')}.json.gz`,
      kind: 'monsters',
      band: band.id,
      content: MonstersBundleSchema.parse({ ...header, kind: 'monsters', band: band.id, monsters }),
    });
  }

  files.push({
    path: `${dir}/items.json.gz`,
    kind: 'items',
    content: ItemsBundleSchema.parse({
      ...header,
      kind: 'items',
      items: game.items,
      recipes: game.recipes,
    }),
  });

  files.push({
    path: `${dir}/maps.json.gz`,
    kind: 'maps',
    content: MapsBundleSchema.parse({ ...header, kind: 'maps', maps: game.maps }),
  });

  for (const { server, observations } of prices) {
    const sources = [...new Set(observations.map((o) => o.source))].sort();
    const rows: PriceRow[] = observations.map((o) => [
      o.itemId,
      o.unitPrice,
      o.lotSize ?? 0,
      Math.floor(new Date(o.observedAt).getTime() / 1000),
      sources.indexOf(o.source),
    ]);
    files.push({
      path: `prices/${server}.json.gz`,
      kind: 'prices',
      server,
      content: PricesBundleSchema.parse({
        schemaVersion: BUNDLE_SCHEMA_VERSION,
        kind: 'prices',
        server,
        generatedAt,
        sources,
        observations: rows,
      }),
    });
  }

  return files;
}

export function buildManifest(
  game: GameData,
  prices: readonly ServerPrices[],
  files: readonly (BundleFile & { bytes: number; sha256: string })[],
  generatedAt: string,
  images?: { monsters: ImageSetSummary; items: ImageSetSummary },
): Manifest {
  return ManifestSchema.parse({
    schemaVersion: BUNDLE_SCHEMA_VERSION,
    generatedAt,
    gameVersion: game.version,
    files: files.map(({ path: p, kind, bytes, sha256, band, server }) => ({
      path: p,
      kind,
      bytes,
      sha256,
      ...(band !== undefined ? { band } : {}),
      ...(server !== undefined ? { server } : {}),
    })),
    ...(images ? { images } : {}),
    prices: prices.map(({ server, observations }) => ({
      server,
      observations: observations.length,
      items: new Set(observations.map((o) => o.itemId)).size,
      latestObservedAt: observations.reduce<string | null>(
        (latest, o) => (latest === null || o.observedAt > latest ? o.observedAt : latest),
        null,
      ),
    })),
  });
}

/** Gzips every bundle into `outDir`, then writes `manifest.json` with sizes and SHA-256. */
export async function writeBundles(
  outDir: string,
  game: GameData,
  prices: readonly ServerPrices[],
  generatedAt: string = new Date().toISOString(),
  images?: { monsters: ImageSetSummary; items: ImageSetSummary },
): Promise<Manifest> {
  const written = [];
  for (const file of buildBundles(game, prices, generatedAt)) {
    const bytes = gzipSync(JSON.stringify(file.content), { level: 9 });
    const dest = path.join(outDir, file.path);
    await mkdir(path.dirname(dest), { recursive: true });
    await writeFile(dest, bytes);
    written.push({
      ...file,
      bytes: bytes.length,
      sha256: createHash('sha256').update(bytes).digest('hex'),
    });
  }
  const manifest = buildManifest(game, prices, written, generatedAt, images);
  await writeFile(path.join(outDir, 'manifest.json'), `${JSON.stringify(manifest, null, 2)}\n`);
  return manifest;
}
