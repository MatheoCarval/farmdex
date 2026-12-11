import type { PriceObservation, ServerId } from '@farmdex/schema';

export interface SourceHealth {
  source: string;
  checkedAt: string;
  status: 'ok' | 'degraded' | 'down' | 'disabled';
  /** Share of requested items that received at least one observation, 0..1. */
  coverage?: number;
  message?: string;
}

/** Written permission from a source owner (decision 0003). */
export interface SourceAuthorization {
  grantedAt: string;
  grantedBy: string;
  conditions: string;
}

export interface PriceSource {
  id: string;
  /** Human label shown in credits. */
  label: string;
  homepage: string;
  /** Must stay false until `authorization` is set (decision 0003). */
  enabled: boolean;
  authorization: SourceAuthorization | null;
  fetchPrices(server: ServerId, itemIds: number[]): Promise<PriceObservation[]>;
  healthCheck(): Promise<SourceHealth>;
}

/** Game version tag, e.g. "3.8.4.8" (dofusdude release tag). */
export type GameVersion = string;

export interface GameDataSource<TGameData> {
  id: string;
  latestVersion(): Promise<GameVersion>;
  load(version: GameVersion): Promise<TGameData>;
}
