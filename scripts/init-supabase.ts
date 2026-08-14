/**
 * Supabase PostgreSQL Initializer Script
 */

import fs from 'fs';
import path from 'path';

// Load .env.local if present
const envLocalPath = path.join(process.cwd(), '.env.local');
if (fs.existsSync(envLocalPath)) {
  const lines = fs.readFileSync(envLocalPath, 'utf8').split('\n');
  for (const line of lines) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith('#')) continue;
    const eqIdx = trimmed.indexOf('=');
    if (eqIdx !== -1) {
      const key = trimmed.slice(0, eqIdx).trim();
      const val = trimmed.slice(eqIdx + 1).trim();
      if (!process.env[key]) {
        process.env[key] = val;
      }
    }
  }
}

import { getPgPool, initPgSchema } from '../src/lib/db/pg';

async function main() {
  console.log('Connecting to Supabase PostgreSQL at:', process.env.DATABASE_URL?.replace(/:[^:@]+@/, ':****@'));
  try {
    const pool = getPgPool();
    const res = await pool.query('SELECT NOW() as current_time, version() as pg_version');
    console.log('✅ Connected to Supabase successfully!');
    console.log('Server time:', res.rows[0].current_time);
    console.log('Version:', res.rows[0].pg_version);

    console.log('Initializing schema and tables in Supabase...');
    await initPgSchema();
    console.log('✅ All Hunter tables created and initialized in Supabase!');
    process.exit(0);
  } catch (err) {
    console.error('❌ Supabase connection error:', err);
    process.exit(1);
  }
}

main();
