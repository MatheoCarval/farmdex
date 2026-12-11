import { appendFile, readFile } from 'node:fs/promises';
import path from 'node:path';
import { parseArgs } from 'node:util';
import {
  checkReadings,
  createPriceBook,
  DEFAULT_DROP_PARAMS,
  DROP_MODELS,
  fitDropParams,
  type DropModelId,
} from '@farmdex/engine';
import { SERVERS, ServerIdSchema, type ServerId } from '@farmdex/schema';
import { parseReadingsCsv, resolveReadings } from './analysis/calibration.ts';
import {
  coherenceReport,
  DEFAULT_COHERENCE_OPTIONS,
  samplesFromObservations,
} from './analysis/coherence.ts';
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
  check           Contrôle de cohérence du moteur sur les vraies données (1er serveur de --servers)
  calibrate       Compare les relevés de drop en jeu aux modèles et ajuste dofus3-v1 (--file)

Options :
  --servers 295,351   Serveurs (par défaut : les 13)
  --limit N           Limite le nombre d'objets collectés (tests)
  --force             Renormalise même si la version n'a pas changé
  --file chemin       Fichier pour import-manual ou calibrate
                      (calibrate : calibration/drop-readings.csv par défaut)
  --pp N              check : prospection du personnage (100 par défaut)
  --model nom         check : linear-legacy (par défaut) ou dofus3-v1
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

const kamas = (x: number) => Math.round(x).toLocaleString('fr-FR');
const percent = (x: number) => `${(x * 100).toFixed(0)} %`;

async function commandCheck(servers: ServerId[], pp: number, model: DropModelId): Promise<void> {
  const game = await loadGameData(paths.data);
  const server = servers[0]!;
  const since = new Date(Date.now() - PRICE_EXPORT_WINDOW_DAYS * 86_400_000).toISOString();
  const store = new PriceStore(dbFile());
  let observations;
  try {
    observations = store.observationsForServer(server, since);
  } finally {
    store.close();
  }
  const prices = createPriceBook(samplesFromObservations(observations), {
    now: Date.now(),
    mode: 'median',
  });
  const report = coherenceReport(game, prices, { ...DEFAULT_COHERENCE_OPTIONS, pp, model });
  console.log(
    `\nCohérence — ${serverName(server)}, ${game.version}, modèle ${model}, ${pp} PP, prix médian\n`,
  );
  console.log('Valeur par monstre tué, par tranche de niveau (monstres courants) :');
  for (const b of report.bands) {
    console.log(
      `  ${b.label.padEnd(8)} ${String(b.monsters).padStart(4)} monstres  moyenne ${kamas(b.mean).padStart(7)}  médiane ${kamas(b.median).padStart(7)}  moyenne avec conditions inconnues ${kamas(b.meanWithUnknown).padStart(7)}`,
    );
  }
  if (report.aboveBands.length > 0) {
    console.log(`  Hors tranches (niveau > 250) : ${report.aboveBands.join(', ')}`);
  }
  console.log('\nMonstres de référence :');
  for (const m of report.monsters) {
    console.log(`  ${m.name} (niveau moyen ${m.level}) : ${kamas(m.value)} kamas par monstre`);
    for (const d of m.top) console.log(`      ${d.name} : ${kamas(d.value)} (${percent(d.share)})`);
  }
  console.log(
    `\n${report.zones.length} meilleures zones ouvertes par combat (personnage niveau 200) :`,
  );
  for (const z of report.zones) {
    console.log(
      `  ${kamas(z.perFight).padStart(8)} /combat  ${kamas(z.perMonster).padStart(7)} /monstre  confiance ${z.confidence === null ? '—' : percent(z.confidence)}  ${z.names}`,
    );
  }
}

async function commandCalibrate(file: string | undefined): Promise<void> {
  const csv = file ?? path.join(paths.root, 'calibration', 'drop-readings.csv');
  const game = await loadGameData(paths.data);
  const { readings, errors } = resolveReadings(parseReadingsCsv(await readFile(csv, 'utf8')), game);
  for (const e of errors) warn(e);
  if (readings.length === 0) {
    log(`aucun relevé exploitable dans ${path.relative(paths.root, csv)}`);
    return;
  }
  const legacy = checkReadings(readings, DEFAULT_DROP_PARAMS).value;
  const v1 = checkReadings(readings, { ...DEFAULT_DROP_PARAMS, model: 'dofus3-v1' }).value;
  const fit = fitDropParams(readings, DEFAULT_DROP_PARAMS).value;
  const fmt = (x: number) => x.toFixed(2).padStart(6);
  console.log('\n  affiché  legacy  v1 (défaut)  v1 (ajusté)  relevé');
  readings.forEach((r, i) => {
    console.log(
      `  ${fmt(r.shownPercent)}  ${fmt(legacy.rows[i]!.predicted)}  ${fmt(v1.rows[i]!.predicted)}       ${fmt(fit.report.rows[i]!.predicted)}       ${r.label}`,
    );
  });
  const line = (name: string, r: typeof legacy) =>
    `  ${name.padEnd(22)} ${r.within}/${r.rows.length} à ±1 point, écart max ${r.maxError.toFixed(2)}${r.passed ? ' — critère atteint' : ''}`;
  console.log(`\n${line('linear-legacy', legacy)}\n${line('dofus3-v1 (défaut)', v1)}`);
  console.log(
    `${line(`dofus3-v1 ajusté`, fit.report)}\n  → d0 = ${fit.params.d0}, d1 = ${fit.params.d1}, poids des bonus = ${fit.params.bonusWeight}`,
  );
  if (!fit.gapCovered) {
    console.log('  Aucun relevé avec un écart de niveau : d0 et d1 ne peuvent pas être ajustés.');
  }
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
      pp: { type: 'string' },
      model: { type: 'string' },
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
    case 'check': {
      const model = (values.model ?? 'linear-legacy') as DropModelId;
      if (!DROP_MODELS.includes(model)) throw new Error(`modèle inconnu : ${model}`);
      return commandCheck(servers, values.pp ? Number(values.pp) : 100, model);
    }
    case 'calibrate':
      return commandCalibrate(values.file);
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
