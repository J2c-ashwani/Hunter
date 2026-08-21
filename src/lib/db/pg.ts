/**
 * PostgreSQL Schema Initializer & Production Seed
 * System: Autonomous Revenue Opportunity Research Engine
 *
 * Called lazily on first database query via getDb().
 * Creates all tables with IF NOT EXISTS (idempotent).
 * Seeds clean production data with RESEARCH_ONLY defaults.
 *
 * Compatible with Supabase, Neon, and standard managed PostgreSQL instances.
 */

import { Pool } from 'pg';

let poolInstance: Pool | null = null;

export function getPgPool(): Pool {
  if (poolInstance) return poolInstance;

  const connectionString = process.env.DATABASE_URL;
  if (!connectionString) {
    throw new Error('[Database Error] DATABASE_URL is not configured. PostgreSQL is required.');
  }

  poolInstance = new Pool({
    connectionString,
    ssl: process.env.DB_SSL === 'false' ? false : { rejectUnauthorized: false },
    max: parseInt(process.env.DB_POOL_MAX || '10', 10),
    idleTimeoutMillis: 30000,
    connectionTimeoutMillis: 8000,
  });

  poolInstance.on('error', (err) => {
    console.error('[PostgreSQL Pool Runtime Error]', err.message);
  });

  return poolInstance;
}

