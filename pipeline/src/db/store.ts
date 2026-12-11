import { mkdirSync } from 'node:fs';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import type { LotSize, PriceObservation, ServerId } from '@farmdex/schema';
import type { SourceHealth } from '../sources/types.ts';

const MIGRATIONS = [
  `CREATE TABLE IF NOT EXISTS price_observations (
     source       TEXT    NOT NULL,
     server       INTEGER NOT NULL,
     item_id      INTEGER NOT NULL,
     unit_price   REAL    NOT NULL,
     lot_size     INTEGER NOT NULL, -- 0 = unknown
     observed_at  TEXT    NOT NULL, -- ISO 8601 UTC
     collected_at TEXT    NOT NULL,
     PRIMARY KEY (source, server, item_id, observed_at, lot_size, unit_price)
   ) WITHOUT ROWID`,
  `CREATE INDEX IF NOT EXISTS price_observations_server_time
     ON price_observations (server, observed_at)`,
  `CREATE TABLE IF NOT EXISTS source_health (
     source          TEXT    NOT NULL,
     server          INTEGER,
     checked_at      TEXT    NOT NULL,
     status          TEXT    NOT NULL,
     requested       INTEGER NOT NULL,
     covered         INTEGER NOT NULL,
     new_observations INTEGER NOT NULL,
     rejected        INTEGER NOT NULL,
     message         TEXT
   )`,
  `CREATE TABLE IF NOT EXISTS meta (key TEXT PRIMARY KEY, value TEXT NOT NULL)`,
];

export interface StoredObservation {
  source: string;
  itemId: number;
  unitPrice: number;
  lotSize: LotSize;
  observedAt: string;
}

/** SQLite price history (node:sqlite, no native dependency). Use ':memory:' in tests. */
export class PriceStore {
  readonly db: DatabaseSync;

  constructor(file: string) {
    if (file !== ':memory:') mkdirSync(path.dirname(file), { recursive: true });
    this.db = new DatabaseSync(file);
    this.db.exec('PRAGMA journal_mode = WAL');
    for (const sql of MIGRATIONS) this.db.exec(sql);
  }

  /** Inserts observations, ignoring ones already stored. Returns how many were new. */
  insertObservations(observations: readonly PriceObservation[], collectedAt: string): number {
    const insert = this.db.prepare(
      `INSERT OR IGNORE INTO price_observations
         (source, server, item_id, unit_price, lot_size, observed_at, collected_at)
       VALUES (?, ?, ?, ?, ?, ?, ?)`,
    );
    let inserted = 0;
    this.db.exec('BEGIN');
    try {
      for (const o of observations) {
        const r = insert.run(
          o.source,
          o.server,
          o.itemId,
          o.unitPrice,
          o.lotSize ?? 0,
          o.observedAt,
          collectedAt,
        );
        inserted += Number(r.changes);
      }
      this.db.exec('COMMIT');
    } catch (error) {
      this.db.exec('ROLLBACK');
      throw error;
    }
    return inserted;
  }

  recordHealth(h: SourceHealth): void {
    this.db
      .prepare(
        `INSERT INTO source_health
           (source, server, checked_at, status, requested, covered, new_observations, rejected, message)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      )
      .run(
        h.source,
        h.server,
        h.checkedAt,
        h.status,
        h.requested,
        h.covered,
        h.newObservations,
        h.rejected,
        h.message ?? null,
      );
  }

  /** Coverage (covered / requested) of the previous run of a source on a server, if any. */
  previousCoverage(source: string, server: ServerId): number | null {
    const row = this.db
      .prepare(
        `SELECT requested, covered FROM source_health
         WHERE source = ? AND server = ? AND requested > 0
         ORDER BY checked_at DESC LIMIT 1`,
      )
      .get(source, server) as { requested: number; covered: number } | undefined;
    return row ? row.covered / row.requested : null;
  }

  observationsForServer(server: ServerId, sinceIso: string): StoredObservation[] {
    const rows = this.db
      .prepare(
        `SELECT source, item_id, unit_price, lot_size, observed_at FROM price_observations
         WHERE server = ? AND observed_at >= ?
         ORDER BY item_id, observed_at`,
      )
      .all(server, sinceIso) as {
      source: string;
      item_id: number;
      unit_price: number;
      lot_size: number;
      observed_at: string;
    }[];
    return rows.map((r) => ({
      source: r.source,
      itemId: r.item_id,
      unitPrice: r.unit_price,
      lotSize: r.lot_size === 0 ? null : (r.lot_size as 1 | 10 | 100 | 1000),
      observedAt: r.observed_at,
    }));
  }

  getMeta(key: string): string | null {
    const row = this.db.prepare('SELECT value FROM meta WHERE key = ?').get(key) as
      { value: string } | undefined;
    return row?.value ?? null;
  }

  setMeta(key: string, value: string): void {
    this.db
      .prepare(
        'INSERT INTO meta (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value',
      )
      .run(key, value);
  }

  close(): void {
    this.db.close();
  }
}
