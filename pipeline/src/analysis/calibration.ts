import { NO_BONUSES, type DropReading } from '@farmdex/engine';
import type { GameData, Monster } from '@farmdex/schema';

/**
 * Drop readings typed by the player (calibration protocol, docs/research/formule-drop.md §5).
 * CSV with a header; `,` or `;` as separator; monster and item by id or exact French name.
 */
export const READING_COLUMNS = [
  'date',
  'monstre',
  'niveau_monstre',
  'objet',
  'pp',
  'niveau_perso',
  'pourcentage_affiche',
  'etoiles',
  'challenge',
  'autres',
  'note',
] as const;
type Column = (typeof READING_COLUMNS)[number];
export type ReadingRow = Record<Column, string>;

const REQUIRED: Column[] = [
  'monstre',
  'niveau_monstre',
  'objet',
  'pp',
  'niveau_perso',
  'pourcentage_affiche',
];

export function parseReadingsCsv(text: string): ReadingRow[] {
  const lines = text
    .replace(/^\uFEFF/, '')
    .split(/\r?\n/)
    .filter((l) => l.trim() !== '' && !l.trim().startsWith('#'));
  if (lines.length === 0) return [];
  const separator = lines[0]!.includes(';') ? ';' : ',';
  const header = lines[0]!.split(separator).map((h) => h.trim().toLowerCase());
  for (const col of REQUIRED) {
    if (!header.includes(col)) throw new Error(`colonne manquante : ${col}`);
  }
  return lines.slice(1).map((line) => {
    const cells = line.split(separator).map((c) => c.trim());
    const row = Object.fromEntries(READING_COLUMNS.map((c) => [c, ''])) as ReadingRow;
    header.forEach((h, i) => {
      if ((READING_COLUMNS as readonly string[]).includes(h)) row[h as Column] = cells[i] ?? '';
    });
    return row;
  });
}

/** French decimal comma accepted; empty = 0 for the optional bonus columns. */
const num = (value: string) => Number(value.replace(',', '.').replace('%', '').trim() || '0');

const sameName = (a: string, b: string) =>
  a.localeCompare(b, 'fr', { sensitivity: 'accent' }) === 0;

export function resolveReadings(
  rows: readonly ReadingRow[],
  game: GameData,
): { readings: DropReading[]; errors: string[] } {
  const readings: DropReading[] = [];
  const errors: string[] = [];
  const items = new Map(game.items.map((i) => [i.id, i]));

  rows.forEach((row, index) => {
    const line = `ligne ${index + 2}`;
    const level = num(row.niveau_monstre);
    const candidates: Monster[] = /^\d+$/.test(row.monstre)
      ? game.monsters.filter((m) => m.id === Number(row.monstre))
      : game.monsters.filter((m) => sameName(m.name, row.monstre));
    const matches = candidates.filter((m) => m.grades.some((g) => g.level === level));
    if (matches.length !== 1) {
      errors.push(
        candidates.length === 0
          ? `${line} : monstre « ${row.monstre} » introuvable`
          : matches.length === 0
            ? `${line} : aucun grade de « ${row.monstre} » au niveau ${level} (niveaux : ${candidates
                .flatMap((m) => m.grades.map((g) => g.level))
                .join(', ')})`
            : `${line} : plusieurs monstres « ${row.monstre} » au niveau ${level}, utilise l'id`,
      );
      return;
    }
    const monster = matches[0]!;
    const gradeIndex = monster.grades.findIndex((g) => g.level === level);
    const drop = monster.drops.find((d) =>
      /^\d+$/.test(row.objet)
        ? d.itemId === Number(row.objet)
        : sameName(items.get(d.itemId)?.name ?? '', row.objet),
    );
    if (!drop) {
      errors.push(`${line} : « ${row.objet} » n'est pas un drop de ${monster.name}`);
      return;
    }
    readings.push({
      label: `${monster.name} niv. ${level} — ${items.get(drop.itemId)?.name ?? drop.itemId} (PP ${row.pp}, perso niv. ${row.niveau_perso})`,
      baseRatePercent: drop.ratesByGrade[Math.min(gradeIndex, drop.ratesByGrade.length - 1)]!,
      fixedRate: drop.fixedRate,
      pp: num(row.pp),
      characterLevel: num(row.niveau_perso),
      monsterLevel: level,
      bonuses: {
        ...NO_BONUSES,
        starsPercent: num(row.etoiles),
        challengePercent: num(row.challenge),
        otherPercent: num(row.autres),
      },
      shownPercent: num(row.pourcentage_affiche),
    });
  });
  return { readings, errors };
}
