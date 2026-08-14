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
  public static calculateFunnel(): EmpiricalFunnelStats {
    const db = getDb();

    // 1. Ingestion totals
    const totalDiscovered = (db.prepare('SELECT COUNT(*) as count FROM opportunities').get() as any)?.count || 0;
    const scamsIntercepted = (db.prepare("SELECT COUNT(*) as count FROM opportunities WHERE status = 'SCAM_SUSPECTED'").get() as any)?.count || 0;
    const legitimateFiltered = Math.max(0, totalDiscovered - scamsIntercepted);

    // 2. Claims distribution
    const autonomousCompleted = (db.prepare(`
      SELECT COUNT(*) as count FROM opportunity_claims
      WHERE execution_status = 'SUCCESS' AND execution_mode IN ('LIVE', 'DRY_RUN')
    `).get() as any)?.count || 0;

    const humanRequiredExceptions = (db.prepare(`
      SELECT COUNT(*) as count FROM opportunities
      WHERE status = 'HUMAN_REQUIRED'
    `).get() as any)?.count || 0;

    const totalExecutable = autonomousCompleted + humanRequiredExceptions;
    const empiricalAutonomousRate = totalExecutable > 0
      ? Number(((autonomousCompleted / totalExecutable) * 100).toFixed(1))
      : 0.0;

    // 3. Financial ledger totals
    const confirmedLedger = db.prepare(`
      SELECT SUM(net_usd_equivalent) as total FROM financial_ledger
      WHERE bucket = 'RECEIVED_CONFIRMED'
    `).get() as any;
    const clearedCashUsd = Number((confirmedLedger?.total || 0).toFixed(2));

    const pendingLedger = db.prepare(`
      SELECT SUM(net_usd_equivalent) as total FROM financial_ledger
      WHERE bucket = 'PENDING_VALUE'
    `).get() as any;
    const pendingCashUsd = Number((pendingLedger?.total || 0).toFixed(2));

    // 4. Specific Native Rail Breakdowns
    const paypalTotal = (db.prepare(`
      SELECT SUM(net_usd_equivalent) as total FROM financial_ledger
      WHERE bucket = 'RECEIVED_CONFIRMED' AND payout_method = 'PAYPAL'
    `).get() as any)?.total || 0;

    const bankTotal = (db.prepare(`
      SELECT SUM(net_usd_equivalent) as total FROM financial_ledger
      WHERE bucket = 'RECEIVED_CONFIRMED' AND payout_method IN ('BANK_TRANSFER', 'ACH', 'WIRE')
    `).get() as any)?.total || 0;

    const platformTotal = (db.prepare(`
      SELECT SUM(net_usd_equivalent) as total FROM financial_ledger
      WHERE bucket = 'RECEIVED_CONFIRMED' AND payout_method NOT IN ('PAYPAL', 'BANK_TRANSFER', 'ACH', 'WIRE')
    `).get() as any)?.total || 0;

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
}
