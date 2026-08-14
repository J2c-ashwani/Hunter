import { describe, it, expect } from 'vitest';
import { QueueResilienceManager } from '../src/lib/workers/queue-resilience';
import { EmpiricalMetricsEngine } from '../src/lib/engine/empirical-metrics';
import { getDb } from '../src/lib/db';

describe('Operational Resilience & Empirical Funnel Verification', () => {
  it('should verify database WAL integrity and recover stranded claims safely', () => {
    const db = getDb();
    const now = new Date().toISOString();
    const oldTime = new Date(Date.now() - 30 * 60 * 1000).toISOString(); // 30 mins ago

    // Insert mock stranded claim
    db.prepare(`
      INSERT OR REPLACE INTO opportunities (
        id, title, category, source_url, source_domain, source_type, description,
        reward_amount, reward_currency, net_usd_equivalent, estimated_time_seconds,
        cash_required, negotiation_required, purchase_required, eligibility_status,
        automation_status, payout_method, payout_purpose_code, deadline, urgency, legitimacy_score,
        eligibility_score, payout_certainty, risk_score, expected_net_value,
        money_per_minute, priority_score, priority_tier, status, status_reason,
        first_seen_at, last_verified_at, created_at, updated_at
      ) VALUES (
        'opp-stranded-01', 'Stranded Test Task', 'MICRO_TASK', 'https://example.com', 'example.com',
        'Test', 'Description', 15.00, 'USD', 15.00, 60, 0, 0, 0, 'ELIGIBLE',
        'AUTOMATION_ALLOWED', 'PAYPAL', 'P0803', NULL, 'NORMAL', 95, 95, 95, 0, 14.0, 14.0, 90, 'P0',
        'EXECUTING', 'Executing claim...', ?, ?, ?, ?
      )
    `).run(oldTime, oldTime, oldTime, oldTime);

    db.prepare(`
      INSERT OR REPLACE INTO opportunity_claims (
        id, opportunity_id, owner_id, idempotency_key, execution_mode, execution_status, executed_at, decay_check_passed
      ) VALUES (
        'claim-stranded-01', 'opp-stranded-01', 'owner-01', 'key-stranded-01', 'LIVE', 'EXECUTING', ?, 1
      )
    `).run(oldTime);

    const report = QueueResilienceManager.recoverStrandedClaims(15);

    expect(report.dbIntegrityStatus).toBe('ok');
    expect(report.walCheckpointed).toBe(true);
    expect(report.recoveredClaimsCount).toBeGreaterThanOrEqual(1);

    // Verify opportunity was safely reset to READY
    const opp = db.prepare('SELECT status FROM opportunities WHERE id = ?').get('opp-stranded-01') as any;
    expect(opp.status).toBe('READY');
  });

  it('should compute empirical funnel metrics strictly from real database records', () => {
    const funnel = EmpiricalMetricsEngine.calculateFunnel();

    expect(funnel.totalDiscovered).toBeGreaterThanOrEqual(0);
    expect(funnel.empiricalAutonomousRate).toBeGreaterThanOrEqual(0);
    expect(funnel.empiricalAutonomousRate).toBeLessThanOrEqual(100);
    expect(funnel.railBreakdown).toBeDefined();
    expect(typeof funnel.railBreakdown.paypalUsd).toBe('number');
    expect(typeof funnel.railBreakdown.bankUsd).toBe('number');
    expect(typeof funnel.railBreakdown.platformUsd).toBe('number');
  });
});
