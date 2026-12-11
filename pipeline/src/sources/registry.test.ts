import { describe, expect, it } from 'vitest';
import { assertAuthorizedSources, enabledPriceSources, priceSources } from './registry.ts';
import type { PriceSource } from './types.ts';

function fakeSource(overrides: Partial<PriceSource>): PriceSource {
  return {
    id: 'fake',
    label: 'Fake',
    homepage: 'https://example.invalid',
    enabled: false,
    authorization: null,
    fetchPrices: async () => [],
    healthCheck: async () => ({
      source: 'fake',
      checkedAt: new Date(0).toISOString(),
      status: 'disabled',
    }),
    ...overrides,
  };
}

describe('price source registry', () => {
  it('ships with no source enabled without authorization', () => {
    expect(() => assertAuthorizedSources(priceSources)).not.toThrow();
  });

  it('refuses a source enabled without authorization', () => {
    const rogue = fakeSource({ id: 'rogue', enabled: true });
    expect(() => assertAuthorizedSources([rogue])).toThrow(/rogue/);
  });

  it('keeps disabled sources out of collection', () => {
    const authorized = fakeSource({
      id: 'ok',
      enabled: true,
      authorization: { grantedAt: '2026-12-11', grantedBy: 'owner', conditions: '1 req/s' },
    });
    const pending = fakeSource({ id: 'pending' });
    expect(enabledPriceSources([authorized, pending]).map((s) => s.id)).toEqual(['ok']);
  });
});
