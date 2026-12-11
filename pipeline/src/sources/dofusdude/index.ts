import { existsSync } from 'node:fs';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import type { GameData } from '@farmdex/schema';
import { USER_AGENT } from '../../config.ts';
import { downloadFile } from '../../util/http.ts';
import type { GameDataSource, GameVersion } from '../types.ts';
import { normalizeGameData, type NormalizeReport, type RawGameFiles } from './normalize.ts';
import { RAW_FILES, RELEASE_FILES } from './raw.ts';

const REPO = 'https://github.com/dofusdude/dofus3-main';

/** Resolves the latest release tag through the `releases/latest` redirect (no API quota). */
export async function latestDofusdudeVersion(
  fetchImpl: typeof fetch = fetch,
): Promise<GameVersion> {
  const res = await fetchImpl(`${REPO}/releases/latest`, {
    method: 'HEAD',
    redirect: 'manual',
    headers: { 'User-Agent': USER_AGENT },
  });
  const location = res.headers.get('location') ?? '';
  const tag = /\/releases\/tag\/([^/?#]+)$/.exec(location)?.[1];
  if (!tag) throw new Error(`Cannot resolve latest dofusdude release (status ${res.status})`);
  return decodeURIComponent(tag);
}

/** Downloads the release files into `<cacheDir>/dofusdude/<version>/`, skipping files already there. */
export async function downloadRelease(
  version: GameVersion,
  cacheDir: string,
  log: (msg: string) => void = () => {},
): Promise<string> {
  const dir = path.join(cacheDir, 'dofusdude', version);
  for (const file of RELEASE_FILES) {
    const dest = path.join(dir, file);
    if (existsSync(dest)) continue;
    log(`téléchargement ${file}`);
    await downloadFile(`${REPO}/releases/download/${encodeURIComponent(version)}/${file}`, dest);
  }
  return dir;
}

/** Reads the raw release files from a directory (a cached release or a fixture folder). */
export async function readRawFiles(dir: string): Promise<RawGameFiles> {
  const readJson = async (file: string) => JSON.parse(await readFile(path.join(dir, file), 'utf8'));
  const entries = await Promise.all(
    Object.entries(RAW_FILES).map(async ([key, { file }]) => [key, await readJson(file)] as const),
  );
  return { ...Object.fromEntries(entries), fr: await readJson('fr.json') } as RawGameFiles;
}

export function createDofusdudeSource(
  cacheDir: string,
  log?: (msg: string) => void,
): GameDataSource<{ data: GameData; report: NormalizeReport }> {
  return {
    id: 'dofusdude',
    latestVersion: () => latestDofusdudeVersion(),
    async load(version) {
      const dir = await downloadRelease(version, cacheDir, log);
      return normalizeGameData(await readRawFiles(dir), version, new Date().toISOString());
    },
  };
}
