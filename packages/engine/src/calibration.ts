import type { Explained } from '@farmdex/schema';
import { dropChanceValue } from './drop.ts';
import { explained, step } from './explain.ts';
import type { DropBonuses, DropParams } from './params.ts';

/** One drop percentage read in game (right click on a monster), with what produced it. */
export interface DropReading {
  label: string;
  baseRatePercent: number;
  fixedRate: boolean;
  pp: number;
  characterLevel: number;
  monsterLevel: number;
  bonuses: DropBonuses;
  shownPercent: number;
}

export interface ReadingCheck {
  label: string;
  shown: number;
  predicted: number;
  /** predicted − shown, in percentage points. */
  error: number;
}

export interface CalibrationReport {
  model: DropParams['model'];
  rows: ReadingCheck[];
  maxError: number;
  meanAbsError: number;
  /** Readings within the tolerance. */
  within: number;
  /** Phase 2 criterion: at least 5 readings, all within the tolerance. */
  passed: boolean;
}

export const CALIBRATION_TOLERANCE = 1;
export const CALIBRATION_MIN_READINGS = 5;

function predict(r: DropReading, params: DropParams): number {
  return (
    100 *
    dropChanceValue(
      {
        baseRatePercent: r.baseRatePercent,
        fixedRate: r.fixedRate,
        pp: r.pp,
        referenceLevel: r.characterLevel,
        monsterLevel: r.monsterLevel,
        bonuses: r.bonuses,
      },
      params,
    )
  );
}

function report(
  readings: readonly DropReading[],
  params: DropParams,
  tolerance: number,
): CalibrationReport {
  const rows = readings.map((r) => {
    const predicted = predict(r, params);
    return { label: r.label, shown: r.shownPercent, predicted, error: predicted - r.shownPercent };
  });
  const abs = rows.map((r) => Math.abs(r.error));
  const within = abs.filter((e) => e <= tolerance).length;
  return {
    model: params.model,
    rows,
    maxError: abs.length > 0 ? Math.max(...abs) : 0,
    meanAbsError: abs.length > 0 ? abs.reduce((s, e) => s + e, 0) / abs.length : 0,
    within,
    passed: rows.length >= CALIBRATION_MIN_READINGS && within === rows.length,
  };
}

/** How well a drop model reproduces the in-game readings. */
export function checkReadings(
  readings: readonly DropReading[],
  params: DropParams,
  tolerance = CALIBRATION_TOLERANCE,
): Explained<CalibrationReport> {
  const value = report(readings, params, tolerance);
  return explained(value, [
    ...value.rows.map((r) =>
      step(r.label, { affiché: r.shown, prédit: r.predicted }, r.error, {
        formula: 'prédit − affiché (points de %)',
      }),
    ),
    step(
      `Relevés reproduits à ±${tolerance} point`,
      { relevés: value.rows.length, minimum: CALIBRATION_MIN_READINGS, écartMax: value.maxError },
      value.within,
    ),
  ]);
}

/**
 * Fits the `dofus3-v1` parameters to the readings by grid search: d0 in 0…100, d1 in d0+1…201
 * (H-DROP-01) and, when a reading has bonuses, the bonus weight in 0…1.5 (H-DROP-02).
 * Minimizes the sum of squared errors; ties go to the values closest to `base`.
 */
export function fitDropParams(
  readings: readonly DropReading[],
  base: DropParams,
  tolerance = CALIBRATION_TOLERANCE,
): Explained<{ params: DropParams; report: CalibrationReport; gapCovered: boolean }> {
  const start: DropParams = { ...base, model: 'dofus3-v1' };
  const hasBonuses = readings.some(
    (r) => r.bonuses.starsPercent || r.bonuses.challengePercent || r.bonuses.otherPercent,
  );
  const gapCovered = readings.some((r) => r.characterLevel > r.monsterLevel && !r.fixedRate);
  const weights = hasBonuses ? Array.from({ length: 31 }, (_, i) => i * 0.05) : [base.bonusWeight];

  let best = start;
  let bestScore = [Number.POSITIVE_INFINITY, Number.POSITIVE_INFINITY];
  const consider = (candidate: DropParams) => {
    let sse = 0;
    for (const r of readings) sse += (predict(r, candidate) - r.shownPercent) ** 2;
    const distance =
      Math.abs(candidate.d0 - base.d0) +
      Math.abs(candidate.d1 - base.d1) +
      Math.abs(candidate.bonusWeight - base.bonusWeight) * 100;
    const score = [Math.round(sse * 1e9) / 1e9, distance];
    if (score[0]! < bestScore[0]! || (score[0] === bestScore[0] && score[1]! < bestScore[1]!)) {
      best = candidate;
      bestScore = score;
    }
  };
  if (gapCovered) {
    for (const bonusWeight of weights) {
      for (let d0 = 0; d0 <= 100; d0++) {
        for (let d1 = d0 + 1; d1 <= 201; d1++) consider({ ...start, d0, d1, bonusWeight });
      }
    }
  } else {
    for (const bonusWeight of weights) consider({ ...start, bonusWeight });
  }

  const result = report(readings, best, tolerance);
  return explained({ params: best, report: result, gapCovered }, [
    step(
      'Ajustement de dofus3-v1',
      {
        relevés: readings.length,
        écartDeNiveauCouvert: gapCovered,
        bonusAjustés: hasBonuses,
        d0: best.d0,
        d1: best.d1,
        poidsDesBonus: best.bonusWeight,
      },
      result.maxError,
      {
        formula: 'grille d0 × d1 (× poids), minimise Σ (prédit − affiché)²',
        hypotheses: ['H-DROP-01', 'H-DROP-02'],
      },
    ),
    ...checkReadings(readings, best, tolerance).trace,
  ]);
}
