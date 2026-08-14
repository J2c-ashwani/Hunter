/**
 * PostgreSQL Production Connection Pool & Complete Enterprise Schema Initializer
 * System: Autonomous Zero-Cash Internet Opportunity Hunter & Cash Capture Agent
 * Compatible with Supabase, Neon, and standard managed PostgreSQL instances.
 */

import { Pool, PoolConfig } from 'pg';

let poolInstance: Pool | null = null;

export function getPgPool(): Pool {
  if (poolInstance) {
    return poolInstance;
  }

  const connectionString = process.env.DATABASE_URL;
  if (!connectionString) {
    throw new Error('[Database Error] DATABASE_URL is not configured. Production environment requires Supabase/PostgreSQL.');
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
    console.error('[PostgreSQL Pool Runtime Error]', err);
  });

  return poolInstance;
}

/**
 * Initializes the full PostgreSQL schema in Supabase with complete table parity
 */
export async function initPgSchema(): Promise<void> {
  const pool = getPgPool();
  const client = await pool.connect();
  try {
    await client.query(`
      CREATE TABLE IF NOT EXISTS owner_profile (
        id VARCHAR(64) PRIMARY KEY,
        full_name VARCHAR(255) NOT NULL,
        email VARCHAR(255) NOT NULL,
        country VARCHAR(64) NOT NULL,
        region VARCHAR(64) NOT NULL,
        jurisdictions JSONB NOT NULL DEFAULT '["US", "IN", "GLOBAL"]',
        languages JSONB NOT NULL DEFAULT '["English"]',
        paypal_email VARCHAR(255),
        paypal_kyc_verified BOOLEAN NOT NULL DEFAULT TRUE,
        bank_account_configured BOOLEAN NOT NULL DEFAULT TRUE,
        bank_routing_details_masked VARCHAR(255),
        tax_pan_provided BOOLEAN NOT NULL DEFAULT TRUE,
        purpose_code VARCHAR(16) NOT NULL DEFAULT 'P0802',
        verified_platforms JSONB NOT NULL DEFAULT '["GitHub","HackerOne","Kaggle"]',
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      );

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
        external_submission_endpoint TEXT,
        external_reference VARCHAR(255),
        payout_transaction_id VARCHAR(255),
        deadline TIMESTAMPTZ,
        urgency VARCHAR(32) NOT NULL DEFAULT 'NORMAL',
        legitimacy_score NUMERIC(5, 2) NOT NULL DEFAULT 0,
        eligibility_score NUMERIC(5, 2) NOT NULL DEFAULT 0,
        payout_certainty NUMERIC(5, 2) NOT NULL DEFAULT 0,
        risk_score NUMERIC(5, 2) NOT NULL DEFAULT 0,
        expected_net_value NUMERIC(10, 2) NOT NULL DEFAULT 0,
        money_per_minute NUMERIC(10, 2) NOT NULL DEFAULT 0,
        priority_score NUMERIC(5, 2) NOT NULL DEFAULT 0,
        priority_tier VARCHAR(8) NOT NULL DEFAULT 'P5',
        status VARCHAR(32) NOT NULL,
        status_reason TEXT,
        human_action_required_reason TEXT,
        human_action_instructions TEXT,
        first_seen_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        last_verified_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        expires_at TIMESTAMPTZ,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      );

      CREATE TABLE IF NOT EXISTS opportunity_evidence (
        id VARCHAR(64) PRIMARY KEY,
        opportunity_id VARCHAR(64) NOT NULL REFERENCES opportunities(id) ON DELETE CASCADE,
        source_url TEXT NOT NULL,
        terms_snapshot_text TEXT NOT NULL,
        reward_proof_text TEXT NOT NULL,
        eligibility_citations JSONB NOT NULL DEFAULT '[]',
        automation_permission_citations JSONB NOT NULL DEFAULT '[]',
        sha256_hash VARCHAR(64) NOT NULL,
        captured_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      );

      CREATE TABLE IF NOT EXISTS opportunity_claims (
        id VARCHAR(64) PRIMARY KEY,
        opportunity_id VARCHAR(64) NOT NULL REFERENCES opportunities(id) ON DELETE CASCADE,
        owner_id VARCHAR(64) NOT NULL,
        idempotency_key VARCHAR(128) UNIQUE NOT NULL,
        execution_mode VARCHAR(16) NOT NULL,
        execution_status VARCHAR(32) NOT NULL,
        executed_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        submission_payload JSONB,
        response_evidence JSONB,
        external_submission_endpoint TEXT,
        external_reference VARCHAR(255),
        payout_transaction_id VARCHAR(255),
        reconciliation_status VARCHAR(32) NOT NULL DEFAULT 'UNRECONCILED',
        error_message TEXT,
        decay_check_passed BOOLEAN NOT NULL DEFAULT TRUE
      );

      CREATE TABLE IF NOT EXISTS financial_ledger (
        id VARCHAR(64) PRIMARY KEY,
        timestamp TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        claim_id VARCHAR(64),
        opportunity_id VARCHAR(64) REFERENCES opportunities(id) ON DELETE SET NULL,
        bucket VARCHAR(32) NOT NULL,
        gross_amount NUMERIC(10, 2) NOT NULL,
        fees NUMERIC(10, 2) NOT NULL DEFAULT 0.0,
        net_amount NUMERIC(10, 2) NOT NULL,
        currency VARCHAR(8) NOT NULL DEFAULT 'USD',
        exchange_rate_to_usd NUMERIC(10, 4) NOT NULL DEFAULT 1.0,
        net_usd_equivalent NUMERIC(10, 2) NOT NULL,
        payout_method VARCHAR(32) NOT NULL,
        purpose_code VARCHAR(16) NOT NULL DEFAULT 'P0802',
        external_reference VARCHAR(255),
        payout_transaction_id VARCHAR(255),
        transaction_reference VARCHAR(255),
        verified_at TIMESTAMPTZ,
        notes TEXT
      );

      CREATE TABLE IF NOT EXISTS unmatched_payments (
        id VARCHAR(64) PRIMARY KEY,
        rail VARCHAR(32) NOT NULL,
        payout_transaction_id VARCHAR(255) NOT NULL,
        gross_amount NUMERIC(10, 2) NOT NULL,
        currency VARCHAR(8) NOT NULL DEFAULT 'USD',
        usd_equivalent NUMERIC(10, 2) NOT NULL,
        payer_identifier VARCHAR(255),
        received_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        unmatched_reason TEXT NOT NULL,
        raw_metadata JSONB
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

      CREATE TABLE IF NOT EXISTS security_events (
        id VARCHAR(64) PRIMARY KEY,
        timestamp TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        severity VARCHAR(16) NOT NULL,
        event_type VARCHAR(64) NOT NULL,
        source_domain VARCHAR(128),
        details TEXT NOT NULL,
        sanitized_payload_summary TEXT
      );

      CREATE TABLE IF NOT EXISTS source_adapters (
        id VARCHAR(64) PRIMARY KEY,
        name VARCHAR(255) NOT NULL,
        category VARCHAR(64) NOT NULL,
        source_domain VARCHAR(128) NOT NULL,
        status VARCHAR(32) NOT NULL DEFAULT 'ACTIVE',
        rate_limit_per_minute INTEGER NOT NULL DEFAULT 10,
        consecutive_failures INTEGER NOT NULL DEFAULT 0,
        last_scanned_at TIMESTAMPTZ,
        total_opportunities_found INTEGER NOT NULL DEFAULT 0,
        total_yield_usd NUMERIC(10, 2) NOT NULL DEFAULT 0.0,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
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

    console.log('[Supabase / PostgreSQL] Parity schema initialized successfully.');
  } finally {
    client.release();
  }
}
