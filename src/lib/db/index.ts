import Database from 'better-sqlite3';
import path from 'path';
import fs from 'fs';
import { seedDatabase } from './seed';

const DB_DIR = process.env.VERCEL || process.env.AWS_LAMBDA_FUNCTION_NAME
  ? '/tmp'
  : path.join(process.cwd(), 'data');
const PROD_DB_PATH = path.join(DB_DIR, 'resilient_pasteur.db');
const TEST_DB_PATH = path.join(DB_DIR, 'test_resilient_pasteur.db');

if (!fs.existsSync(DB_DIR)) {
  try {
    fs.mkdirSync(DB_DIR, { recursive: true });
  } catch (e) {
    // Directory exists or /tmp
  }
}

let dbInstance: Database.Database | null = null;

export function getDb(): Database.Database {
  if (dbInstance) {
    return dbInstance;
  }

  // Use isolated test database during test runs so tests never pollute the main DB
  const isTest = process.env.NODE_ENV === 'test' || process.env.VITEST === 'true';
  const targetPath = isTest ? TEST_DB_PATH : PROD_DB_PATH;

  dbInstance = new Database(targetPath, {
    // verbose: process.env.NODE_ENV === 'development' ? console.log : undefined,
  });

  // Enable WAL mode for high-concurrency read/writes
  dbInstance.pragma('journal_mode = WAL');
  dbInstance.pragma('foreign_keys = ON');

  initSchema(dbInstance);
  seedDatabase(dbInstance);

  return dbInstance;
}

export function closeDb(): void {
  if (dbInstance) {
    dbInstance.close();
    dbInstance = null;
  }
}

function initSchema(db: Database.Database) {
  const schemaPath = path.join(process.cwd(), 'src', 'lib', 'db', 'schema.sql');
  if (fs.existsSync(schemaPath)) {
    const schemaSql = fs.readFileSync(schemaPath, 'utf8');
    db.exec(schemaSql);

    // Dynamic column migrations for backward compatibility
    try {
      db.exec("ALTER TABLE opportunities ADD COLUMN payout_purpose_code TEXT NOT NULL DEFAULT 'P0802'");
      db.exec("ALTER TABLE opportunities ADD COLUMN external_submission_endpoint TEXT");
      db.exec("ALTER TABLE opportunities ADD COLUMN external_reference TEXT");
      db.exec("ALTER TABLE opportunities ADD COLUMN payout_transaction_id TEXT");
    } catch (e) {
      // Column already exists
    }

    try {
      db.exec("ALTER TABLE daily_metrics ADD COLUMN autonomous_completed_count INTEGER NOT NULL DEFAULT 0");
      db.exec("ALTER TABLE daily_metrics ADD COLUMN autonomous_completion_rate REAL NOT NULL DEFAULT 0.0");
      db.exec("ALTER TABLE daily_metrics ADD COLUMN paypal_cleared_usd REAL NOT NULL DEFAULT 0.0");
      db.exec("ALTER TABLE daily_metrics ADD COLUMN bank_cleared_usd REAL NOT NULL DEFAULT 0.0");
      db.exec("ALTER TABLE daily_metrics ADD COLUMN platform_cleared_usd REAL NOT NULL DEFAULT 0.0");
    } catch (e) {
      // Column already exists
    }

    try {
      db.exec("ALTER TABLE system_settings ADD COLUMN auto_execution_enabled INTEGER NOT NULL DEFAULT 1");
    } catch (e) {
      // Column already exists
    }

    try {
      db.exec("ALTER TABLE opportunity_claims ADD COLUMN external_submission_endpoint TEXT");
      db.exec("ALTER TABLE opportunity_claims ADD COLUMN external_reference TEXT");
      db.exec("ALTER TABLE opportunity_claims ADD COLUMN payout_transaction_id TEXT");
      db.exec("ALTER TABLE opportunity_claims ADD COLUMN reconciliation_status TEXT NOT NULL DEFAULT 'UNRECONCILED'");
    } catch (e) {
      // Columns already exist
    }

    try {
      db.exec("ALTER TABLE financial_ledger ADD COLUMN external_reference TEXT");
      db.exec("ALTER TABLE financial_ledger ADD COLUMN payout_transaction_id TEXT");
    } catch (e) {
      // Columns already exist
    }
  }
}
