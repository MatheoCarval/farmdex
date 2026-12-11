import { appendFile, readFile } from 'node:fs/promises';
import path from 'node:path';
import { parseArgs } from 'node:util';
import { SERVERS, ServerIdSchema, type ServerId } from '@farmdex/schema';
import { collectPrices, itemsToCollect } from './collect.ts';
import { paths, PRICE_EXPORT_WINDOW_DAYS } from './config.ts';
import { PriceStore } from './db/store.ts';
import { writeBundles } from './export/bundles.ts';
import { currentGameVersion, loadGameData, saveGameData } from './game/store.ts';
import { writeImages } from './images.ts';
import { createDofusdudeSource } from './sources/dofusdude/index.ts';
import { parseManualPrices } from './sources/manual/index.ts';
import { createPriceSources } from './sources/registry.ts';

const USAGE = `Usage : node src/cli.ts <commande> [options]

Commandes :
  game            Télécharge la dernière version dofusdude (si nouvelle) et normalise les données de jeu
  prices          Collecte les prix des sources activées
  import-manual   Importe un fichier de prix saisis à la main (--file)
  export          Écrit les paquets du site, les images (WebP) et le manifeste dans out/
  all             game, puis prices, puis export

Options :
  --servers 295,351   Serveurs (par défaut : les 13)
  --limit N           Limite le nombre d'objets collectés (tests)
  --force             Renormalise même si la version n'a pas changé
  --file chemin       Fichier pour import-manual
  --no-images         export sans les images`;

const log = (msg: string) => console.log(`[${new Date().toISOString().slice(11, 19)}] ${msg}`);
const dbFile = () => path.join(paths.data, 'farmdex.db');

function parseServers(value: string | undefined): ServerId[] {
  if (!value) return SERVERS.map((s) => s.id);
  return value.split(',').map((s) => ServerIdSchema.parse(Number(s.trim())));
}

async function commandGame(force: boolean): Promise<void> {
  const source = createDofusdudeSource(paths.cache, log);
  const latest = await source.latestVersion();
  const current = await currentGameVersion(paths.data);
  if (latest === current && !force) {
    log(`données de jeu à jour (${current})`);
    return;
  }
  log(`version du jeu : ${latest} (actuelle : ${current ?? 'aucune'})`);
  const { data, report } = await source.load(latest);
  const file = await saveGameData(paths.data, data);
  log(`normalisé → ${path.relative(paths.root, file)} ${JSON.stringify(report.counts)}`);
  if (report.unknownSuperAreas.length > 0) {
    warn(`super-zones inconnues (classées « open ») : ${report.unknownSuperAreas.join(', ')}`);
  }
  if (report.missingTranslations > 0) log(`textes manquants : ${report.missingTranslations}`);
}

async function commandPrices(servers: ServerId[], limit: number | undefined): Promise<void> {
  const game = await loadGameData(paths.data);
  const itemIds = itemsToCollect(game).slice(0, limit);
  log(`${itemIds.length} objets × ${servers.length} serveurs`);
  const store = new PriceStore(dbFile());
  try {
    const report = await collectPrices(store, createPriceSources(), servers, itemIds, log);
    await summary([
      `### Prix (${itemIds.length} objets suivis)`,
      '',
      '| Source | Serveur | État | Couverture | Nouveaux relevés |',
      '|---|---|---|---|---|',
      ...report.map(
        (h) =>
          `| ${h.source} | ${serverName(h.server)} | ${h.status} | ${h.covered}/${h.requested} | ${h.newObservations} |`,
      ),
    ]);
    for (const h of report.filter((r) => r.status !== 'ok')) {
      warn(`${h.source} serveur ${h.server} : ${h.status} — ${h.message ?? ''}`);
    }
    if (report.length > 0 && report.every((r) => r.status === 'down')) {
      throw new Error('Toutes les collectes de prix ont échoué.');
    }
  } finally {
    store.close();
  }
}

