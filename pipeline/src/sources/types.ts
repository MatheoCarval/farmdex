import type { PriceObservation, ServerId } from '@farmdex/schema';

export interface SourceHealth {
  source: string;
  server: ServerId | null;
  checkedAt: string;
  status: 'ok' | 'degraded' | 'down';
  /** Items requested from the source. */
  requested: number;
  /** Requested items that came back with at least one usable observation. */
  covered: number;
  /** Observations not seen before (after deduplication). */
  newObservations: number;
  /** Observations dropped as noise (unit price ≤ 1 kama, H-PRICE-03). */
  rejected: number;
  message?: string | undefined;
}

export interface PriceFetchResult {
  observations: PriceObservation[];
  /** Item ids that came back with at least one usable observation. */
  coveredItemIds: Set<number>;
  rejected: number;
}

export interface PriceSource {
  id: string;
  /** Human label shown in credits. */
  label: string;
  homepage: string;
  enabled: boolean;
  fetchPrices(server: ServerId, itemIds: number[]): Promise<PriceFetchResult>;
}

/** Game version tag, e.g. "3.8.4.8" (dofusdude release tag). */
export type GameVersion = string;

export interface GameDataSource<TGameData> {
  id: string;
  latestVersion(): Promise<GameVersion>;
  load(version: GameVersion): Promise<TGameData>;
}
