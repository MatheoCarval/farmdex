import type { Explained, PriceMode, PricesBundle, TraceStep } from '@farmdex/schema';
import { explained, step } from './explain.ts';
import { DEFAULT_PRICE_PARAMS, type PriceParams } from './params.ts';
import { DAY_MS, median, modifiedZScores, weightedQuantile } from './stats.ts';

/** One price reading as the engine sees it. */
export interface PriceSample {
  unitPrice: number;
  /** 1, 10, 100, 1000, or null when the source does not say. */
  lotSize: number | null;
  /** Unix time in milliseconds. */
  observedAt: number;
  source: string;
}

export type Reliability = 'reliable' | 'indicative' | 'unknown';

export interface PriceEstimate {
  p25: number;
  median: number;
  p75: number;
  /** Most recent kept reading (median of the readings at that instant). */
  latest: number;
  latestAt: number;
  /** Readings received, before any filter. */
  samples: number;
  /** Readings kept for the estimate. */
  used: number;
  rejected: { noise: number; lotSize: number; outliers: number };
  /** Age in days of the most recent kept reading. */
  ageDays: number;
  /** 0 to 1 (H-PRICE-06). */
  confidence: number;
  reliability: Reliability;
  sources: string[];
}

const iso = (ms: number) => new Date(ms).toISOString();

/**
 * Robust unit price of one item on one server (SPEC 5.1): noise and lot filters, outliers
 * dropped by modified z-score on log prices, then time-weighted p25 / median / p75.
 */
export function estimatePrice(
  samples: readonly PriceSample[],
  now: number,
  params: PriceParams = DEFAULT_PRICE_PARAMS,
): Explained<PriceEstimate | null> {
  const trace: TraceStep[] = [];

  const clean = samples.filter((s) => s.unitPrice > params.minUnitPrice);
  const noise = samples.length - clean.length;
  if (noise > 0) {
    trace.push(
      step(
        'Relevés écartés comme bruit',
        { relevés: samples.length, seuil: params.minUnitPrice },
        noise,
        { formula: 'prix unitaire ≤ seuil', hypotheses: ['H-PRICE-03'] },
      ),
    );
  }

  const lotKept =
    params.lotSize === 'all' ? clean : clean.filter((s) => s.lotSize === params.lotSize);
  const lotRejected = clean.length - lotKept.length;
  trace.push(
    step(
      params.lotSize === 'all' ? 'Lots confondus' : `Lots de ${params.lotSize} uniquement`,
      { lot: params.lotSize === 'all' ? 'tous' : params.lotSize, relevés: clean.length },
      lotKept.length,
      {
        formula:
          params.lotSize === 'all'
            ? 'tous les relevés ramenés au prix unitaire'
            : 'relevés de cette taille de lot',
        hypotheses: ['H-PRICE-07'],
      },
    ),
  );

  if (lotKept.length === 0) {
    trace.push(step('Aucun relevé exploitable', { relevés: samples.length }, null));
    return explained(null, trace);
  }

  let kept = lotKept;
  if (lotKept.length >= 3) {
    const z = modifiedZScores(lotKept.map((s) => Math.log(s.unitPrice)));
    kept = lotKept.filter((_, i) => Math.abs(z[i]!) <= params.outlierThreshold);
    trace.push(
      step(
        'Valeurs aberrantes écartées',
        { relevés: lotKept.length, seuil: params.outlierThreshold },
        lotKept.length - kept.length,
        {
          formula: '|0,6745 × (ln prix − médiane) / MAD| > seuil',
          hypotheses: ['H-PRICE-02'],
        },
      ),
    );
  }

  const ages = kept.map((s) => Math.max(0, now - s.observedAt) / DAY_MS);
  const weights = ages.map((a) => 0.5 ** (a / params.halfLifeDays));
  const prices = kept.map((s) => s.unitPrice);
  const p25 = weightedQuantile(prices, weights, 0.25);
  const med = weightedQuantile(prices, weights, 0.5);
  const p75 = weightedQuantile(prices, weights, 0.75);
  trace.push(
    step(
      'Médiane pondérée par l’ancienneté',
      { relevés: kept.length, demiVieJours: params.halfLifeDays, p25, p75 },
      med,
      { formula: 'poids = 0,5^(âge en jours / demi-vie)', hypotheses: ['H-PRICE-01'] },
    ),
  );

  const latestAt = Math.max(...kept.map((s) => s.observedAt));
  const latest = median(kept.filter((s) => s.observedAt === latestAt).map((s) => s.unitPrice));
  const ageDays = Math.max(0, now - latestAt) / DAY_MS;

  const c = params.confidence;
  const countFactor = 1 - 0.5 ** kept.length;
  const freshness = 0.5 ** (ageDays / c.freshnessHalfLifeDays);
  const dispersion = 1 / (1 + (p75 - p25) / med);
  const confidence = countFactor * freshness * dispersion;
  const reliability: Reliability =
    confidence >= c.reliableAt
      ? 'reliable'
      : confidence >= c.indicativeAt
        ? 'indicative'
        : 'unknown';
  trace.push(
    step(
      'Confiance',
      {
        relevés: kept.length,
        facteurNombre: countFactor,
        âgeDernierJours: ageDays,
        facteurFraîcheur: freshness,
        facteurDispersion: dispersion,
        seuilFiable: c.reliableAt,
        seuilIndicatif: c.indicativeAt,
      },
      confidence,
      {
        formula:
          '(1 − 0,5^relevés) × 0,5^(âge du dernier / demi-vie) × 1 / (1 + (p75 − p25) / médiane)',
        hypotheses: ['H-PRICE-06'],
      },
    ),
  );

  const sources = [...new Set(kept.map((s) => s.source))].sort();
  const oldest = Math.min(...kept.map((s) => s.observedAt));
  trace[trace.length - 1]!.sources = sources.map((s) => `${s} (${iso(oldest)} → ${iso(latestAt)})`);

  return explained(
    {
      p25,
      median: med,
      p75,
      latest,
      latestAt,
      samples: samples.length,
      used: kept.length,
      rejected: { noise, lotSize: lotRejected, outliers: lotKept.length - kept.length },
      ageDays,
      confidence,
      reliability,
      sources,
    },
    trace,
  );
}

