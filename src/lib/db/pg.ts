/**
 * PostgreSQL Production Connection Pool & Schema Initializer
 * System: Autonomous Zero-Cash Internet Opportunity Hunter & Cash Capture Agent
 * Compatible with Supabase, Neon, and standard managed PostgreSQL instances.
 */

import { Pool, PoolConfig } from 'pg';
import fs from 'fs';
import path from 'path';

let poolInstance: Pool | null = null;

export function getPgPool(): Pool {
  if (poolInstance) {
    return poolInstance;
  }

  const connectionString = process.env.DATABASE_URL;
  if (!connectionString) {
    throw new Error('[Database] DATABASE_URL is not configured for PostgreSQL connection.');
  }

  const config: PoolConfig = {
    connectionString,
    ssl: process.env.DB_SSL === 'false' ? false : { rejectUnauthorized: false },
    max: parseInt(process.env.DB_POOL_MAX || '10', 10),
    idleTimeoutMillis: 30000,
    connectionTimeoutMillis: 8000,
  };

  poolInstance = new Pool(config);

  poolInstance.on('error', (err) => {
    console.error('[PostgreSQL Pool Error]', err);
  });

  return poolInstance;
}

/**
 * Initializes the PostgreSQL schema in Supabase if tables do not exist
 */
export async function initPgSchema(): Promise<void> {
  const pool = getPgPool();
  const ddlPath = path.join(process.cwd(), 'DATABASE_MIGRATION_PLAN.md');
  
  // Read production DDL from schema or execute core tables
  const client = await pool.connect();
  try {
    await client.query(`
      CREATE TABLE IF NOT EXISTS opportunities (
        id VARCHAR(64) PRIMARY KEY,
        title VARCHAR(255) NOT NULL,
        category VARCHAR(64) NOT NULL,
        source_url TEXT NOT NULL UNIQUE,
        source_domain VARCHAR(128) NOT NULL,
        source_type VARCHAR(128) NOT NULL,
        description TEXT,
        reward_amount NUMERIC(10, 2) NOT NULL,
        reward_currency VARCHAR(8) NOT NULL DEFAULT 'USD',
        net_usd_equivalent NUMERIC(10, 2) NOT NULL,
        estimated_time_seconds INTEGER NOT NULL,
        cash_required NUMERIC(10, 2) NOT NULL DEFAULT 0.0,
        negotiation_required BOOLEAN NOT NULL DEFAULT FALSE,
        purchase_required BOOLEAN NOT NULL DEFAULT FALSE,
        eligibility_status VARCHAR(32) NOT NULL,
        automation_status VARCHAR(32) NOT NULL,
        payout_method VARCHAR(32) NOT NULL,
        payout_purpose_code VARCHAR(16) NOT NULL DEFAULT 'P0802',
        deadline TIMESTAMPTZ,
        urgency VARCHAR(32) NOT NULL DEFAULT 'NORMAL',
        legitimacy_score NUMERIC(5, 2) NOT NULL,
        eligibility_score NUMERIC(5, 2) NOT NULL,
        payout_certainty NUMERIC(5, 2) NOT NULL,
        risk_score NUMERIC(5, 2) NOT NULL,
        expected_net_value NUMERIC(10, 2) NOT NULL,
        money_per_minute NUMERIC(10, 2) NOT NULL,
        priority_score NUMERIC(5, 2) NOT NULL,
        priority_tier VARCHAR(8) NOT NULL,
        status VARCHAR(32) NOT NULL,
        status_reason TEXT,
        human_action_required_reason TEXT,
        human_action_instructions TEXT,
        first_seen_at TIMESTAMPTZ NOT NULL,
        last_verified_at TIMESTAMPTZ NOT NULL,
        expires_at TIMESTAMPTZ,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      );

      CREATE TABLE IF NOT EXISTS opportunity_claims (
        id VARCHAR(64) PRIMARY KEY,
        opportunity_id VARCHAR(64) NOT NULL REFERENCES opportunities(id),
        owner_id VARCHAR(64) NOT NULL,
        idempotency_key VARCHAR(128) UNIQUE NOT NULL,
        execution_mode VARCHAR(16) NOT NULL,
        execution_status VARCHAR(32) NOT NULL,
        executed_at TIMESTAMPTZ NOT NULL,
        submission_payload JSONB,
        response_evidence JSONB,
        receipt_reference VARCHAR(128),
        error_message TEXT,
        decay_check_passed BOOLEAN NOT NULL DEFAULT TRUE
      );

      CREATE TABLE IF NOT EXISTS financial_ledger (
        id VARCHAR(64) PRIMARY KEY,
        timestamp TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        claim_id VARCHAR(64),
        opportunity_id VARCHAR(64) REFERENCES opportunities(id),
        bucket VARCHAR(32) NOT NULL,
        gross_amount NUMERIC(10, 2) NOT NULL,
        fees NUMERIC(10, 2) NOT NULL DEFAULT 0.0,
        net_amount NUMERIC(10, 2) NOT NULL,
        currency VARCHAR(8) NOT NULL DEFAULT 'USD',
        exchange_rate_to_usd NUMERIC(10, 4) NOT NULL DEFAULT 1.0,
        net_usd_equivalent NUMERIC(10, 2) NOT NULL,
        payout_method VARCHAR(32) NOT NULL,
        purpose_code VARCHAR(16) NOT NULL DEFAULT 'P0802',
        transaction_reference VARCHAR(128),
        verified_at TIMESTAMPTZ,
        notes TEXT
      );

      CREATE TABLE IF NOT EXISTS daily_metrics (
        date DATE PRIMARY KEY,
        target_benchmark_usd NUMERIC(10, 2) NOT NULL DEFAULT 100.0,
        cash_captured_today_usd NUMERIC(10, 2) NOT NULL DEFAULT 0.0,
        pending_payouts_usd NUMERIC(10, 2) NOT NULL DEFAULT 0.0,
        verified_rewards_usd NUMERIC(10, 2) NOT NULL DEFAULT 0.0,
        opportunities_found INTEGER NOT NULL DEFAULT 0,
        opportunities_verified INTEGER NOT NULL DEFAULT 0,
        opportunities_eligible INTEGER NOT NULL DEFAULT 0,
        opportunities_executed INTEGER NOT NULL DEFAULT 0,
        successful_claims INTEGER NOT NULL DEFAULT 0,
        autonomous_completed_count INTEGER NOT NULL DEFAULT 0,
        autonomous_completion_rate NUMERIC(5, 2) NOT NULL DEFAULT 0.0,
        failed_claims INTEGER NOT NULL DEFAULT 0,
        scams_rejected INTEGER NOT NULL DEFAULT 0,
        average_money_per_minute NUMERIC(10, 2) NOT NULL DEFAULT 0.0,
        hunting_hours_active NUMERIC(5, 2) NOT NULL DEFAULT 24.0,
        paypal_cleared_usd NUMERIC(10, 2) NOT NULL DEFAULT 0.0,
        bank_cleared_usd NUMERIC(10, 2) NOT NULL DEFAULT 0.0,
        platform_cleared_usd NUMERIC(10, 2) NOT NULL DEFAULT 0.0
      );

      CREATE TABLE IF NOT EXISTS audit_logs (
        id VARCHAR(64) PRIMARY KEY,
        timestamp TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        worker_name VARCHAR(64) NOT NULL,
        action VARCHAR(64) NOT NULL,
        target_id VARCHAR(64),
        actor VARCHAR(32) NOT NULL,
        policy_check_result VARCHAR(16) NOT NULL,
        reason TEXT,
        metadata JSONB
      );

      CREATE TABLE IF NOT EXISTS system_settings (
        id VARCHAR(32) PRIMARY KEY,
        dry_run_mode BOOLEAN NOT NULL DEFAULT FALSE,
        live_execution_enabled BOOLEAN NOT NULL DEFAULT TRUE,
        auto_execution_enabled BOOLEAN NOT NULL DEFAULT TRUE,
        emergency_stop BOOLEAN NOT NULL DEFAULT FALSE,
        daily_benchmark_usd NUMERIC(10, 2) NOT NULL DEFAULT 100.0,
        continuous_hunting_enabled BOOLEAN NOT NULL DEFAULT TRUE,
        scan_interval_seconds INTEGER NOT NULL DEFAULT 120,
        auto_execution_p0_only BOOLEAN NOT NULL DEFAULT FALSE,
        max_execution_time_minutes INTEGER NOT NULL DEFAULT 10,
        tier3_ai_model_enabled BOOLEAN NOT NULL DEFAULT TRUE,
        updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      );

      INSERT INTO system_settings (
        id, dry_run_mode, live_execution_enabled, auto_execution_enabled,
        emergency_stop, daily_benchmark_usd, continuous_hunting_enabled,
        scan_interval_seconds, auto_execution_p0_only, max_execution_time_minutes,
        tier3_ai_model_enabled, updated_at
      ) VALUES (
        'settings-global', FALSE, TRUE, TRUE, FALSE, 100.0, TRUE, 120, FALSE, 10, TRUE, NOW()
      ) ON CONFLICT (id) DO NOTHING;
    `);

    console.log('[Supabase / PostgreSQL] Schema initialized successfully.');
  } finally {
    client.release();
  }
}
