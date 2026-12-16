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
import { VERIFIED_FUNDING_SEEDS } from '../funding/program-repository';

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
    max: parseInt(process.env.DB_POOL_MAX || '5', 10),
    idleTimeoutMillis: 10000,
    connectionTimeoutMillis: 30000,
    allowExitOnIdle: true,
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
        source_url TEXT UNIQUE NOT NULL,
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

      CREATE TABLE IF NOT EXISTS seller_executions (
        token_hash VARCHAR(64) PRIMARY KEY,
        normalized_request_hash VARCHAR(64) NOT NULL,
        service_id VARCHAR(64) NOT NULL,
        target_resource VARCHAR(255) NOT NULL,
        settlement_reference VARCHAR(255) NOT NULL,
        settlement_rail VARCHAR(32) NOT NULL,
        price_usd NUMERIC(10, 2) NOT NULL,
        audit_payload TEXT NOT NULL,
        status VARCHAR(32) NOT NULL,
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL
      );
      CREATE INDEX IF NOT EXISTS idx_seller_exec_target ON seller_executions(target_resource);
      CREATE INDEX IF NOT EXISTS idx_seller_exec_status ON seller_executions(status);

      CREATE TABLE IF NOT EXISTS ai_spend_ledger (
        id VARCHAR(64) PRIMARY KEY,
        timestamp TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        provider VARCHAR(32) NOT NULL,
        model VARCHAR(64) NOT NULL,
        operation VARCHAR(64) NOT NULL DEFAULT 'GENERAL',
        opportunity_id VARCHAR(64),
        prompt_tokens INTEGER NOT NULL DEFAULT 0,
        completion_tokens INTEGER NOT NULL DEFAULT 0,
        thoughts_tokens INTEGER NOT NULL DEFAULT 0,
        cost_usd NUMERIC(12, 6) NOT NULL DEFAULT 0.0,
        notes TEXT
      );
      CREATE INDEX IF NOT EXISTS idx_ai_spend_timestamp ON ai_spend_ledger(timestamp DESC);
      CREATE INDEX IF NOT EXISTS idx_ai_spend_operation ON ai_spend_ledger(operation);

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
    await client.query(`ALTER TABLE system_settings ADD COLUMN IF NOT EXISTS research_enabled BOOLEAN NOT NULL DEFAULT TRUE`);
    await client.query(`ALTER TABLE system_settings ADD COLUMN IF NOT EXISTS execution_emergency_stop BOOLEAN NOT NULL DEFAULT TRUE`);

    // Copy emergency_stop value to execution_emergency_stop if emergency_stop column still exists
    try {
      await client.query(`UPDATE system_settings SET execution_emergency_stop = emergency_stop WHERE execution_emergency_stop IS NULL OR execution_emergency_stop = TRUE`);
      await client.query(`ALTER TABLE system_settings DROP COLUMN IF EXISTS emergency_stop`);
    } catch (e) {
      // Column may already be dropped — safe to ignore
    }

    // Add scan telemetry columns to source_adapters
    await client.query(`ALTER TABLE source_adapters ADD COLUMN IF NOT EXISTS last_scan_status VARCHAR(32)`);
    await client.query(`ALTER TABLE source_adapters ADD COLUMN IF NOT EXISTS last_scan_duration_ms INTEGER DEFAULT 0`);
    await client.query(`ALTER TABLE source_adapters ADD COLUMN IF NOT EXISTS last_scan_candidates_found INTEGER DEFAULT 0`);
    await client.query(`ALTER TABLE source_adapters ADD COLUMN IF NOT EXISTS last_scan_error TEXT`);

    // Schema parity migrations for opportunities, claims, ledger
    await client.query(`ALTER TABLE opportunities ADD COLUMN IF NOT EXISTS payout_purpose_code VARCHAR(16) NOT NULL DEFAULT 'P0802'`);
    await client.query(`ALTER TABLE opportunities ADD COLUMN IF NOT EXISTS external_submission_endpoint TEXT`);
    await client.query(`ALTER TABLE opportunities ADD COLUMN IF NOT EXISTS external_reference VARCHAR(255)`);
    await client.query(`ALTER TABLE opportunities ADD COLUMN IF NOT EXISTS payout_transaction_id VARCHAR(255)`);
    await client.query(`ALTER TABLE opportunity_claims ADD COLUMN IF NOT EXISTS external_submission_endpoint TEXT`);
    await client.query(`ALTER TABLE opportunity_claims ADD COLUMN IF NOT EXISTS external_reference VARCHAR(255)`);
    await client.query(`ALTER TABLE opportunity_claims ADD COLUMN IF NOT EXISTS payout_transaction_id VARCHAR(255)`);
    await client.query(`ALTER TABLE opportunity_claims ADD COLUMN IF NOT EXISTS reconciliation_status VARCHAR(32) NOT NULL DEFAULT 'UNRECONCILED'`);
    await client.query(`ALTER TABLE financial_ledger ADD COLUMN IF NOT EXISTS external_reference VARCHAR(255)`);
    await client.query(`ALTER TABLE financial_ledger ADD COLUMN IF NOT EXISTS payout_transaction_id VARCHAR(255)`);
    await client.query(`ALTER TABLE daily_metrics ADD COLUMN IF NOT EXISTS autonomous_completed_count INTEGER NOT NULL DEFAULT 0`);
    await client.query(`ALTER TABLE daily_metrics ADD COLUMN IF NOT EXISTS autonomous_completion_rate NUMERIC(5, 2) NOT NULL DEFAULT 0.0`);
    await client.query(`ALTER TABLE daily_metrics ADD COLUMN IF NOT EXISTS bank_cleared_usd NUMERIC(10, 2) NOT NULL DEFAULT 0.0`);
    await client.query(`ALTER TABLE daily_metrics ADD COLUMN IF NOT EXISTS platform_cleared_usd NUMERIC(10, 2) NOT NULL DEFAULT 0.0`);

    // Funding Classification & Provider Machine Verification Migrations
    await client.query(`ALTER TABLE opportunities ADD COLUMN IF NOT EXISTS funding_class VARCHAR(32) NOT NULL DEFAULT 'UNVERIFIED_BOUNTY'`);
    await client.query(`ALTER TABLE opportunities ADD COLUMN IF NOT EXISTS provider_bounty_id VARCHAR(255)`);
    await client.query(`ALTER TABLE opportunities ADD COLUMN IF NOT EXISTS provider_status VARCHAR(64)`);
    await client.query(`ALTER TABLE opportunities ADD COLUMN IF NOT EXISTS sponsor_identity VARCHAR(255)`);
    await client.query(`ALTER TABLE opportunities ADD COLUMN IF NOT EXISTS payment_condition TEXT`);
    await client.query(`ALTER TABLE opportunities ADD COLUMN IF NOT EXISTS authoritative_evidence_url TEXT`);
    await client.query(`ALTER TABLE opportunities ADD COLUMN IF NOT EXISTS payer_reputation_passes BOOLEAN DEFAULT FALSE`);

    // Post-PR Lifecycle, Revision Loop & Provider Claim Tracking Migrations
    await client.query(`ALTER TABLE opportunity_claims ADD COLUMN IF NOT EXISTS revision_count INTEGER DEFAULT 0`);
    await client.query(`ALTER TABLE opportunity_claims ADD COLUMN IF NOT EXISTS current_head_sha VARCHAR(64)`);
    await client.query(`ALTER TABLE opportunity_claims ADD COLUMN IF NOT EXISTS last_processed_head_sha VARCHAR(64)`);
    await client.query(`ALTER TABLE opportunity_claims ADD COLUMN IF NOT EXISTS last_ci_status VARCHAR(32) DEFAULT 'UNKNOWN'`);
    await client.query(`ALTER TABLE opportunity_claims ADD COLUMN IF NOT EXISTS last_ci_checked_at TIMESTAMPTZ`);
    await client.query(`ALTER TABLE opportunity_claims ADD COLUMN IF NOT EXISTS last_processed_review_id VARCHAR(64)`);
    await client.query(`ALTER TABLE opportunity_claims ADD COLUMN IF NOT EXISTS last_processed_comment_id VARCHAR(64)`);
    await client.query(`ALTER TABLE opportunity_claims ADD COLUMN IF NOT EXISTS last_feedback_hash VARCHAR(64)`);
    await client.query(`ALTER TABLE opportunity_claims ADD COLUMN IF NOT EXISTS provider_claim_status VARCHAR(32) DEFAULT 'UNSUBMITTED'`);
    await client.query(`ALTER TABLE opportunity_claims ADD COLUMN IF NOT EXISTS provider_claim_reference VARCHAR(255)`);
    await client.query(`ALTER TABLE opportunity_claims ADD COLUMN IF NOT EXISTS provider_claim_url TEXT`);
    await client.query(`ALTER TABLE opportunity_claims ADD COLUMN IF NOT EXISTS provider_claim_submitted_at TIMESTAMPTZ`);
    await client.query(`ALTER TABLE opportunity_claims ADD COLUMN IF NOT EXISTS provider_claim_verified_at TIMESTAMPTZ`);
    await client.query(`ALTER TABLE opportunity_claims ADD COLUMN IF NOT EXISTS post_pr_lock_owner VARCHAR(64)`);
    await client.query(`ALTER TABLE opportunity_claims ADD COLUMN IF NOT EXISTS post_pr_lock_expires_at TIMESTAMPTZ`);

    // ══════════════════════════════════════════════════════════════════
    // SALES ENGINE SCHEMA (Isolated from Hunter — separate tables)
    // MVP: One genuine FSI Digital sale via real PayPal PAYMENT.CAPTURE.COMPLETED
    // ══════════════════════════════════════════════════════════════════

    await client.query(`
      -- Products catalog
      CREATE TABLE IF NOT EXISTS sales_products (
        id VARCHAR(64) PRIMARY KEY,
        name VARCHAR(255) NOT NULL,
        slug VARCHAR(64) UNIQUE NOT NULL,
        status VARCHAR(16) NOT NULL DEFAULT 'DISABLED',
        sales_enabled BOOLEAN NOT NULL DEFAULT FALSE,
        description TEXT,
        website_url TEXT,
        store_url TEXT,
        default_currency VARCHAR(8) NOT NULL DEFAULT 'CAD',
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      );

      -- Product knowledge (crawled facts require owner approval)
      CREATE TABLE IF NOT EXISTS sales_product_knowledge (
        id VARCHAR(64) PRIMARY KEY,
        product_id VARCHAR(64) NOT NULL REFERENCES sales_products(id) ON DELETE CASCADE,
        url TEXT NOT NULL,
        title VARCHAR(512) NOT NULL,
        content_type VARCHAR(32) NOT NULL,
        topic VARCHAR(255),
        country VARCHAR(8),
        province_state VARCHAR(64),
        industry VARCHAR(128),
        eligibility TEXT,
        pricing VARCHAR(255),
        free_or_paid VARCHAR(8) NOT NULL DEFAULT 'FREE',
        call_to_action TEXT,
        content_summary TEXT,
        source_evidence TEXT,
        approval_status VARCHAR(16) NOT NULL DEFAULT 'CRAWLED',
        crawled_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      );
      CREATE INDEX IF NOT EXISTS idx_spk_product ON sales_product_knowledge(product_id);
      CREATE INDEX IF NOT EXISTS idx_spk_approval ON sales_product_knowledge(approval_status);

      -- Prospects (minimal CRM)
      CREATE TABLE IF NOT EXISTS sales_prospects (
        id VARCHAR(64) PRIMARY KEY,
        source VARCHAR(32) NOT NULL,
        consent_status VARCHAR(16) NOT NULL DEFAULT 'IMPLICIT',
        email VARCHAR(255),
        name VARCHAR(255),
        company VARCHAR(255),
        country VARCHAR(8),
        industry VARCHAR(128),
        company_size VARCHAR(32),
        need TEXT,
        product_interest VARCHAR(64),
        intent_score NUMERIC(5, 2) NOT NULL DEFAULT 0,
        qualification_score NUMERIC(5, 2) NOT NULL DEFAULT 0,
        sales_score NUMERIC(5, 2) NOT NULL DEFAULT 0,
        conversation_state VARCHAR(32) NOT NULL DEFAULT 'NEW',
        last_contact_at TIMESTAMPTZ,
        next_followup_at TIMESTAMPTZ,
        total_followups INTEGER NOT NULL DEFAULT 0,
        max_followups_reached BOOLEAN NOT NULL DEFAULT FALSE,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      );
      CREATE INDEX IF NOT EXISTS idx_sp_email ON sales_prospects(email);
      CREATE INDEX IF NOT EXISTS idx_sp_state ON sales_prospects(conversation_state);
      CREATE INDEX IF NOT EXISTS idx_sp_intent ON sales_prospects(intent_score DESC);

      -- Conversations
      CREATE TABLE IF NOT EXISTS sales_conversations (
        id VARCHAR(64) PRIMARY KEY,
        prospect_id VARCHAR(64) NOT NULL REFERENCES sales_prospects(id) ON DELETE CASCADE,
        product_id VARCHAR(64) REFERENCES sales_products(id) ON DELETE SET NULL,
        channel VARCHAR(32) NOT NULL,
        state VARCHAR(32) NOT NULL DEFAULT 'NEW',
        funnel_stage VARCHAR(32) NOT NULL DEFAULT 'DISCOVER',
        message_count INTEGER NOT NULL DEFAULT 0,
        last_message_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        agent_session_id VARCHAR(64) NOT NULL,
        summary TEXT,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      );
      CREATE INDEX IF NOT EXISTS idx_sc_prospect ON sales_conversations(prospect_id);
      CREATE INDEX IF NOT EXISTS idx_sc_state ON sales_conversations(state);

      -- Conversation messages
      CREATE TABLE IF NOT EXISTS sales_conversation_messages (
        id VARCHAR(64) PRIMARY KEY,
        conversation_id VARCHAR(64) NOT NULL REFERENCES sales_conversations(id) ON DELETE CASCADE,
        role VARCHAR(16) NOT NULL,
        content TEXT NOT NULL,
        metadata JSONB,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      );
      CREATE INDEX IF NOT EXISTS idx_scm_conv ON sales_conversation_messages(conversation_id);

      -- Orders (with full attribution)
      CREATE TABLE IF NOT EXISTS sales_orders (
        id VARCHAR(64) PRIMARY KEY,
        prospect_id VARCHAR(64) NOT NULL REFERENCES sales_prospects(id) ON DELETE CASCADE,
        product_id VARCHAR(64) NOT NULL REFERENCES sales_products(id) ON DELETE CASCADE,
        conversation_id VARCHAR(64) REFERENCES sales_conversations(id) ON DELETE SET NULL,
        opportunity_id VARCHAR(64),
        provider VARCHAR(16) NOT NULL,
        provider_transaction_id VARCHAR(255),
        provider_order_id VARCHAR(255),
        product_name VARCHAR(255) NOT NULL,
        amount NUMERIC(10, 2) NOT NULL,
        currency VARCHAR(8) NOT NULL DEFAULT 'CAD',
        fees NUMERIC(10, 2) NOT NULL DEFAULT 0,
        net_amount NUMERIC(10, 2) NOT NULL,
        status VARCHAR(32) NOT NULL DEFAULT 'CREATED',
        payment_status VARCHAR(32) NOT NULL DEFAULT 'CHECKOUT_STARTED',
        checkout_url TEXT,
        first_touch_source VARCHAR(32),
        last_touch_source VARCHAR(32),
        source_conversation_id VARCHAR(64),
        agent_session_id VARCHAR(64),
        source_campaign VARCHAR(128),
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        confirmed_at TIMESTAMPTZ,
        refunded_at TIMESTAMPTZ
      );
      CREATE INDEX IF NOT EXISTS idx_so_prospect ON sales_orders(prospect_id);
      CREATE INDEX IF NOT EXISTS idx_so_status ON sales_orders(status);
      CREATE INDEX IF NOT EXISTS idx_so_provider_tx ON sales_orders(provider, provider_transaction_id);

      -- Revenue events (IMMUTABLE, APPEND-ONLY, EVENT-SOURCED)
      -- Net revenue is ALWAYS DERIVED from event history, never stored.
      -- UNIQUE constraint prevents double-counting even if webhook arrives multiple times.
      CREATE TABLE IF NOT EXISTS sales_revenue_events (
        id VARCHAR(64) PRIMARY KEY,
        order_id VARCHAR(64) NOT NULL REFERENCES sales_orders(id) ON DELETE CASCADE,
        product_id VARCHAR(64) NOT NULL REFERENCES sales_products(id) ON DELETE CASCADE,
        provider VARCHAR(16) NOT NULL,
        provider_transaction_id VARCHAR(255) NOT NULL,
        event_type VARCHAR(32) NOT NULL,
        amount NUMERIC(10, 2) NOT NULL,
        fees NUMERIC(10, 2) NOT NULL DEFAULT 0,
        net_amount NUMERIC(10, 2) NOT NULL,
        currency VARCHAR(8) NOT NULL DEFAULT 'CAD',
        prospect_id VARCHAR(64),
        conversation_id VARCHAR(64),
        agent_session_id VARCHAR(64),
        channel VARCHAR(32),
        campaign VARCHAR(128),
        verified_at TIMESTAMPTZ NOT NULL,
        verification_method VARCHAR(16) NOT NULL,
        webhook_event_id VARCHAR(255),
        notes TEXT,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      );
      CREATE UNIQUE INDEX IF NOT EXISTS idx_sre_idempotency
        ON sales_revenue_events(provider, provider_transaction_id, event_type);
      CREATE INDEX IF NOT EXISTS idx_sre_order ON sales_revenue_events(order_id);
      CREATE INDEX IF NOT EXISTS idx_sre_product ON sales_revenue_events(product_id);
      CREATE INDEX IF NOT EXISTS idx_sre_webhook ON sales_revenue_events(webhook_event_id);

      -- Objections
      CREATE TABLE IF NOT EXISTS sales_objections (
        id VARCHAR(64) PRIMARY KEY,
        conversation_id VARCHAR(64) NOT NULL REFERENCES sales_conversations(id) ON DELETE CASCADE,
        prospect_id VARCHAR(64) NOT NULL REFERENCES sales_prospects(id) ON DELETE CASCADE,
        category VARCHAR(32) NOT NULL,
        original_message TEXT NOT NULL,
        agent_response TEXT NOT NULL,
        resolved BOOLEAN NOT NULL DEFAULT FALSE,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      );

      -- Follow-ups (configurable, policy-driven)
      CREATE TABLE IF NOT EXISTS sales_followups (
        id VARCHAR(64) PRIMARY KEY,
        prospect_id VARCHAR(64) NOT NULL REFERENCES sales_prospects(id) ON DELETE CASCADE,
        conversation_id VARCHAR(64) REFERENCES sales_conversations(id) ON DELETE SET NULL,
        channel VARCHAR(32) NOT NULL,
        scheduled_at TIMESTAMPTZ NOT NULL,
        sent_at TIMESTAMPTZ,
        status VARCHAR(16) NOT NULL DEFAULT 'SCHEDULED',
        sequence_step INTEGER NOT NULL DEFAULT 0,
        message_variant_id VARCHAR(64),
        subject VARCHAR(255),
        content TEXT NOT NULL,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      );
      CREATE INDEX IF NOT EXISTS idx_sf_prospect ON sales_followups(prospect_id);
      CREATE INDEX IF NOT EXISTS idx_sf_status ON sales_followups(status, scheduled_at);

      -- Sales settings (separate from Hunter system_settings)
      CREATE TABLE IF NOT EXISTS sales_settings (
        id VARCHAR(32) PRIMARY KEY,
        fsi_digital_enabled BOOLEAN NOT NULL DEFAULT TRUE,
        twingenie_enabled BOOLEAN NOT NULL DEFAULT TRUE,
        twingenie_public_status VARCHAR(16) NOT NULL DEFAULT 'PRELAUNCH',
        sales_mode VARCHAR(32) NOT NULL DEFAULT 'SALES_DRY_RUN',
        acquisition_mode VARCHAR(16) NOT NULL DEFAULT 'INBOUND',
        sales_agent_paused BOOLEAN NOT NULL DEFAULT FALSE,
        max_new_prospects_per_day INTEGER NOT NULL DEFAULT 50,
        max_outbound_conversations_per_day INTEGER NOT NULL DEFAULT 0,
        max_followups_per_day INTEGER NOT NULL DEFAULT 10,
        max_messages_per_prospect INTEGER NOT NULL DEFAULT 20,
        max_ai_spend_per_day NUMERIC(10, 2) NOT NULL DEFAULT 5.00,
        followup_enabled BOOLEAN NOT NULL DEFAULT FALSE,
        cost_governor_enabled BOOLEAN NOT NULL DEFAULT TRUE,
        cost_governor_min_sample_size INTEGER NOT NULL DEFAULT 20,
        cost_governor_min_observation_days INTEGER NOT NULL DEFAULT 7,
        alert_webhook_url TEXT,
        updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      );

      -- Channel configuration
      CREATE TABLE IF NOT EXISTS sales_channel_config (
        id VARCHAR(64) PRIMARY KEY,
        channel_type VARCHAR(32) UNIQUE NOT NULL,
        name VARCHAR(128) NOT NULL,
        enabled BOOLEAN NOT NULL DEFAULT FALSE,
        can_discover BOOLEAN NOT NULL DEFAULT FALSE,
        can_contact BOOLEAN NOT NULL DEFAULT FALSE,
        can_follow_up BOOLEAN NOT NULL DEFAULT FALSE,
        automation_allowed BOOLEAN NOT NULL DEFAULT FALSE,
        rate_limit INTEGER NOT NULL DEFAULT 50,
        consent_requirement VARCHAR(16) NOT NULL DEFAULT 'OPT_IN',
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      );

      -- AI cost tracking
      CREATE TABLE IF NOT EXISTS sales_ai_cost_log (
        id VARCHAR(64) PRIMARY KEY,
        timestamp TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        model VARCHAR(64) NOT NULL,
        tokens_input INTEGER NOT NULL DEFAULT 0,
        tokens_output INTEGER NOT NULL DEFAULT 0,
        cost NUMERIC(10, 6) NOT NULL DEFAULT 0,
        purpose VARCHAR(64) NOT NULL,
        prospect_id VARCHAR(64),
        conversation_id VARCHAR(64)
      );
      CREATE INDEX IF NOT EXISTS idx_sacl_timestamp ON sales_ai_cost_log(timestamp);

      -- Sales alerts
      CREATE TABLE IF NOT EXISTS sales_alerts (
        id VARCHAR(64) PRIMARY KEY,
        timestamp TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        severity VARCHAR(16) NOT NULL,
        alert_type VARCHAR(32) NOT NULL,
        title VARCHAR(255) NOT NULL,
        details TEXT NOT NULL,
        product_id VARCHAR(64),
        prospect_id VARCHAR(64),
        order_id VARCHAR(64),
        acknowledged BOOLEAN NOT NULL DEFAULT FALSE,
        acknowledged_at TIMESTAMPTZ
      );
      CREATE INDEX IF NOT EXISTS idx_sa_type ON sales_alerts(alert_type);

      -- Sales daily metrics
      CREATE TABLE IF NOT EXISTS sales_daily_metrics (
        date DATE PRIMARY KEY,
        prospects_discovered INTEGER NOT NULL DEFAULT 0,
        prospects_qualified INTEGER NOT NULL DEFAULT 0,
        conversations INTEGER NOT NULL DEFAULT 0,
        product_recommendations INTEGER NOT NULL DEFAULT 0,
        checkout_starts INTEGER NOT NULL DEFAULT 0,
        checkout_abandoned INTEGER NOT NULL DEFAULT 0,
        purchases INTEGER NOT NULL DEFAULT 0,
        refunds INTEGER NOT NULL DEFAULT 0,
        chargebacks INTEGER NOT NULL DEFAULT 0,
        gross_revenue NUMERIC(10, 2) NOT NULL DEFAULT 0,
        fees NUMERIC(10, 2) NOT NULL DEFAULT 0,
        net_revenue NUMERIC(10, 2) NOT NULL DEFAULT 0,
        ai_cost NUMERIC(10, 2) NOT NULL DEFAULT 0,
        total_cost NUMERIC(10, 2) NOT NULL DEFAULT 0,
        net_contribution NUMERIC(10, 2) NOT NULL DEFAULT 0
      );
    `);

    // Migrations for executor PR proof and delta test tracking
    await client.query(`ALTER TABLE opportunity_claims ADD COLUMN IF NOT EXISTS github_pr_url TEXT;`);
    await client.query(`ALTER TABLE opportunity_claims ADD COLUMN IF NOT EXISTS github_pr_id BIGINT;`);
    await client.query(`ALTER TABLE opportunity_claims ADD COLUMN IF NOT EXISTS github_pr_number INTEGER;`);
    await client.query(`ALTER TABLE opportunity_claims ADD COLUMN IF NOT EXISTS commit_sha TEXT;`);
    await client.query(`ALTER TABLE opportunity_claims ADD COLUMN IF NOT EXISTS baseline_failures_count INTEGER DEFAULT 0;`);
    await client.query(`ALTER TABLE opportunity_claims ADD COLUMN IF NOT EXISTS post_patch_failures_count INTEGER DEFAULT 0;`);
    await client.query(`ALTER TABLE opportunity_claims ADD COLUMN IF NOT EXISTS diff_lines_changed INTEGER DEFAULT 0;`);
    await client.query(`ALTER TABLE opportunity_claims ADD COLUMN IF NOT EXISTS diff_files_changed INTEGER DEFAULT 0;`);
    await client.query(`ALTER TABLE opportunity_claims ADD COLUMN IF NOT EXISTS maintainer_feedback TEXT;`);

    console.log('[PostgreSQL] Sales Engine schema initialized successfully.');

    // ══════════════════════════════════════════════════════════════════
    // FSI FUNDING INTELLIGENCE ENGINE SCHEMA
    // Database-backed versioned funding program registry & telemetry
    // ══════════════════════════════════════════════════════════════════
    await client.query(`
      CREATE TABLE IF NOT EXISTS funding_programs (
        id VARCHAR(64) PRIMARY KEY,
        program_name VARCHAR(255) NOT NULL,
        provider VARCHAR(255) NOT NULL,
        program_type VARCHAR(32) NOT NULL,
        jurisdiction VARCHAR(64) NOT NULL,
        provinces_or_states JSONB,
        currency VARCHAR(8) NOT NULL DEFAULT 'CAD',
        status VARCHAR(32) NOT NULL,
        intake_open_at TIMESTAMPTZ,
        intake_close_at TIMESTAMPTZ,
        next_intake_known TEXT,
        funding_min NUMERIC(12, 2) NOT NULL DEFAULT 0,
        funding_max NUMERIC(12, 2) NOT NULL DEFAULT 0,
        official_source_url TEXT NOT NULL,
        eligibility_rules JSONB NOT NULL DEFAULT '{}',
        eligible_costs JSONB NOT NULL DEFAULT '[]',
        official_required_documents JSONB NOT NULL DEFAULT '[]',
        verification_status VARCHAR(32) NOT NULL DEFAULT 'OFFICIAL_VERIFIED',
        last_verified_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        source_updated_at TIMESTAMPTZ,
        source_hash VARCHAR(64),
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      );

      ALTER TABLE funding_programs ADD COLUMN IF NOT EXISTS official_required_documents JSONB DEFAULT '[]';

      CREATE INDEX IF NOT EXISTS idx_funding_programs_status ON funding_programs(status);
      CREATE INDEX IF NOT EXISTS idx_funding_programs_type ON funding_programs(program_type);
      CREATE INDEX IF NOT EXISTS idx_funding_programs_jurisdiction ON funding_programs(jurisdiction);
      CREATE INDEX IF NOT EXISTS idx_funding_programs_verification ON funding_programs(verification_status);

      CREATE TABLE IF NOT EXISTS funding_intelligence_queries (
        id VARCHAR(64) PRIMARY KEY,
        client_type VARCHAR(32) NOT NULL,
        company_profile JSONB NOT NULL,
        matches_count INTEGER NOT NULL DEFAULT 0,
        gemini_called BOOLEAN NOT NULL DEFAULT FALSE,
        cost_usd NUMERIC(8, 4) NOT NULL DEFAULT 0,
        revenue_usd NUMERIC(8, 4) NOT NULL DEFAULT 0,
        ip_hash VARCHAR(64),
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      );
      CREATE INDEX IF NOT EXISTS idx_fiq_client_type ON funding_intelligence_queries(client_type);
      CREATE INDEX IF NOT EXISTS idx_fiq_created ON funding_intelligence_queries(created_at);

      CREATE TABLE IF NOT EXISTS funding_api_entitlements (
        id VARCHAR(64) PRIMARY KEY,
        client_name VARCHAR(255) NOT NULL,
        key_hash VARCHAR(64) UNIQUE NOT NULL,
        plan VARCHAR(32) NOT NULL DEFAULT 'FREE',
        monthly_quota INTEGER NOT NULL DEFAULT 100,
        rate_limit_per_min INTEGER NOT NULL DEFAULT 30,
        enabled BOOLEAN NOT NULL DEFAULT TRUE,
        billing_customer_id VARCHAR(255),
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        last_used_at TIMESTAMPTZ
      );
      CREATE INDEX IF NOT EXISTS idx_fae_key_hash ON funding_api_entitlements(key_hash);
    `);

    console.log('[PostgreSQL] FSI Funding Intelligence schema initialized successfully.');

  } finally {
    client.release();
  }
}

