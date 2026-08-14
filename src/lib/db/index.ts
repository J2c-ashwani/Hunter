import Database from 'better-sqlite3';
import path from 'path';
import fs from 'fs';
import { seedDatabase } from './seed';

const DB_DIR = path.join(process.cwd(), 'data');
const DB_PATH = path.join(DB_DIR, 'resilient_pasteur.db');

if (!fs.existsSync(DB_DIR)) {
  fs.mkdirSync(DB_DIR, { recursive: true });
}

let dbInstance: Database.Database | null = null;

export function getDb(): Database.Database {
  if (dbInstance) {
    return dbInstance;
  }

  dbInstance = new Database(DB_PATH, {
    // verbose: process.env.NODE_ENV === 'development' ? console.log : undefined,
  });

  // Enable WAL mode for high-concurrency read/writes
  dbInstance.pragma('journal_mode = WAL');
  dbInstance.pragma('foreign_keys = ON');

  initSchema(dbInstance);
  seedDatabase(dbInstance);

  return dbInstance;
}

function initSchema(db: Database.Database) {
  const schemaPath = path.join(process.cwd(), 'src', 'lib', 'db', 'schema.sql');
  if (fs.existsSync(schemaPath)) {
    const schemaSql = fs.readFileSync(schemaPath, 'utf8');
    db.exec(schemaSql);

    // Dynamic column migrations for backward compatibility
    try {
      db.exec("ALTER TABLE opportunities ADD COLUMN payout_purpose_code TEXT NOT NULL DEFAULT 'P0802'");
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
  } else {
    console.error('schema.sql not found at:', schemaPath);
  }
}

export default getDb;
