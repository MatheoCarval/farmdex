import { existsSync } from 'node:fs';
import { mkdir, mkdtemp, readdir, readFile, rm, stat, writeFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import type { GameData, ImageSetSummary } from '@farmdex/schema';
import sharp from 'sharp';
import { extract } from 'tar';
import { downloadFile } from './util/http.ts';
import { IMAGE_ARCHIVES } from './sources/dofusdude/raw.ts';

const REPO = 'https://github.com/dofusdude/dofus3-main';

/** WebP quality: icons stay sharp at 80 and weigh about a third of the PNG. */
const WEBP_QUALITY = 80;
const CONCURRENCY = 8;

/** Archive entries look like `data/img/monster/2x/427-128.png`: the id is the number before the size. */
export function imageIdOf(entryPath: string): number | null {
  const match = /(?:^|\/)(\d+)-\d+\.png$/.exec(entryPath);
  return match ? Number(match[1]) : null;
}

export function wantedImageIds(game: GameData): { monsters: Set<number>; items: Set<number> } {
  return {
    monsters: new Set(game.monsters.map((m) => m.gfxId).filter((id) => id > 0)),
    items: new Set(game.items.map((i) => i.iconId).filter((id) => id > 0)),
  };
}

/**
 * Extracts the wanted images of a `.tar.gz` archive and writes them as `<outDir>/<id>.webp`.
 * Images already converted are kept, so a rerun on the same game version is fast.
 */
export async function extractImages(
  archive: string,
  wanted: ReadonlySet<number>,
  outDir: string,
  size: number,
): Promise<Omit<ImageSetSummary, 'dir'>> {
  await mkdir(outDir, { recursive: true });
  const tmp = await mkdtemp(path.join(os.tmpdir(), 'farmdex-img-'));
  try {
    await extract({
      file: archive,
      cwd: tmp,
      filter: (entryPath) => {
        const id = imageIdOf(entryPath);
        return id !== null && wanted.has(id) && !existsSync(path.join(outDir, `${id}.webp`));
      },
    });

    const extracted = new Map<number, string>();
    const walk = async (dir: string): Promise<void> => {
      for (const entry of await readdir(dir, { withFileTypes: true })) {
        const full = path.join(dir, entry.name);
        if (entry.isDirectory()) await walk(full);
        else {
          const id = imageIdOf(entry.name);
          if (id !== null) extracted.set(id, full);
        }
      }
    };
    await walk(tmp);

    const queue = [...extracted];
    const worker = async () => {
      for (let next = queue.shift(); next; next = queue.shift()) {
        const [id, file] = next;
        // A buffer, not a path: libvips keeps files open on Windows, which blocks the cleanup.
        const webp = await sharp(await readFile(file))
          .resize(size, size, { fit: 'inside', withoutEnlargement: true })
          .webp({ quality: WEBP_QUALITY, alphaQuality: 90, effort: 4 })
          .toBuffer();
        await writeFile(path.join(outDir, `${id}.webp`), webp);
      }
    };
    await Promise.all(Array.from({ length: CONCURRENCY }, worker));
  } finally {
    await rm(tmp, { recursive: true, force: true });
  }

  let count = 0;
  let bytes = 0;
  const missing: number[] = [];
  for (const id of [...wanted].sort((a, b) => a - b)) {
    const file = path.join(outDir, `${id}.webp`);
    if (!existsSync(file)) {
      missing.push(id);
      continue;
    }
    count++;
    bytes += (await stat(file)).size;
  }
  return { size, count, bytes, missing };
}

/** Downloads the image archives of a game version (cached) and writes `img/monsters` and `img/items`. */
export async function writeImages(
  game: GameData,
  cacheDir: string,
  outDir: string,
  log: (msg: string) => void = () => {},
): Promise<{ monsters: ImageSetSummary; items: ImageSetSummary }> {
  const wanted = wantedImageIds(game);
  const result = {} as { monsters: ImageSetSummary; items: ImageSetSummary };
  for (const kind of ['monsters', 'items'] as const) {
    const { file, size } = IMAGE_ARCHIVES[kind];
    const archive = path.join(cacheDir, 'dofusdude', game.version, file);
    if (!existsSync(archive)) {
      log(`téléchargement ${file}`);
      await downloadFile(
        `${REPO}/releases/download/${encodeURIComponent(game.version)}/${file}`,
        archive,
      );
    }
    const dir = `img/${kind}`;
    const summary = await extractImages(archive, wanted[kind], path.join(outDir, dir), size);
    log(
      `images ${kind} : ${summary.count} (${(summary.bytes / 1e6).toFixed(1)} Mo), ${summary.missing.length} manquantes`,
    );
    result[kind] = { dir, ...summary };
  }
  return result;
}
