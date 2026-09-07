/**
 * Unified Async Database Access Layer
 * System: Autonomous Revenue Opportunity Research Engine
 *
 * PRODUCTION: PostgreSQL (Supabase) — fail closed, no SQLite fallback.
 * TEST ONLY:  SQLite (better-sqlite3) — for speed and CI isolation.
 *
 * All callers use the same DbClient interface with async methods.
 * SQL uses ? placeholders; the PG driver auto-converts to $1,$2,...
 */

import { Pool, types } from 'pg';
import { getPgPool, initPgSchema, seedPgDatabase } from './pg';

// Parse PostgreSQL NUMERIC/DECIMAL (OID 1700) and BIGINT (OID 20) as JavaScript numbers
types.setTypeParser(1700, (val: string) => parseFloat(val));
types.setTypeParser(20, (val: string) => parseInt(val, 10));

// ── Public Interface ──────────────────────────────────────────────

export interface DbClient {
  /** Execute query, return all matching rows. Replaces db.prepare(sql).all(...params) */
  query(sql: string, params?: any[]): Promise<any[]>;
  /** Execute query, return first row or null. Replaces db.prepare(sql).get(...params) */
  queryOne(sql: string, params?: any[]): Promise<any | null>;
  /** Execute statement (INSERT/UPDATE/DELETE), return affected row count. Replaces db.prepare(sql).run(...params) */
  execute(sql: string, params?: any[]): Promise<{ rowCount: number }>;
  /** Execute raw multi-statement SQL. Replaces db.exec(sql) */
  exec(sql: string): Promise<void>;
}

// ── Singleton State ───────────────────────────────────────────────

let dbClient: DbClient | null = null;
let pgPool: Pool | null = null;

// ── Placeholder Conversion ────────────────────────────────────────

/** Convert SQLite-style ? placeholders to PostgreSQL $1,$2,... */
function toNumberedParams(sql: string): string {
  if (/\$\d+/.test(sql)) return sql; // Already has $N — pass through
  let i = 0;
  return sql.replace(/\?/g, () => `$${++i}`);
}

// ── PostgreSQL Client (Production) ────────────────────────────────

function createPgClient(): DbClient {
  const pool = getPgPool();

  let schemaReady = false;
  let schemaPromise: Promise<void> | null = null;

  async function ensureSchema(): Promise<void> {
    if (schemaReady) return;
    if (schemaPromise) return schemaPromise;
    schemaPromise = (async () => {
      await initPgSchema();
      await seedPgDatabase();
      schemaReady = true;
      console.log('[Database] PostgreSQL schema initialized and seeded (autonomous execution mode).');
    })();
    return schemaPromise;
  }

  return {
    async query(sql: string, params: any[] = []): Promise<any[]> {
      await ensureSchema();
      const result = await pool.query(toNumberedParams(sql), params);
      return result.rows;
    },
    async queryOne(sql: string, params: any[] = []): Promise<any | null> {
      await ensureSchema();
      const result = await pool.query(toNumberedParams(sql), params);
      return result.rows[0] || null;
    },
    async execute(sql: string, params: any[] = []): Promise<{ rowCount: number }> {
      await ensureSchema();
      const result = await pool.query(toNumberedParams(sql), params);
      return { rowCount: result.rowCount || 0 };
    },
    async exec(sql: string): Promise<void> {
      await ensureSchema();
      await pool.query(sql);
    },
  };
}

// ── SQLite Client (Test Environment Only) ─────────────────────────

