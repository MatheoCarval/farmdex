import { createHash } from 'node:crypto';
import { mkdtemp, readFile, rm } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { gunzipSync } from 'node:zlib';
import {
  CoreBundleSchema,
  LEVEL_BANDS,
  ManifestSchema,
  MonstersBundleSchema,
  PricesBundleSchema,
  type GameData,
} from '@farmdex/schema';
import { beforeAll, describe, expect, it } from 'vitest';
import { itemsToCollect } from '../collect.ts';
import { readRawFiles } from '../sources/dofusdude/index.ts';
import { normalizeGameData } from '../sources/dofusdude/normalize.ts';
import { buildBundles, writeBundles, type ServerPrices } from './bundles.ts';

const FIXTURES = path.join(
  path.dirname(fileURLToPath(import.meta.url)),
  '..',
  'sources',
  'dofusdude',
  '__fixtures__',
  '3.8.4.8',
);
const GENERATED_AT = '2026-12-11T12:00:00.000Z';

let game: GameData;
const prices: ServerPrices[] = [
  {
    server: 295,
    observations: [
      {
        source: 'huzounet',
        itemId: 8054,
        unitPrice: 3429,
        lotSize: 1,
        observedAt: '2026-12-05T23:20:17.782Z',
      },
      {
        source: 'manual',
        itemId: 8054,
        unitPrice: 3500,
        lotSize: null,
        observedAt: '2026-12-11T09:00:00.000Z',
      },
    ],
  },
];

beforeAll(async () => {
  game = normalizeGameData(await readRawFiles(FIXTURES), '3.8.4.8', GENERATED_AT).data;
});

describe('buildBundles', () => {
  it('keeps the gfxId of each monster for its image', () => {
    expect(game.monsters.find((m) => m.id === 763)?.gfxId).toBe(427);
  });

  it('puts every monster in exactly one level band', () => {
    const files = buildBundles(game, prices, GENERATED_AT);
    const monsterBundles = files.filter((f) => f.kind === 'monsters');
    expect(monsterBundles.map((f) => f.band)).toEqual(LEVEL_BANDS.map((b) => b.id));
    const ids = monsterBundles.flatMap((f) =>
      MonstersBundleSchema.parse(f.content).monsters.map((m) => m.id),
    );
    expect(ids.sort()).toEqual(game.monsters.map((m) => m.id).sort());
    const drako = monsterBundles.find((f) => f.band === '51-100');
    expect(MonstersBundleSchema.parse(drako?.content).monsters.some((m) => m.id === 763)).toBe(
      true,
    );
  });

  it('encodes prices as compact rows with a source index', () => {
    const file = buildBundles(game, prices, GENERATED_AT).find((f) => f.kind === 'prices');
    const bundle = PricesBundleSchema.parse(file?.content);
    expect(bundle.sources).toEqual(['huzounet', 'manual']);
    expect(bundle.observations).toEqual([
      [8054, 3429, 1, Date.UTC(2026, 11, 5, 23, 20, 17) / 1000, 0],
      [8054, 3500, 0, Date.UTC(2026, 11, 11, 9, 0, 0) / 1000, 1],
    ]);
  });
});

describe('writeBundles', () => {
  it('writes gzip files whose size and SHA-256 match the manifest', async () => {
    const dir = await mkdtemp(path.join(os.tmpdir(), 'farmdex-export-'));
    try {
      const images = {
        monsters: { dir: 'img/monsters', size: 128, count: 6, bytes: 12_000, missing: [] },
        items: { dir: 'img/items', size: 64, count: 71, bytes: 90_000, missing: [7904] },
      };
      const manifest = await writeBundles(dir, game, prices, GENERATED_AT, images);
      expect(manifest.gameVersion).toBe('3.8.4.8');
      expect(ManifestSchema.parse(manifest).images).toEqual(images);
      expect(manifest.prices[0]).toMatchObject({
        server: 295,
        observations: 2,
        items: 1,
        latestObservedAt: '2026-12-11T09:00:00.000Z',
      });
      for (const f of manifest.files) {
        const bytes = await readFile(path.join(dir, f.path));
        expect(bytes.length).toBe(f.bytes);
        expect(createHash('sha256').update(bytes).digest('hex')).toBe(f.sha256);
      }
      const core = await readFile(path.join(dir, 'game/3.8.4.8/core.json.gz'));
      expect(CoreBundleSchema.parse(JSON.parse(gunzipSync(core).toString('utf8'))).kind).toBe(
        'core',
      );
    } finally {
      await rm(dir, { recursive: true, force: true });
    }
  });
});

describe('itemsToCollect', () => {
  it('includes monster drops and dungeon keys', () => {
    const ids = itemsToCollect(game);
    expect(ids).toContain(8054);
    const key = game.dungeons.find((d) => d.bossIds.includes(147))?.keys[0]?.itemId;
    expect(ids).toContain(key);
  });
});
