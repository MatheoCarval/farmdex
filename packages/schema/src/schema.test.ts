import { describe, expect, it } from 'vitest';
import {
  DEFAULT_SERVER_ID,
  PriceObservationSchema,
  SERVERS,
  ServerIdSchema,
  TraceStepSchema,
  serverById,
} from './index.ts';

describe('servers', () => {
  it('lists the 13 Dofus 3 servers with unique ids', () => {
    expect(SERVERS).toHaveLength(13);
    expect(new Set(SERVERS.map((s) => s.id)).size).toBe(13);
  });

  it('defaults to Draconiros', () => {
    expect(serverById(DEFAULT_SERVER_ID).name).toBe('Draconiros');
  });

  it('rejects unknown server ids', () => {
    expect(ServerIdSchema.safeParse(295).success).toBe(true);
    expect(ServerIdSchema.safeParse(999).success).toBe(false);
  });
});

describe('PriceObservationSchema', () => {
  const valid = {
    source: 'manual',
    server: 295,
    itemId: 289,
    unitPrice: 6.99,
    lotSize: 100,
    observedAt: '2026-12-10T11:08:30.554Z',
  };

  it('accepts a normalised observation', () => {
    expect(PriceObservationSchema.safeParse(valid).success).toBe(true);
  });

  it('rejects an unsupported lot size and a non-positive price', () => {
    expect(PriceObservationSchema.safeParse({ ...valid, lotSize: 50 }).success).toBe(false);
    expect(PriceObservationSchema.safeParse({ ...valid, unitPrice: 0 }).success).toBe(false);
  });
});

describe('TraceStepSchema', () => {
  it('accepts nested steps and hypothesis ids', () => {
    const step = {
      label: 'Chance de drop',
      formula: 'taux_base × PP / 100',
      inputs: { tauxBase: 0.0612, pp: 200 },
      result: 0.1224,
      hypotheses: ['H-DROP-01'],
      children: [{ label: 'PP effective', inputs: { pp: 200 }, result: 200 }],
    };
    expect(TraceStepSchema.safeParse(step).success).toBe(true);
  });

  it('rejects malformed hypothesis ids', () => {
    const step = { label: 'x', inputs: {}, result: 1, hypotheses: ['DROP-1'] };
    expect(TraceStepSchema.safeParse(step).success).toBe(false);
  });
});