/**
 * Initialize the full PostgreSQL schema (idempotent via IF NOT EXISTS).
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
        title VARCHAR(512) NOT NULL,
        category VARCHAR(64) NOT NULL,
        source_url TEXT NOT NULL,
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

      CREATE INDEX IF NOT EXISTS idx_opportunities_status ON opportunities(status);
      CREATE INDEX IF NOT EXISTS idx_opportunities_priority ON opportunities(priority_score DESC);
      CREATE INDEX IF NOT EXISTS idx_opportunities_category ON opportunities(category);
      CREATE INDEX IF NOT EXISTS idx_opportunities_source_domain ON opportunities(source_domain);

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
        receipt_reference TEXT,
        error_message TEXT,
        external_submission_endpoint TEXT,
        external_reference VARCHAR(255),
        payout_transaction_id VARCHAR(255),
        reconciliation_status VARCHAR(32) NOT NULL DEFAULT 'UNRECONCILED',
        decay_check_passed BOOLEAN NOT NULL DEFAULT TRUE
      );

      CREATE INDEX IF NOT EXISTS idx_claims_idempotency ON opportunity_claims(idempotency_key);
      CREATE INDEX IF NOT EXISTS idx_claims_status ON opportunity_claims(execution_status);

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

      CREATE INDEX IF NOT EXISTS idx_ledger_bucket ON financial_ledger(bucket);
      CREATE INDEX IF NOT EXISTS idx_ledger_timestamp ON financial_ledger(timestamp);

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
        target_benchmark_usd NUMERIC(10, 2) NOT NULL DEFAULT 1000.0,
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
        status VARCHAR(32) NOT NULL DEFAULT 'RESEARCH_ONLY',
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
        live_execution_enabled BOOLEAN NOT NULL DEFAULT FALSE,
        auto_execution_enabled BOOLEAN NOT NULL DEFAULT FALSE,
        execution_emergency_stop BOOLEAN NOT NULL DEFAULT TRUE,
        research_enabled BOOLEAN NOT NULL DEFAULT TRUE,
        daily_benchmark_usd NUMERIC(10, 2) NOT NULL DEFAULT 1000.0,
        continuous_hunting_enabled BOOLEAN NOT NULL DEFAULT TRUE,
        scan_interval_seconds INTEGER NOT NULL DEFAULT 120,
        auto_execution_p0_only BOOLEAN NOT NULL DEFAULT FALSE,
        max_execution_time_minutes INTEGER NOT NULL DEFAULT 10,
        tier3_ai_model_enabled BOOLEAN NOT NULL DEFAULT TRUE,
        updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      );

      -- Migration: rename emergency_stop → execution_emergency_stop, add research_enabled
      ALTER TABLE system_settings ADD COLUMN IF NOT EXISTS research_enabled BOOLEAN NOT NULL DEFAULT TRUE;
      ALTER TABLE system_settings ADD COLUMN IF NOT EXISTS execution_emergency_stop BOOLEAN NOT NULL DEFAULT TRUE;
    `);

    console.log('[PostgreSQL] Schema initialized successfully.');

    // Migration: add new columns
    await pool.query(`ALTER TABLE system_settings ADD COLUMN IF NOT EXISTS research_enabled BOOLEAN NOT NULL DEFAULT TRUE`);
    await pool.query(`ALTER TABLE system_settings ADD COLUMN IF NOT EXISTS execution_emergency_stop BOOLEAN NOT NULL DEFAULT TRUE`);

    // Copy emergency_stop value to execution_emergency_stop if emergency_stop column still exists
    try {
      await pool.query(`UPDATE system_settings SET execution_emergency_stop = emergency_stop WHERE execution_emergency_stop IS NULL OR execution_emergency_stop = TRUE`);
      await pool.query(`ALTER TABLE system_settings DROP COLUMN IF EXISTS emergency_stop`);
    } catch (e) {
      // Column may already be dropped — safe to ignore
    }

    // Add scan telemetry columns to source_adapters
    await pool.query(`ALTER TABLE source_adapters ADD COLUMN IF NOT EXISTS last_scan_status VARCHAR(32)`);
    await pool.query(`ALTER TABLE source_adapters ADD COLUMN IF NOT EXISTS last_scan_duration_ms INTEGER DEFAULT 0`);
    await pool.query(`ALTER TABLE source_adapters ADD COLUMN IF NOT EXISTS last_scan_candidates_found INTEGER DEFAULT 0`);
    await pool.query(`ALTER TABLE source_adapters ADD COLUMN IF NOT EXISTS last_scan_error TEXT`);

    // Schema parity migrations for opportunities, claims, ledger
    await pool.query(`ALTER TABLE opportunities ADD COLUMN IF NOT EXISTS payout_purpose_code VARCHAR(16) NOT NULL DEFAULT 'P0802'`);
    await pool.query(`ALTER TABLE opportunities ADD COLUMN IF NOT EXISTS external_submission_endpoint TEXT`);
    await pool.query(`ALTER TABLE opportunities ADD COLUMN IF NOT EXISTS external_reference VARCHAR(255)`);
    await pool.query(`ALTER TABLE opportunities ADD COLUMN IF NOT EXISTS payout_transaction_id VARCHAR(255)`);
    await pool.query(`ALTER TABLE opportunity_claims ADD COLUMN IF NOT EXISTS external_submission_endpoint TEXT`);
    await pool.query(`ALTER TABLE opportunity_claims ADD COLUMN IF NOT EXISTS external_reference VARCHAR(255)`);
    await pool.query(`ALTER TABLE opportunity_claims ADD COLUMN IF NOT EXISTS payout_transaction_id VARCHAR(255)`);
    await pool.query(`ALTER TABLE opportunity_claims ADD COLUMN IF NOT EXISTS reconciliation_status VARCHAR(32) NOT NULL DEFAULT 'UNRECONCILED'`);
    await pool.query(`ALTER TABLE financial_ledger ADD COLUMN IF NOT EXISTS external_reference VARCHAR(255)`);
    await pool.query(`ALTER TABLE financial_ledger ADD COLUMN IF NOT EXISTS payout_transaction_id VARCHAR(255)`);
    await pool.query(`ALTER TABLE daily_metrics ADD COLUMN IF NOT EXISTS autonomous_completed_count INTEGER NOT NULL DEFAULT 0`);
    await pool.query(`ALTER TABLE daily_metrics ADD COLUMN IF NOT EXISTS autonomous_completion_rate NUMERIC(5, 2) NOT NULL DEFAULT 0.0`);
    await pool.query(`ALTER TABLE daily_metrics ADD COLUMN IF NOT EXISTS paypal_cleared_usd NUMERIC(10, 2) NOT NULL DEFAULT 0.0`);
    await pool.query(`ALTER TABLE daily_metrics ADD COLUMN IF NOT EXISTS bank_cleared_usd NUMERIC(10, 2) NOT NULL DEFAULT 0.0`);
    await pool.query(`ALTER TABLE daily_metrics ADD COLUMN IF NOT EXISTS platform_cleared_usd NUMERIC(10, 2) NOT NULL DEFAULT 0.0`);
  } finally {
    client.release();
  }
}

/**
 * Seed clean production data for research-only mode.
 * Uses UPSERT (ON CONFLICT DO NOTHING) for idempotent re-runs.
 * Does NOT import synthetic/fake data from prior simulator runs.
 *
 * CRITICAL DEFAULTS:
 *   live_execution_enabled = FALSE (research mode)
 *   auto_execution_enabled = FALSE (no automatic claims)
 *   execution_emergency_stop = TRUE (halted until verified real source)
 *   All adapters marked RESEARCH_ONLY
 */
