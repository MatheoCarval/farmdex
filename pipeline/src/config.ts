import path from 'node:path';
import { fileURLToPath } from 'node:url';

const PIPELINE_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

export const paths = {
  root: PIPELINE_ROOT,
  /** Downloaded raw files (dofusdude releases). Safe to delete. */
  cache: process.env.FARMDEX_CACHE_DIR ?? path.join(PIPELINE_ROOT, '.cache'),
  /** Durable state: normalized game data and the SQLite price history. */
  data: process.env.FARMDEX_DATA_DIR ?? path.join(PIPELINE_ROOT, 'data'),
  /** Bundles for the website. */
  out: process.env.FARMDEX_OUT_DIR ?? path.join(PIPELINE_ROOT, 'out'),
};

export const USER_AGENT = 'Farmdex/0.1 (+https://github.com/MatheoCarval/farmdex)';

/** Minimum delay between two requests to the same price source. */
export const PRICE_SOURCE_MIN_INTERVAL_MS = 1000;

/** Price observations older than this are left out of the website bundles. */
export const PRICE_EXPORT_WINDOW_DAYS = 180;
