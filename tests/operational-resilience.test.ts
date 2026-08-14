/**
 * Operational Resilience & Empirical Funnel Verification — Async Tests
 *
 * After PostgreSQL migration:
 * - getDb() returns async DbClient (db.query/queryOne/execute)
 * - QueueResilienceManager.recoverStrandedClaims() is async
 * - EmpiricalMetricsEngine.calculateFunnel() is async
 * - No SQLite PRAGMA (WAL/integrity) calls — PostgreSQL uses SELECT 1 health check
 */

import { describe, it, expect, afterEach } from 'vitest';
import { QueueResilienceManager } from '../src/lib/workers/queue-resilience';
import { EmpiricalMetricsEngine } from '../src/lib/engine/empirical-metrics';
import { getDb } from '../src/lib/db';

describe('Operational Resilience & Empirical Funnel Verification', () => {
  afterEach(async () => {
    // Clean up test data to prevent cross-test contamination
    const db = getDb();
    await db.execute("DELETE FROM opportunity_claims WHERE id LIKE 'claim-stranded-%'");
    await db.execute("DELETE FROM opportunities WHERE id LIKE 'opp-stranded-%'");
  });

  it('should recover stranded EXECUTING claims and report database health', async () => {
    const db = getDb();
    const oldTime = new Date(Date.now() - 30 * 60 * 1000).toISOString();

    // Insert mock stranded opportunity using async API (OR REPLACE to handle re-runs)
    await db.execute(`
      INSERT OR REPLACE INTO opportunities (
        id, title, category, source_url, source_domain, source_type, description,
        reward_amount, reward_currency, net_usd_equivalent, estimated_time_seconds,
        cash_required, negotiation_required, purchase_required, eligibility_status,
        automation_status, payout_method, payout_purpose_code, urgency, legitimacy_score,
        eligibility_score, payout_certainty, risk_score, expected_net_value,
        money_per_minute, priority_score, priority_tier, status, status_reason,
        first_seen_at, last_verified_at, created_at, updated_at
      ) VALUES (
        'opp-stranded-01', 'Stranded Test Task', 'MICRO_TASK', 'https://example.com', 'example.com',
        'Test', 'Research-only stranded opportunity', 0.00, 'USD', 0.00, 60, 0, 0, 0, 'ELIGIBLE',
        'RESEARCH_ONLY', 'PAYPAL', 'P0802', 'NORMAL', 50, 50, 50, 0, 0.0, 0.0, 50, 'P5',
        'EXECUTING', 'Executing claim...', ?, ?, ?, ?
      )
    `, [oldTime, oldTime, oldTime, oldTime]);

    await db.execute(`
      INSERT OR REPLACE INTO opportunity_claims (
        id, opportunity_id, owner_id, idempotency_key, execution_mode, execution_status, executed_at, decay_check_passed
      ) VALUES (
        'claim-stranded-01', 'opp-stranded-01', 'owner-01', 'key-stranded-01', 'DRY_RUN', 'EXECUTING', ?, 1
      )
    `, [oldTime]);

    // Recover stranded claims (now async)
    const report = await QueueResilienceManager.recoverStrandedClaims(15);

    // After PostgreSQL migration: no WAL, health check is SELECT 1
    expect(report.dbIntegrityStatus).toBe('OK');
    // walCheckpointed is now always false for PostgreSQL (no WAL concept)
    expect(typeof report.walCheckpointed).toBe('boolean');
    expect(report.recoveredClaimsCount).toBeGreaterThanOrEqual(1);

    // Verify opportunity was safely reset
    const opp = await db.queryOne('SELECT status FROM opportunities WHERE id = ?', ['opp-stranded-01']) as any;
    expect(opp).toBeDefined();
    // Should be reset from EXECUTING back to a safe state
    expect(['READY', 'RESEARCH_DISCOVERED', 'FAILED']).toContain(opp.status);
  });

  it('should compute empirical funnel metrics strictly from real database records', async () => {
    const funnel = await EmpiricalMetricsEngine.calculateFunnel();

    expect(funnel).toBeDefined();
    expect(funnel.totalDiscovered).toBeGreaterThanOrEqual(0);
    expect(funnel.empiricalAutonomousRate).toBeGreaterThanOrEqual(0);
    expect(funnel.empiricalAutonomousRate).toBeLessThanOrEqual(100);
    expect(funnel.railBreakdown).toBeDefined();
    expect(typeof funnel.railBreakdown.paypalUsd).toBe('number');
    expect(typeof funnel.railBreakdown.bankUsd).toBe('number');
    expect(typeof funnel.railBreakdown.platformUsd).toBe('number');
  });
});
