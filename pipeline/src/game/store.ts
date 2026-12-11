import { existsSync } from 'node:fs';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { gunzipSync, gzipSync } from 'node:zlib';
import { GameDataSchema, type GameData } from '@farmdex/schema';

/** Normalized game data lives in `<dataDir>/game/<version>.json.gz`; `current.json` points to the latest. */
export async function saveGameData(dataDir: string, data: GameData): Promise<string> {
  const dir = path.join(dataDir, 'game');
  await mkdir(dir, { recursive: true });
  const file = path.join(dir, `${data.version}.json.gz`);
  await writeFile(file, gzipSync(JSON.stringify(data), { level: 9 }));
  await writeFile(
    path.join(dir, 'current.json'),
    `${JSON.stringify({ version: data.version, extractedAt: data.extractedAt }, null, 2)}\n`,
  );
  return file;
}

export async function currentGameVersion(dataDir: string): Promise<string | null> {
  const file = path.join(dataDir, 'game', 'current.json');
  if (!existsSync(file)) return null;
  return (JSON.parse(await readFile(file, 'utf8')) as { version: string }).version;
}

export async function loadGameData(dataDir: string, version?: string): Promise<GameData> {
  const v = version ?? (await currentGameVersion(dataDir));
  if (!v) throw new Error('Aucune donnée de jeu : lancer d’abord `cli game`.');
  const raw = gunzipSync(await readFile(path.join(dataDir, 'game', `${v}.json.gz`)));
  return GameDataSchema.parse(JSON.parse(raw.toString('utf8')));
}