async function commandImportManual(file: string | undefined): Promise<void> {
  if (!file) throw new Error('--file est requis');
  const observations = parseManualPrices(JSON.parse(await readFile(file, 'utf8')));
  const store = new PriceStore(dbFile());
  try {
    const added = store.insertObservations(observations, new Date().toISOString());
    log(`${added} relevés manuels ajoutés (${observations.length} dans le fichier)`);
  } finally {
    store.close();
  }
}

async function commandExport(servers: ServerId[], noImages: boolean): Promise<void> {
  const game = await loadGameData(paths.data);
  const since = new Date(Date.now() - PRICE_EXPORT_WINDOW_DAYS * 86_400_000).toISOString();
  const store = new PriceStore(dbFile());
  let prices;
  try {
    prices = servers.map((server) => ({
      server,
      observations: store.observationsForServer(server, since),
    }));
  } finally {
    store.close();
  }
  const images = noImages ? undefined : await writeImages(game, paths.cache, paths.out, log);
  const manifest = await writeBundles(paths.out, game, prices, undefined, images);
  const total = manifest.files.reduce((n, f) => n + f.bytes, 0);
  log(
    `export ${manifest.gameVersion} : ${manifest.files.length} fichiers, ${(total / 1e6).toFixed(2)} Mo`,
  );
  for (const f of manifest.files) log(`  ${f.path} ${(f.bytes / 1e3).toFixed(0)} ko`);
  await summary([
    `### Export ${manifest.gameVersion} — ${(total / 1e6).toFixed(2)} Mo compressés`,
    '',
    ...(manifest.images
      ? [
          `Images : ${manifest.images.monsters.count} monstres, ${manifest.images.items.count} objets ` +
            `(${((manifest.images.monsters.bytes + manifest.images.items.bytes) / 1e6).toFixed(1)} Mo), ` +
            `${manifest.images.monsters.missing.length + manifest.images.items.missing.length} manquantes.`,
          '',
        ]
      : []),
    '| Serveur | Relevés (180 j) | Objets cotés | Dernier relevé |',
    '|---|---|---|---|',
    ...manifest.prices.map(
      (p) =>
        `| ${serverName(p.server)} | ${p.observations} | ${p.items} | ${p.latestObservedAt ?? '—'} |`,
    ),
  ]);
}

function serverName(id: ServerId | null): string {
  return SERVERS.find((s) => s.id === id)?.name ?? String(id);
}

/** Appends Markdown to the GitHub Actions job summary (no-op elsewhere). */
async function summary(lines: string[]): Promise<void> {
  const file = process.env.GITHUB_STEP_SUMMARY;
  if (file) await appendFile(file, `${lines.join('\n')}\n\n`);
}

function warn(msg: string): void {
  // Shows as an annotation in GitHub Actions, plain text elsewhere.
  console.warn(process.env.GITHUB_ACTIONS ? `::warning::${msg}` : `ATTENTION : ${msg}`);
}

async function main(): Promise<void> {
  const { positionals, values } = parseArgs({
    allowPositionals: true,
    options: {
      servers: { type: 'string' },
      limit: { type: 'string' },
      force: { type: 'boolean', default: false },
      file: { type: 'string' },
      'no-images': { type: 'boolean', default: false },
      help: { type: 'boolean', short: 'h', default: false },
    },
  });
  const command = positionals[0];
  const servers = parseServers(values.servers);
  const limit = values.limit ? Number(values.limit) : undefined;

  switch (command) {
    case 'game':
      return commandGame(values.force);
    case 'prices':
      return commandPrices(servers, limit);
    case 'import-manual':
      return commandImportManual(values.file);
    case 'export':
      return commandExport(servers, values['no-images']);
    case 'all':
      await commandGame(values.force);
      await commandPrices(servers, limit);
      return commandExport(servers, values['no-images']);
    default:
      console.log(USAGE);
      if (!values.help) process.exitCode = 1;
  }
}

main().catch((error: unknown) => {
  console.error(error instanceof Error ? (error.stack ?? error.message) : error);
  process.exitCode = 1;
});
