/**
 * Empirical Metrics & Live Funnel Analytics Engine
 * Computes observed real-world performance statistics from actual database records
 */

import { getDb } from '../db';

export interface EmpiricalFunnelStats {
  totalDiscovered: number;
  legitimateFiltered: number;
  scamsIntercepted: number;
  totalClaimsAttempted: number;
  autonomousCompleted: number;
  humanRequiredExceptions: number;
  empiricalAutonomousRate: number; // (autonomousCompleted / max(1, totalClaimsAttempted)) * 100
  clearedCashUsd: number;
  pendingCashUsd: number;
  railBreakdown: {
    paypalUsd: number;
    bankUsd: number;
    platformUsd: number;
  };
}

export class EmpiricalMetricsEngine {
  /**
   * Calculates actual observed metrics strictly from database records
   */
  public static async calculateFunnel(): Promise<EmpiricalFunnelStats> {
    const db = getDb();

    // 1. Ingestion totals
    const totalDiscovered = (await db.queryOne('SELECT COUNT(*) as count FROM opportunities'))?.count || 0;
    const scamsIntercepted = (await db.queryOne("SELECT COUNT(*) as count FROM opportunities WHERE status = 'SCAM_SUSPECTED'"))?.count || 0;
    const legitimateFiltered = Math.max(0, totalDiscovered - scamsIntercepted);

    // 2. Claims distribution
    const autonomousCompleted = (await db.queryOne(`
      SELECT COUNT(*) as count FROM opportunity_claims
      WHERE execution_status = 'SUCCESS' AND execution_mode IN ('LIVE', 'DRY_RUN')
    `))?.count || 0;

    const humanRequiredExceptions = (await db.queryOne(`
      SELECT COUNT(*) as count FROM opportunities
      WHERE status = 'HUMAN_REQUIRED'
    `))?.count || 0;

    const totalExecutable = autonomousCompleted + humanRequiredExceptions;
    const empiricalAutonomousRate = totalExecutable > 0
      ? Number(((autonomousCompleted / totalExecutable) * 100).toFixed(1))
      : 0.0;

    // 3. Financial ledger totals
    const confirmedLedger = await db.queryOne(`
      SELECT SUM(net_usd_equivalent) as total FROM financial_ledger
      WHERE bucket = 'RECEIVED_CONFIRMED'
    `);
    const clearedCashUsd = Number((confirmedLedger?.total || 0).toFixed(2));

    const pendingLedger = await db.queryOne(`
      SELECT SUM(net_usd_equivalent) as total FROM financial_ledger
      WHERE bucket = 'PENDING_VALUE'
    `);
    const pendingCashUsd = Number((pendingLedger?.total || 0).toFixed(2));

    // 4. Specific Native Rail Breakdowns
    const paypalTotal = (await db.queryOne(`
      SELECT SUM(net_usd_equivalent) as total FROM financial_ledger
      WHERE bucket = 'RECEIVED_CONFIRMED' AND payout_method = 'PAYPAL'
    `))?.total || 0;

    const bankTotal = (await db.queryOne(`
      SELECT SUM(net_usd_equivalent) as total FROM financial_ledger
      WHERE bucket = 'RECEIVED_CONFIRMED' AND payout_method IN ('BANK_TRANSFER', 'ACH', 'WIRE')
    `))?.total || 0;

    const platformTotal = (await db.queryOne(`
      SELECT SUM(net_usd_equivalent) as total FROM financial_ledger
      WHERE bucket = 'RECEIVED_CONFIRMED' AND payout_method NOT IN ('PAYPAL', 'BANK_TRANSFER', 'ACH', 'WIRE')
    `))?.total || 0;

    return {
      totalDiscovered,
      legitimateFiltered,
      scamsIntercepted,
      totalClaimsAttempted: totalExecutable,
      autonomousCompleted,
      humanRequiredExceptions,
      empiricalAutonomousRate,
      clearedCashUsd,
      pendingCashUsd,
      railBreakdown: {
        paypalUsd: Number(paypalTotal.toFixed(2)),
        bankUsd: Number(bankTotal.toFixed(2)),
        platformUsd: Number(platformTotal.toFixed(2)),
      },
    };
  }