/**
 * Seed clean production data for autonomous execution mode.
 * Uses UPSERT (ON CONFLICT DO NOTHING) for idempotent re-runs.
 *
 * CRITICAL DEFAULTS:
 *   live_execution_enabled = TRUE (live execution active)
 *   auto_execution_enabled = TRUE (autonomous zero-touch claims)
 *   execution_emergency_stop = FALSE (not halted)
 *   dry_run_mode = FALSE (real PRs submitted)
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

  // 2. System Settings — Execution-ENABLED defaults for zero-touch mode
  await pool.query(`
    INSERT INTO system_settings (
      id, dry_run_mode, live_execution_enabled, auto_execution_enabled,
      execution_emergency_stop, research_enabled, daily_benchmark_usd, continuous_hunting_enabled,
      scan_interval_seconds, auto_execution_p0_only, max_execution_time_minutes,
      tier3_ai_model_enabled
    ) VALUES (
      'settings-global', FALSE, TRUE, TRUE,
      FALSE, TRUE, 1000.0, TRUE,
      120, FALSE, 10, TRUE
    ) ON CONFLICT (id) DO UPDATE SET
      auto_execution_enabled = TRUE,
      execution_emergency_stop = FALSE,
      live_execution_enabled = TRUE,
      dry_run_mode = FALSE,
      updated_at = NOW()
  `);

  // 3. Source Adapters — register if missing, preserve existing status
  const adapters = [
    { id: 'adapter-settlement', name: 'FTC Settlement Adapter', category: 'SETTLEMENT_UNCLAIMED', domain: 'ftc.gov' },
    { id: 'adapter-bounty', name: 'GitHub Security Advisory Adapter', category: 'BOUNTY_SECURITY', domain: 'api.github.com' },
    { id: 'adapter-live-bounties', name: 'Live Security Bounty Adapter', category: 'BOUNTY_SECURITY', domain: 'api.github.com' },
    { id: 'adapter-live-settlements', name: 'Live Settlement Public Adapter', category: 'SETTLEMENT_UNCLAIMED', domain: 'ftc.gov' },
    { id: 'adapter-rebate', name: 'Developer Rebate Adapter', category: 'REBATE_PROMOTION', domain: 'developers.google.com' },
    { id: 'adapter-microtask', name: 'MicroTask Adapter', category: 'MICRO_TASK', domain: 'commonvoice.mozilla.org' },
    { id: 'adapter-competition', name: 'Competition Adapter', category: 'COMPETITION_PRIZE', domain: 'kaggle.com' },
    { id: 'adapter-algora-funded', name: 'Algora & Funded Issue Research Adapter', category: 'BOUNTY_SECURITY', domain: 'algora.io' },
    { id: 'adapter-multi-platform', name: 'Multi-Platform Funded Bounty Scanner', category: 'BOUNTY_SECURITY', domain: 'github.com' },
  ];

  for (const a of adapters) {
    await pool.query(`
      INSERT INTO source_adapters (id, name, category, source_domain, status)
      VALUES ($1, $2, $3, $4, 'ACTIVE')
      ON CONFLICT (id) DO UPDATE SET updated_at = NOW()
    `, [a.id, a.name, a.category, a.domain]);
  }

  // 4. Today's Daily Metrics (UPSERT — creates row for each new day)
  await pool.query(`
    INSERT INTO daily_metrics (date, target_benchmark_usd)
    VALUES (CURRENT_DATE, 1000.0)
    ON CONFLICT (date) DO NOTHING
  `);

  // 5. Audit log: record startup (NOT a forced research mode reset)
  await pool.query(`
    INSERT INTO audit_logs (id, timestamp, worker_name, action, target_id, actor, policy_check_result, reason, metadata)
    VALUES (
      'audit-startup-' || SUBSTRING(MD5(NOW()::TEXT) FROM 1 FOR 8),
      NOW(), 'SystemStartup', 'DAEMON_STARTED', 'settings-global',
      'AUTONOMOUS_AGENT', 'PASS',
      'System started in autonomous zero-touch execution mode. Adapters and settings preserved.',
      '{"phase": "startup", "executionMode": "AUTONOMOUS"}'
    ) ON CONFLICT DO NOTHING
  `);

  console.log('[PostgreSQL] Production seed complete (autonomous execution mode).');

  // ══════════════════════════════════════════════════════════════════
  // SALES ENGINE SEED DATA
  // ══════════════════════════════════════════════════════════════════

  // 1. FSI Digital product (LIVE — primary commercial property)
  await pool.query(`
    INSERT INTO sales_products (id, name, slug, status, sales_enabled, description, website_url, default_currency)
    VALUES (
      'product-fsi-digital',
      'FSI Digital',
      'fsi-digital',
      'LIVE',
      TRUE,
      'Canadian funding discovery platform. Helps businesses find grants, funding programs, and government support.',
      'https://www.fsidigital.ca',
      'CAD'
    ) ON CONFLICT (id) DO NOTHING
  `);

  // 2. TwinGenie product (PRELAUNCH — do not sell until explicitly enabled)
  await pool.query(`
    INSERT INTO sales_products (id, name, slug, status, sales_enabled, description, website_url, store_url, default_currency)
    VALUES (
      'product-twingenie',
      'TwinGenie',
      'twingenie',
      'PRELAUNCH',
      FALSE,
      'AI-powered mobile application. Currently in closed testing on Google Play.',
      'https://twingenie.app',
      NULL,
      'USD'
    ) ON CONFLICT (id) DO NOTHING
  `);

  // 3. Sales Settings — DRY_RUN mode, INBOUND only, follow-up disabled
  await pool.query(`
    INSERT INTO sales_settings (
      id, fsi_digital_enabled, twingenie_enabled, twingenie_public_status,
      sales_mode, acquisition_mode, sales_agent_paused,
      followup_enabled, cost_governor_enabled
    ) VALUES (
      'sales-settings-global',
      TRUE, TRUE, 'PRELAUNCH',
      'SALES_DRY_RUN', 'INBOUND', FALSE,
      FALSE, TRUE
    ) ON CONFLICT (id) DO UPDATE SET
      twingenie_public_status = 'PRELAUNCH',
      updated_at = NOW()
  `);

  // 4. Website chat channel (enabled — MVP inbound channel)
  await pool.query(`
    INSERT INTO sales_channel_config (id, channel_type, name, enabled, can_discover, can_contact, can_follow_up, automation_allowed, rate_limit, consent_requirement)
    VALUES ('channel-website-chat', 'WEBSITE_CHAT', 'Website Chat', TRUE, TRUE, TRUE, FALSE, TRUE, 100, 'IMPLICIT')
    ON CONFLICT (id) DO NOTHING
  `);

  // 5. Today's sales daily metrics
  await pool.query(`
    INSERT INTO sales_daily_metrics (date) VALUES (CURRENT_DATE) ON CONFLICT (date) DO NOTHING
  `);

  console.log('[PostgreSQL] Sales Engine seed complete (DRY_RUN mode).');

  // ══════════════════════════════════════════════════════════════════
  // FSI FUNDING INTELLIGENCE SEED DATA
  // Authoritative verified funding programs
  // ══════════════════════════════════════════════════════════════════
  for (const prog of VERIFIED_FUNDING_SEEDS) {
    await pool.query(`
      INSERT INTO funding_programs (
        id, program_name, provider, program_type, jurisdiction,
        provinces_or_states, currency, status, intake_open_at,
        intake_close_at, next_intake_known, funding_min, funding_max,
        official_source_url, eligibility_rules, eligible_costs,
        official_required_documents, verification_status, last_verified_at
      ) VALUES (
        $1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15, $16, $17, $18, $19
      ) ON CONFLICT (id) DO UPDATE SET
        program_name = EXCLUDED.program_name,
        provider = EXCLUDED.provider,
        program_type = EXCLUDED.program_type,
        jurisdiction = EXCLUDED.jurisdiction,
        provinces_or_states = EXCLUDED.provinces_or_states,
        currency = EXCLUDED.currency,
        status = EXCLUDED.status,
        intake_open_at = EXCLUDED.intake_open_at,
        intake_close_at = EXCLUDED.intake_close_at,
        next_intake_known = EXCLUDED.next_intake_known,
        funding_min = EXCLUDED.funding_min,
        funding_max = EXCLUDED.funding_max,
        official_source_url = EXCLUDED.official_source_url,
        eligibility_rules = EXCLUDED.eligibility_rules,
        eligible_costs = EXCLUDED.eligible_costs,
        official_required_documents = EXCLUDED.official_required_documents,
        verification_status = EXCLUDED.verification_status,
        last_verified_at = EXCLUDED.last_verified_at,
        updated_at = NOW()
      WHERE EXCLUDED.last_verified_at >= funding_programs.last_verified_at;
    `, [
      prog.id,
      prog.programName,
      prog.provider,
      prog.programType,
      prog.jurisdiction,
      prog.provincesOrStates ? JSON.stringify(prog.provincesOrStates) : null,
      prog.currency,
      prog.status,
      prog.intakeOpenAt || null,
      prog.intakeCloseAt || null,
      prog.nextIntakeKnown || null,
      prog.fundingMin,
      prog.fundingMax,
      prog.officialSourceUrl,
      JSON.stringify(prog.eligibilityRules),
      JSON.stringify(prog.eligibleCosts),
      JSON.stringify(prog.officialRequiredDocuments || []),
      prog.verificationStatus,
      prog.lastVerifiedAt,
    ]);
  }

  console.log('[PostgreSQL] FSI Funding Intelligence seed complete.');
}
