import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createPriceBook } from '@farmdex/engine';
import type { GameData } from '@farmdex/schema';
import { beforeAll, describe, expect, it } from 'vitest';
import { readRawFiles } from '../sources/dofusdude/index.ts';
import { normalizeGameData } from '../sources/dofusdude/normalize.ts';
import { parseHuzounetPrices } from '../sources/huzounet/index.ts';
import { parseReadingsCsv, resolveReadings } from './calibration.ts';
import {
  coherenceReport,
  DEFAULT_COHERENCE_OPTIONS,
  samplesFromObservations,
} from './coherence.ts';

const here = path.dirname(fileURLToPath(import.meta.url));
const DOFUSDUDE = path.join(here, '..', 'sources', 'dofusdude', '__fixtures__', '3.8.4.8');
const HUZOUNET = path.join(here, '..', 'sources', 'huzounet', '__fixtures__', 'prices-295.json');

let game: GameData;
beforeAll(async () => {
  game = normalizeGameData(
    await readRawFiles(DOFUSDUDE),
    '3.8.4.8',
    '2026-12-11T12:00:00.000Z',
  ).data;
});

describe('calibration readings', () => {
  const csv = [
    '# relevés de test',
    'date;monstre;niveau_monstre;objet;pp;niveau_perso;pourcentage_affiche;etoiles;challenge;autres;note',
    '2026-12-12;Drakoalak;94;Peau de Drakoalak;150;94;55,5;;;;',
    '2026-12-12;763;90;8054;100;94;37 %;20;;;',
    '2026-12-12;Drakoalak;95;Peau de Drakoalak;100;94;37;;;;',
    '2026-12-12;Inconnu;10;X;100;10;1;;;;',
    '2026-12-12;drakoalak;94;Laine de Bouftou;100;94;1;;;;',
  ].join('\r\n');

  it('parses a French CSV (semicolons, decimal commas, comments)', () => {
    const rows = parseReadingsCsv(`\uFEFF${csv}`);
    expect(rows).toHaveLength(5);
    expect(rows[0]).toMatchObject({ monstre: 'Drakoalak', pourcentage_affiche: '55,5' });
  });

  it('rejects a file without a required column', () => {
    expect(() => parseReadingsCsv('monstre,objet\nDrakoalak,8054')).toThrow(/niveau_monstre/);
  });

  it('resolves monsters, grades and drops from the game data', () => {
    const { readings, errors } = resolveReadings(parseReadingsCsv(csv), game);
    expect(readings).toHaveLength(2);
    expect(readings[0]).toMatchObject({
      baseRatePercent: 37,
      fixedRate: false,
      pp: 150,
      characterLevel: 94,
      monsterLevel: 94,
      shownPercent: 55.5,
    });
    expect(readings[1]!.bonuses.starsPercent).toBe(20);
    expect(readings[1]!.shownPercent).toBe(37);
    expect(errors).toHaveLength(3);
    expect(errors[0]).toMatch(
      /ligne 4 : aucun grade de « Drakoalak » au niveau 95 \(niveaux : 90, 92/,
    );
    expect(errors[1]).toMatch(/ligne 5 : monstre « Inconnu » introuvable/);
    expect(errors[2]).toMatch(/« Laine de Bouftou » n'est pas un drop de Drakoalak/);
  });
});

describe('coherenceReport', () => {
  it('values the reference monsters with real prices', () => {
    const { observations } = parseHuzounetPrices(
      JSON.parse(readFileSync(HUZOUNET, 'utf8')) as unknown,
      295,
    );
    const prices = createPriceBook(samplesFromObservations(observations), {
      now: Date.UTC(2026, 11, 11, 12),
      mode: 'median',
    });
    const report = coherenceReport(game, prices, DEFAULT_COHERENCE_OPTIONS);
    const drako = report.monsters.find((m) => m.id === 763);
    expect(drako?.top[0]?.name).toBe('Peau de Drakoalak');
    // 37 % × median price of the two Peau readings (3 429 and 3 985, weighted by age).
    expect(drako!.value).toBeGreaterThan(0.37 * 3429);
    expect(drako!.value).toBeLessThan(0.37 * 3985 + 0.0612 * 1000);
    expect(report.bands.reduce((s, b) => s + b.monsters, 0)).toBeGreaterThan(0);
    expect(report.aboveBands).toEqual([]);
  });
});
