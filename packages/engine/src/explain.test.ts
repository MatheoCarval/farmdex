import { TraceStepSchema } from '@farmdex/schema';
import { describe, expect, it } from 'vitest';
import { explained, hypothesesOf, step } from './index.ts';

describe('explained / step', () => {
  it('produces traces that satisfy the shared schema', () => {
    const s = step('PP effective', { pp: 200, niveauPerso: 120, niveauMonstre: 100 }, 160, {
      formula: '100 + (PP − 100) × m(Δ)',
      hypotheses: ['H-DROP-01', 'H-DROP-05'],
    });
    const result = explained(160, [s]);
    expect(result.value).toBe(160);
    expect(TraceStepSchema.safeParse(result.trace[0]).success).toBe(true);
  });

  it('collects hypotheses from nested steps without duplicates', () => {
    const trace = [
      step('a', {}, 1, { hypotheses: ['H-DROP-02'] }),
      step('b', {}, 2, {
        hypotheses: ['H-DROP-01'],
        children: [step('c', {}, 3, { hypotheses: ['H-DROP-02', 'H-ZONE-01'] })],
      }),
    ];
    expect(hypothesesOf(trace)).toEqual(['H-DROP-01', 'H-DROP-02', 'H-ZONE-01']);
  });
});