function createSqliteTestClient(): DbClient {
  /* eslint-disable @typescript-eslint/no-var-requires */
  const Database = require('better-sqlite3');
  const path = require('path');
  const fs = require('fs');

  const dbDir = path.join(process.cwd(), 'data');
  if (!fs.existsSync(dbDir)) {
    try { fs.mkdirSync(dbDir, { recursive: true }); } catch { /* exists */ }
  }

  const dbPath = path.join(dbDir, 'test_resilient_pasteur.db');
  const sqlite = new Database(dbPath);
  sqlite.pragma('journal_mode = WAL');
  sqlite.pragma('foreign_keys = ON');

  // Load SQLite schema for tests
  const schemaPath = path.join(process.cwd(), 'src', 'lib', 'db', 'schema.sql');
  if (fs.existsSync(schemaPath)) {
    sqlite.exec(fs.readFileSync(schemaPath, 'utf8'));
  }

  // Dynamic column migrations (idempotent)
  const migrations = [
    "ALTER TABLE opportunities ADD COLUMN payout_purpose_code TEXT NOT NULL DEFAULT 'P0802'",
    "ALTER TABLE opportunities ADD COLUMN external_submission_endpoint TEXT",
    "ALTER TABLE opportunities ADD COLUMN external_reference TEXT",
    "ALTER TABLE opportunities ADD COLUMN payout_transaction_id TEXT",
    "ALTER TABLE daily_metrics ADD COLUMN autonomous_completed_count INTEGER NOT NULL DEFAULT 0",
    "ALTER TABLE daily_metrics ADD COLUMN autonomous_completion_rate REAL NOT NULL DEFAULT 0.0",
    "ALTER TABLE daily_metrics ADD COLUMN paypal_cleared_usd REAL NOT NULL DEFAULT 0.0",
    "ALTER TABLE daily_metrics ADD COLUMN bank_cleared_usd REAL NOT NULL DEFAULT 0.0",
    "ALTER TABLE daily_metrics ADD COLUMN platform_cleared_usd REAL NOT NULL DEFAULT 0.0",
    "ALTER TABLE system_settings ADD COLUMN auto_execution_enabled INTEGER NOT NULL DEFAULT 1",
    "ALTER TABLE opportunity_claims ADD COLUMN external_submission_endpoint TEXT",
    "ALTER TABLE opportunity_claims ADD COLUMN external_reference TEXT",
    "ALTER TABLE opportunity_claims ADD COLUMN payout_transaction_id TEXT",
    "ALTER TABLE opportunity_claims ADD COLUMN reconciliation_status TEXT NOT NULL DEFAULT 'UNRECONCILED'",
    "ALTER TABLE financial_ledger ADD COLUMN external_reference TEXT",
    "ALTER TABLE financial_ledger ADD COLUMN payout_transaction_id TEXT",
    // Migration: rename emergency_stop → execution_emergency_stop, add research_enabled
    "ALTER TABLE system_settings ADD COLUMN execution_emergency_stop INTEGER NOT NULL DEFAULT 1",
    "ALTER TABLE system_settings ADD COLUMN research_enabled INTEGER NOT NULL DEFAULT 1",
    // Scan telemetry columns for source_adapters
    "ALTER TABLE source_adapters ADD COLUMN last_scan_status TEXT",
    "ALTER TABLE source_adapters ADD COLUMN last_scan_duration_ms INTEGER DEFAULT 0",
    "ALTER TABLE source_adapters ADD COLUMN last_scan_candidates_found INTEGER DEFAULT 0",
    "ALTER TABLE source_adapters ADD COLUMN last_scan_error TEXT",
    "ALTER TABLE opportunity_claims ADD COLUMN github_pr_url TEXT",
    "ALTER TABLE opportunity_claims ADD COLUMN github_pr_id INTEGER",
    "ALTER TABLE opportunity_claims ADD COLUMN commit_sha TEXT",
    "ALTER TABLE opportunity_claims ADD COLUMN maintainer_feedback TEXT",
    "ALTER TABLE opportunities ADD COLUMN funding_class TEXT NOT NULL DEFAULT 'UNVERIFIED_BOUNTY'",
    "ALTER TABLE opportunities ADD COLUMN provider_bounty_id TEXT",
    "ALTER TABLE opportunities ADD COLUMN provider_status TEXT",
    "ALTER TABLE opportunities ADD COLUMN sponsor_identity TEXT",
    "ALTER TABLE opportunities ADD COLUMN payment_condition TEXT",
    "ALTER TABLE opportunities ADD COLUMN authoritative_evidence_url TEXT",
    "ALTER TABLE opportunities ADD COLUMN payer_reputation_passes INTEGER DEFAULT 0",
    "ALTER TABLE opportunity_claims ADD COLUMN revision_count INTEGER DEFAULT 0",
    "ALTER TABLE opportunity_claims ADD COLUMN current_head_sha TEXT",
    "ALTER TABLE opportunity_claims ADD COLUMN last_processed_head_sha TEXT",
    "ALTER TABLE opportunity_claims ADD COLUMN last_ci_status TEXT DEFAULT 'UNKNOWN'",
    "ALTER TABLE opportunity_claims ADD COLUMN last_ci_checked_at TEXT",
    "ALTER TABLE opportunity_claims ADD COLUMN last_processed_review_id TEXT",
    "ALTER TABLE opportunity_claims ADD COLUMN last_processed_comment_id TEXT",
    "ALTER TABLE opportunity_claims ADD COLUMN last_feedback_hash TEXT",
    "ALTER TABLE opportunity_claims ADD COLUMN provider_claim_status TEXT DEFAULT 'UNSUBMITTED'",
    "ALTER TABLE opportunity_claims ADD COLUMN provider_claim_reference TEXT",
    "ALTER TABLE opportunity_claims ADD COLUMN provider_claim_url TEXT",
    "ALTER TABLE opportunity_claims ADD COLUMN provider_claim_submitted_at TEXT",
    "ALTER TABLE opportunity_claims ADD COLUMN provider_claim_verified_at TEXT",
    "ALTER TABLE opportunity_claims ADD COLUMN post_pr_lock_owner TEXT",
    "ALTER TABLE opportunity_claims ADD COLUMN post_pr_lock_expires_at TEXT",
    "CREATE TABLE IF NOT EXISTS seller_executions (token_hash TEXT PRIMARY KEY, normalized_request_hash TEXT NOT NULL, service_id TEXT NOT NULL, target_resource TEXT NOT NULL, settlement_reference TEXT NOT NULL, settlement_rail TEXT NOT NULL, price_usd REAL NOT NULL, audit_payload TEXT NOT NULL, status TEXT NOT NULL, created_at TEXT NOT NULL, updated_at TEXT NOT NULL)",
  ];
  for (const m of migrations) {
    try { sqlite.exec(m); } catch { /* duplicate column */ }
  }

  // Seed test data
  try {
    const { seedDatabaseSync } = require('./seed');
    seedDatabaseSync(sqlite);
  } catch { /* seed may not export sync version */ }

  return {
    async query(sql: string, params: any[] = []): Promise<any[]> {
      return sqlite.prepare(sql).all(...params);
    },
    async queryOne(sql: string, params: any[] = []): Promise<any | null> {
      return sqlite.prepare(sql).get(...params) || null;
    },
    async execute(sql: string, params: any[] = []): Promise<{ rowCount: number }> {
      const result = sqlite.prepare(sql).run(...params);
      return { rowCount: result.changes };
    },
    async exec(sql: string): Promise<void> {
      sqlite.exec(sql);
    },
  };
}

// ── Public Exports ────────────────────────────────────────────────

/**
 * Returns the singleton database client.
 * Production: PostgreSQL (Supabase). Fail closed if DATABASE_URL missing.
 * Test: SQLite for speed/isolation (only when VITEST=true and no DATABASE_URL).
 */
export function getDb(): DbClient {
  if (dbClient) return dbClient;

  const isTest = process.env.NODE_ENV === 'test' || process.env.VITEST === 'true';

  if (isTest && !process.env.DATABASE_URL) {
    dbClient = createSqliteTestClient();
  } else {
    dbClient = createPgClient();
  }

  return dbClient;
}

/**
 * Returns the raw pg.Pool for health checks and diagnostics.
 * Throws if PostgreSQL is not the active provider.
 */
export function getRawPool(): Pool {
  if (!pgPool) {
    throw new Error('PostgreSQL pool not initialized. Call getDb() first or system is in test/SQLite mode.');
  }
  return pgPool;
}

/** Gracefully close the database connection. */
export async function closeDb(): Promise<void> {
  if (pgPool) {
    await pgPool.end();
    pgPool = null;
  }
  dbClient = null;
}