function priceForMode(e: PriceEstimate, mode: PriceMode): number {
  switch (mode) {
    case 'conservative':
      return e.p25;
    case 'optimistic':
      return e.p75;
    case 'latest':
      return e.latest;
    case 'median':
      return e.median;
  }
}

const MODE_LABEL: Record<PriceMode, string> = {
  conservative: 'prudent (p25)',
  median: 'médian',
  optimistic: 'optimiste (p75)',
  latest: 'dernier relevé',
};

/** The price used in calculations, according to the price mode (or a manual override). */
export function pickPrice(
  estimate: Explained<PriceEstimate | null>,
  mode: PriceMode,
  override?: number,
): Explained<number | null> {
  if (override !== undefined) {
    return explained(override, [
      step('Prix fixé à la main', { prix: override }, override, {
        formula: 'surcharge du profil',
      }),
    ]);
  }
  const e = estimate.value;
  if (!e) return explained(null, estimate.trace);
  const value = priceForMode(e, mode);
  return explained(value, [
    ...estimate.trace,
    step(
      `Mode de prix : ${MODE_LABEL[mode]}`,
      { mode, p25: e.p25, médiane: e.median, p75: e.p75, dernier: e.latest },
      value,
    ),
  ]);
}

export interface PriceQuote {
  unitPrice: number;
  confidence: number;
  reliability: Reliability;
  override: boolean;
}

/** Prices of one server for the engine: numbers for bulk calculations, traces on demand. */
export interface PriceBook {
  quote(itemId: number): PriceQuote | null;
  estimate(itemId: number): Explained<PriceEstimate | null>;
  explain(itemId: number): Explained<number | null>;
}

export interface PriceBookOptions {
  now: number;
  mode: PriceMode;
  params?: PriceParams;
  /** Unit prices set by the user, by item id. */
  overrides?: Readonly<Record<number, number>>;
}

export function createPriceBook(
  samplesByItem: ReadonlyMap<number, readonly PriceSample[]>,
  options: PriceBookOptions,
): PriceBook {
  const params = options.params ?? DEFAULT_PRICE_PARAMS;
  const overrides = options.overrides ?? {};
  const estimates = new Map<number, Explained<PriceEstimate | null>>();
  const estimate = (itemId: number) => {
    let e = estimates.get(itemId);
    if (!e) {
      e = estimatePrice(samplesByItem.get(itemId) ?? [], options.now, params);
      estimates.set(itemId, e);
    }
    return e;
  };
  return {
    estimate,
    explain: (itemId) => pickPrice(estimate(itemId), options.mode, overrides[itemId]),
    quote: (itemId) => {
      const override = overrides[itemId];
      if (override !== undefined) {
        return { unitPrice: override, confidence: 1, reliability: 'reliable', override: true };
      }
      const e = estimate(itemId).value;
      if (!e) return null;
      return {
        unitPrice: priceForMode(e, options.mode),
        confidence: e.confidence,
        reliability: e.reliability,
        override: false,
      };
    },
  };
}

/** Groups the compact rows of a prices bundle by item. */
export function samplesFromBundle(bundle: PricesBundle): Map<number, PriceSample[]> {
  const byItem = new Map<number, PriceSample[]>();
  for (const [itemId, unitPrice, lotSize, observedAt, sourceIndex] of bundle.observations) {
    let list = byItem.get(itemId);
    if (!list) byItem.set(itemId, (list = []));
    list.push({
      unitPrice,
      lotSize: lotSize === 0 ? null : lotSize,
      observedAt: observedAt * 1000,
      source: bundle.sources[sourceIndex] ?? 'inconnue',
    });
  }
  return byItem;
}
