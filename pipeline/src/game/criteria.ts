/**
 * Drop criteria strings, e.g. `PL>69&PL<91&PO=21619`. The engine treats any criteria as
 * "conditional drop" (excluded by default). This table only adds readable labels.
 *
 * `confidence`:
 * - `data`: meaning confirmed by the game data itself (e.g. ST ids in server_game_types.json);
 * - `inferred`: deduced from how values look (ids, levels); not confirmed by Ankama.
 * Codes not listed are shown as "Condition inconnue".
 */
export type CriterionCategory = 'level' | 'item' | 'quest' | 'job' | 'server' | 'unknown';

interface CriterionInfo {
  label: string;
  category: CriterionCategory;
  confidence: 'data' | 'inferred';
}

export const CRITERIA: Readonly<Record<string, CriterionInfo>> = {
  ST: { label: 'Type de combat ou de serveur', category: 'server', confidence: 'data' },
  PL: { label: 'Niveau du personnage', category: 'level', confidence: 'inferred' },
  PO: { label: 'Objet possédé', category: 'item', confidence: 'inferred' },
  Qa: { label: 'Condition de quête', category: 'quest', confidence: 'inferred' },
  Qf: { label: 'Condition de quête', category: 'quest', confidence: 'inferred' },
  Qo: { label: 'Condition de quête', category: 'quest', confidence: 'inferred' },
  Qs: { label: 'Condition de quête', category: 'quest', confidence: 'inferred' },
  Pj: { label: 'Condition de métier', category: 'job', confidence: 'inferred' },
};

export interface CriterionToken {
  code: string;
  operator: string;
  value: string;
  info: CriterionInfo;
}

const TOKEN = /([A-Za-z]{2})([<>=!~])([^&|()]*)/g;

export function parseCriteria(criteria: string | null): CriterionToken[] {
  if (!criteria) return [];
  return [...criteria.matchAll(TOKEN)].map(([, code = '', operator = '', value = '']) => ({
    code,
    operator,
    value,
    info: CRITERIA[code] ?? {
      label: 'Condition inconnue',
      category: 'unknown',
      confidence: 'inferred',
    },
  }));
}
