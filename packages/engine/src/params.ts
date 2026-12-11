/**
 * Every tunable of the engine, with its default. Values that stand for unknown game mechanics
 * carry the id of their hypothesis (docs/hypotheses.md); the UI shows them as « hypothèse ».
 */

export type LotSizeFilter = 'all' | 1 | 10 | 100 | 1000;

export interface PriceParams {
  /** H-PRICE-01: half-life of the time weighting, in days. */
  halfLifeDays: number;
  /** H-PRICE-02: modified z-score (on log prices) above which a reading is an outlier. */
  outlierThreshold: number;
  /** H-PRICE-03: readings at or below this unit price are noise. */
  minUnitPrice: number;
  /** H-PRICE-07: lot sizes used; `all` pools them as unit prices. */
  lotSize: LotSizeFilter;
  /** H-PRICE-06: confidence score. */
  confidence: {
    /** The freshness factor halves every N days since the latest reading. */
    freshnessHalfLifeDays: number;
    /** Score from which a price is « fiable ». */
    reliableAt: number;
    /** Score from which a price is « indicatif »; below, « inconnu ». */
    indicativeAt: number;
  };
}

export const DEFAULT_PRICE_PARAMS: PriceParams = {
  halfLifeDays: 14,
  outlierThreshold: 3.5,
  minUnitPrice: 1,
  lotSize: 'all',
  confidence: { freshnessHalfLifeDays: 30, reliableAt: 0.6, indicativeAt: 0.2 },
};

export const DROP_MODELS = ['linear-legacy', 'dofus3-v1'] as const;
export type DropModelId = (typeof DROP_MODELS)[number];

export const LIMITED_DROP_STRATEGIES = ['independent-capped', 'pp-desc'] as const;
export type LimitedDropStrategy = (typeof LIMITED_DROP_STRATEGIES)[number];

export interface DropParams {
  model: DropModelId;
  /** H-DROP-01: level gap from which prospection starts losing effect. */
  d0: number;
  /** H-DROP-01: level gap from which prospection above 100 has no effect. */
  d1: number;
  /** H-DROP-02: weight of the bonuses the player does not control (stars, challenges, other). */
  bonusWeight: number;
  /** H-DROP-06: cap on effective prospection, `null` for none. */
  ppCap: number | null;
  /** H-DROP-05: whose level is compared with the monster's. */
  levelReference: 'character' | 'team-max';
  /** H-DROP-07: who gets a drop limited to fewer copies than successful rolls. */
  limitedStrategy: LimitedDropStrategy;
  /** H-DROP-10: drops whose criteria cannot be evaluated from the profile. */
  unknownCriteria: 'exclude' | 'include';
}

export const DEFAULT_DROP_PARAMS: DropParams = {
  model: 'linear-legacy',
  d0: 0,
  d1: 50,
  bonusWeight: 1,
  ppCap: null,
  levelReference: 'character',
  limitedStrategy: 'independent-capped',
  unknownCriteria: 'exclude',
};

export interface ZoneParams {
  /** H-ZONE-03: leave out rare spawns (chests, Poutchs, bosses, archmonsters, quest monsters, level outliers). */
  excludeRare: boolean;
  /** H-ZONE-03: a monster further than this from the zone's median level is a rare spawn. */
  rareLevelGap: number;
  /** H-ZONE-02: group size, uniform between min and max. */
  groupSizeMin: number;
  groupSizeMax: number;
  /** H-ZONE-01: spawn weight per monster id; missing ids weigh 1 (uniform). */
  weights: Readonly<Record<number, number>>;
}

export const DEFAULT_ZONE_PARAMS: ZoneParams = {
  excludeRare: true,
  rareLevelGap: 40,
  groupSizeMin: 1,
  groupSizeMax: 8,
  weights: {},
};

/** Drop bonuses in percent, as the game shows them (e.g. 5 yellow stars = 100). */
export interface DropBonuses {
  starsPercent: number;
  challengePercent: number;
  /** Anything else (Almanax, group search +30 %…). */
  otherPercent: number;
}

export const NO_BONUSES: DropBonuses = { starsPercent: 0, challengePercent: 0, otherPercent: 0 };

/** A member of the team. */
export interface Character {
  level: number;
  /** Prospection. */
  pp: number;
}

/** Server game type id from server_game_types.json; 0 = Classique (H-SRV-01). */
export const DEFAULT_SERVER_TYPE = 0;
