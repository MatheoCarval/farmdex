import { createHuzounetSource } from './huzounet/index.ts';
import type { PriceSource } from './types.ts';

/** Price sources collected automatically. Manual readings are imported separately. */
export function createPriceSources(): PriceSource[] {
  return [createHuzounetSource()];
}

export function enabledPriceSources(sources: PriceSource[]): PriceSource[] {
  return sources.filter((s) => s.enabled);
}
