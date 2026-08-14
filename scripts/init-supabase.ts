/**
 * Supabase PostgreSQL Initializer Script
 */

import dotenv from 'dotenv';
dotenv.config({ path: '.env.local' });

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