export async function seedPgDatabase(): Promise<void> {
  const pool = getPgPool();

  // 1. Owner Profile (from environment variables)
  await pool.query(`
    INSERT INTO owner_profile (
      id, full_name, email, country, region, jurisdictions, languages,
      paypal_email, paypal_kyc_verified, bank_account_configured,
      bank_routing_details_masked, tax_pan_provided, purpose_code,
      verified_platforms
    ) VALUES (
      'owner-pasteur-001',
      $1, $2, 'IN', 'Maharashtra',
      '["US", "IN", "GLOBAL"]', '["English", "Hindi"]',
      $3, TRUE, TRUE,
      '****masked****', TRUE, 'P0802',
      '["GitHub", "HackerOne", "Kaggle"]'
    ) ON CONFLICT (id) DO NOTHING
  `, [
    process.env.OWNER_FULL_NAME || 'Ashwani Kumar',
    process.env.OWNER_PAYPAL_EMAIL || 'ashwani@fsidigital.ca',
    process.env.OWNER_PAYPAL_EMAIL || 'ashwani@fsidigital.ca',
  ]);

  // 2. System Settings — RESEARCH-ONLY defaults, execution DISABLED
  await pool.query(`
    INSERT INTO system_settings (
      id, dry_run_mode, live_execution_enabled, auto_execution_enabled,
      execution_emergency_stop, research_enabled, daily_benchmark_usd, continuous_hunting_enabled,
      scan_interval_seconds, auto_execution_p0_only, max_execution_time_minutes,
      tier3_ai_model_enabled
    ) VALUES (
      'settings-global', FALSE, FALSE, FALSE,
      TRUE, TRUE, 1000.0, TRUE,
      120, FALSE, 10, TRUE
    ) ON CONFLICT (id) DO UPDATE SET
      live_execution_enabled = FALSE,
      auto_execution_enabled = FALSE,
      execution_emergency_stop = TRUE,
      research_enabled = TRUE,
      updated_at = NOW()
  `);

  // 3. Source Adapters — all marked RESEARCH_ONLY
  const adapters = [
    { id: 'adapter-settlement', name: 'FTC Settlement Adapter', category: 'SETTLEMENT_UNCLAIMED', domain: 'ftc.gov' },
    { id: 'adapter-bounty', name: 'GitHub Security Advisory Adapter', category: 'BOUNTY_SECURITY', domain: 'api.github.com' },
    { id: 'adapter-live-bounties', name: 'Live Security Bounty Adapter', category: 'BOUNTY_SECURITY', domain: 'api.github.com' },
    { id: 'adapter-live-settlements', name: 'Live Settlement Public Adapter', category: 'SETTLEMENT_UNCLAIMED', domain: 'ftc.gov' },
    { id: 'adapter-rebate', name: 'Developer Rebate Adapter', category: 'REBATE_PROMOTION', domain: 'developers.google.com' },
    { id: 'adapter-microtask', name: 'MicroTask Adapter', category: 'MICRO_TASK', domain: 'commonvoice.mozilla.org' },
    { id: 'adapter-competition', name: 'Competition Adapter', category: 'COMPETITION_PRIZE', domain: 'kaggle.com' },
    { id: 'adapter-algora-funded', name: 'Algora & Funded Issue Research Adapter', category: 'BOUNTY_SECURITY', domain: 'algora.io' },
  ];

  for (const a of adapters) {
    await pool.query(`
      INSERT INTO source_adapters (id, name, category, source_domain, status)
      VALUES ($1, $2, $3, $4, 'RESEARCH_ONLY')
      ON CONFLICT (id) DO UPDATE SET status = 'RESEARCH_ONLY', updated_at = NOW()
    `, [a.id, a.name, a.category, a.domain]);
  }

  // 4. Today's Daily Metrics (UPSERT — creates row for each new day)
  await pool.query(`
    INSERT INTO daily_metrics (date, target_benchmark_usd)
    VALUES (CURRENT_DATE, 1000.0)
    ON CONFLICT (date) DO NOTHING
  `);

  // 5. Audit log: record remediation
  await pool.query(`
    INSERT INTO audit_logs (id, timestamp, worker_name, action, target_id, actor, policy_check_result, reason, metadata)
    VALUES (
      'audit-remediation-' || SUBSTRING(MD5(NOW()::TEXT) FROM 1 FOR 8),
      NOW(), 'SystemRemediation', 'RESEARCH_MODE_ACTIVATED', 'settings-global',
      'CEO_DIRECTIVE', 'PASS',
      'System converted to Research Engine. All fake sources removed. Live execution disabled. Clean production database.',
      '{"phase": "remediation", "priorRevenue": "$0.00", "syntheticDataArchived": true}'
    ) ON CONFLICT DO NOTHING
  `);

  console.log('[PostgreSQL] Production seed complete (RESEARCH_ONLY mode).');
}