  /**
   * Calculates the 11-stage opportunity lifecycle funnel:
   * DISCOVERED → MONEY_VERIFIED → QUALIFIED → READY → SOLVING → PATCH_VERIFIED
   * → PR_CREATED → CLAIM_RECOGNIZED → MERGED → PAYOUT_APPROVED → BANK_RECEIVED
   */
  public static async getOpportunityLifecycleFunnel(): Promise<{
    funnel: Array<{ stage: string; count: number; conversionPct: number }>;
    leakStage: string;
  }> {
    const db = getDb();

    const discovered = (await db.queryOne('SELECT COUNT(*) as count FROM opportunities'))?.count || 0;
    const moneyVerified = (await db.queryOne(`
      SELECT COUNT(*) as count FROM opportunities
      WHERE funding_class IN ('PREFUNDED_VERIFIED', 'PAYMENT_COMMITMENT_VERIFIED', 'GITCOIN_TASK')
         OR reward_amount > 0
    `))?.count || 0;
    const qualified = (await db.queryOne(`
      SELECT COUNT(*) as count FROM opportunities
      WHERE automation_status = 'AUTOMATION_ALLOWED'
    `))?.count || 0;
    const ready = (await db.queryOne(`
      SELECT COUNT(*) as count FROM opportunities
      WHERE status = 'READY'
    `))?.count || 0;
    const solving = (await db.queryOne(`
      SELECT COUNT(*) as count FROM opportunities
      WHERE status IN ('SOLVING', 'EXECUTING')
    `))?.count || 0;
    const patchVerified = (await db.queryOne(`
      SELECT COUNT(*) as count FROM opportunities
      WHERE status = 'PATCH_VERIFIED'
    `))?.count || 0;
    const prCreated = (await db.queryOne(`
      SELECT COUNT(*) as count FROM opportunity_claims
      WHERE github_pr_number IS NOT NULL
    `))?.count || 0;
    const claimRecognized = (await db.queryOne(`
      SELECT COUNT(*) as count FROM opportunity_claims
      WHERE execution_status = 'SUBMITTED'
    `))?.count || 0;
    const merged = (await db.queryOne(`
      SELECT COUNT(*) as count FROM opportunity_claims
      WHERE execution_status = 'MERGED'
    `))?.count || 0;
    const payoutApproved = (await db.queryOne(`
      SELECT COUNT(*) as count FROM opportunity_claims
      WHERE reconciliation_status = 'PENDING_PAYOUT'
    `))?.count || 0;
    const bankReceived = (await db.queryOne(`
      SELECT COUNT(*) as count FROM financial_ledger
      WHERE bucket = 'RECEIVED_CONFIRMED'
    `))?.count || 0;

    const rawStages = [
      { stage: 'DISCOVERED', count: Number(discovered) },
      { stage: 'MONEY_VERIFIED', count: Number(moneyVerified) },
      { stage: 'QUALIFIED', count: Number(qualified) },
      { stage: 'READY', count: Number(ready) },
      { stage: 'SOLVING', count: Number(solving) },
      { stage: 'PATCH_VERIFIED', count: Number(patchVerified) },
      { stage: 'PR_CREATED', count: Number(prCreated) },
      { stage: 'CLAIM_RECOGNIZED', count: Number(claimRecognized) },
      { stage: 'MERGED', count: Number(merged) },
      { stage: 'PAYOUT_APPROVED', count: Number(payoutApproved) },
      { stage: 'BANK_RECEIVED', count: Number(bankReceived) },
    ];

    let maxLeak = 0;
    let leakStage = 'NONE';
    const funnel = rawStages.map((step, idx) => {
      if (idx === 0) {
        return { ...step, conversionPct: 100.0 };
      }
      const prevCount = rawStages[idx - 1].count;
      const conv = prevCount > 0 ? Number(((step.count / prevCount) * 100).toFixed(1)) : 0.0;
      const dropOff = prevCount - step.count;
      if (dropOff > maxLeak) {
        maxLeak = dropOff;
        leakStage = `${rawStages[idx - 1].stage} -> ${step.stage}`;
      }
      return { ...step, conversionPct: conv };
    });

    return { funnel, leakStage };
  }
}
