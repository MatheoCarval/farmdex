import type { PlaceKind } from '@farmdex/schema';

/**
 * Place classification from area and super-area ids (game data 3.8.4.8, names checked in fr.json).
 * Ids are stable across versions; unknown ids are reported by the normalizer.
 */

/** Area id → kind, overriding the super-area rule. */
export const AREA_KINDS: Readonly<Record<number, PlaceKind>> = {
  15: 'seasonal', // Foire du Trool
  42: 'seasonal', // Île de Nowel
  52: 'seasonal', // Convention
  71: 'seasonal', // Île de Pwâk
  97: 'expedition', // Expéditions
  56: 'technical', // Zone privée
  58: 'technical', // Havres-Sacs
  66: 'technical', // Mode tactique
  91: 'technical', // Tour des enclos
};

/** Super-area id → kind. Ids absent from this table and from KNOWN_OPEN_SUPER_AREAS are reported. */
export const SUPER_AREA_KINDS: Readonly<Record<number, PlaceKind>> = {
  4: 'seasonal', // Convention
  5: 'dimension', // Ingloriom (Enutrosor, Srambad, Xélorium, Ecaflipus, Osavora…)
  6: 'dimension', // Plan Astral
  7: 'dimension', // Plan Éthéré
  8: 'dimension', // Externam
  9: 'dimension', // Plan Matériel (Dimension Obscure, Gelaxième, Cavaliers, Abyssale…)
  10: 'temporis', // Temporis
  12: 'raid', // Raids
};

export const KNOWN_OPEN_SUPER_AREAS: ReadonlySet<number> = new Set([
  0, // Monde des Douze
  3, // Zone de départ (Incarnam)
]);

export function isKnownSuperArea(superAreaId: number): boolean {
  return superAreaId in SUPER_AREA_KINDS || KNOWN_OPEN_SUPER_AREAS.has(superAreaId);
}

/**
 * Precedence: technical > area rule (expedition, seasonal) > dungeon > super-area rule > open.
 * Expedition and seasonal dungeons keep their `dungeonId`, so run calculations still find them.
 */
export function classifySubArea(
  subArea: { dungeonId: number | null },
  area: { id: number; superAreaId: number },
): PlaceKind {
  const areaKind = AREA_KINDS[area.id];
  if (areaKind) return areaKind;
  if (subArea.dungeonId !== null) return 'dungeon';
  return SUPER_AREA_KINDS[area.superAreaId] ?? 'open';
}

/** Key shared by sub-areas whose monster lists are identical (order-insensitive). */
export function monsterSetKey(monsterIds: readonly number[]): string {
  return [...new Set(monsterIds)].sort((a, b) => a - b).join('-');
}
