import type { Explained, TraceStep } from '@farmdex/schema';
import { explained, step } from './explain.ts';
import { DEFAULT_DROP_PARAMS, type DropBonuses, type DropParams } from './params.ts';

export interface DropInput {
  /** Base rate of the drop for the monster's grade, in percent. */
  baseRatePercent: number;
  /** `disableDropModificator` (H-DROP-04): neither prospection nor bonuses apply. */
  fixedRate: boolean;
  pp: number;
  /** Level compared with the monster's: the character's or the team's highest (H-DROP-05). */
  referenceLevel: number;
  monsterLevel: number;
  bonuses: DropBonuses;
}

/** m(Δ) of `dofus3-v1` (H-DROP-01): 1 up to d0, 0 from d1, linear in between. */
export function levelGapFactor(gap: number, d0: number, d1: number): number {
  if (gap <= d0) return 1;
  if (gap >= d1) return 0;
  return 1 - (gap - d0) / (d1 - d0);
}

function bonusProduct(b: DropBonuses): number {
  return (1 + b.starsPercent / 100) * (1 + b.challengePercent / 100) * (1 + b.otherPercent / 100);
}

const clamp01 = (x: number) => Math.min(1, Math.max(0, x));

/** Drop chance (0 to 1) of one roll, without trace: for bulk calculations. */
export function dropChanceValue(
  input: DropInput,
  params: DropParams = DEFAULT_DROP_PARAMS,
): number {
  const base = input.baseRatePercent / 100;
  if (input.fixedRate) return clamp01(base);
  const pp = Math.max(0, input.pp);
  if (params.model === 'linear-legacy') {
    return clamp01(base * (pp / 100) * bonusProduct(input.bonuses));
  }
  const gap = Math.max(0, input.referenceLevel - input.monsterLevel);
  const m = levelGapFactor(gap, params.d0, params.d1);
  let ppEff = 100 + (pp - 100) * m;
  if (params.ppCap !== null) ppEff = Math.min(ppEff, params.ppCap);
  const bonus = 1 + params.bonusWeight * (bonusProduct(input.bonuses) - 1);
  return clamp01(base * (Math.max(0, ppEff) / 100) * bonus);
}

/** Drop chance of one roll, with the steps that produce it. */
export function dropChance(
  input: DropInput,
  params: DropParams = DEFAULT_DROP_PARAMS,
): Explained<number> {
  const value = dropChanceValue(input, params);
  const trace: TraceStep[] = [];
  const b = input.bonuses;

  if (input.fixedRate) {
    trace.push(
      step('Taux fixe', { tauxDeBase: input.baseRatePercent }, value, {
        formula: 'chance = taux de base (ni PP, ni bonus)',
        hypotheses: ['H-DROP-04'],
      }),
    );
    return explained(value, trace);
  }

  const bonusInputs = {
    étoiles: b.starsPercent,
    challenges: b.challengePercent,
    autres: b.otherPercent,
  };

  if (params.model === 'linear-legacy') {
    trace.push(
      step(
        'Modèle linear-legacy (formule d’avant 2022)',
        { tauxDeBase: input.baseRatePercent, pp: input.pp, ...bonusInputs },
        value,
        {
          formula:
            'min(1, taux de base × PP/100 × (1 + étoiles) × (1 + challenges) × (1 + autres))',
        },
      ),
    );
    return explained(value, trace);
  }

  const gap = Math.max(0, input.referenceLevel - input.monsterLevel);
  const m = levelGapFactor(gap, params.d0, params.d1);
  const ppRaw = 100 + (Math.max(0, input.pp) - 100) * m;
  const ppEff = params.ppCap === null ? ppRaw : Math.min(ppRaw, params.ppCap);
  const bonus = 1 + params.bonusWeight * (bonusProduct(b) - 1);
  trace.push(
    step(
      'Écart de niveau',
      {
        niveauDeRéférence: input.referenceLevel,
        niveauDuMonstre: input.monsterLevel,
        référence: params.levelReference === 'team-max' ? 'plus haut de l’équipe' : 'personnage',
      },
      gap,
      { formula: 'Δ = max(0, niveau de référence − niveau du monstre)', hypotheses: ['H-DROP-05'] },
    ),
    step('Effet de la PP selon l’écart', { delta: gap, d0: params.d0, d1: params.d1 }, m, {
      formula: 'm(Δ) = 1 si Δ ≤ d0 ; 0 si Δ ≥ d1 ; linéaire entre les deux',
      hypotheses: ['H-DROP-01'],
    }),
    step('PP effective', { pp: input.pp, m, plafond: params.ppCap }, ppEff, {
      formula: 'min(plafond, 100 + (PP − 100) × m(Δ))',
      hypotheses: ['H-DROP-06'],
    }),
    step('Bonus', { ...bonusInputs, poids: params.bonusWeight }, bonus, {
      formula: '1 + poids × [(1 + étoiles)(1 + challenges)(1 + autres) − 1]',
      hypotheses: ['H-DROP-02'],
    }),
    step(
      'Chance de drop (dofus3-v1)',
      { tauxDeBase: input.baseRatePercent, ppEffective: ppEff, bonus },
      value,
      { formula: 'min(1, taux de base × PP effective/100 × bonus)' },
    ),
  );
  return explained(value, trace);
}
