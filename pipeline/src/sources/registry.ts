import type { PriceSource } from './types.ts';

/**
 * Price sources known to the pipeline. Adapters are added in phase 1.
 * Rule (decision 0003): a source may only be enabled once written permission is recorded.
 */
export const priceSources: PriceSource[] = [];

export function enabledPriceSources(sources: PriceSource[] = priceSources): PriceSource[] {
  return sources.filter((s) => s.enabled);
}

/** Throws if a source is enabled without a recorded authorization. Run at pipeline start. */
export function assertAuthorizedSources(sources: PriceSource[] = priceSources): void {
  const offenders = sources.filter((s) => s.enabled && s.authorization === null);
  if (offenders.length > 0) {
    throw new Error(
      `Price sources enabled without authorization: ${offenders.map((s) => s.id).join(', ')}`,
    );
  }
}
