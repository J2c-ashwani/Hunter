/**
 * Payout Monitor & Reconciliation Worker
 * System: Autonomous Zero-Cash Internet Opportunity Hunter & Cash Capture Agent
 */

import { getDb } from '../db';
import { PayPalPayoutRail } from '../payouts/paypal';
import { BankTransferPayoutRail } from '../payouts/bank';
import { PlatformBalancePayoutRail } from '../payouts/platform';
import { LedgerEngine } from '../engine/ledger';
import { PayoutMethodType } from '@/types';
import { randomUUID } from 'crypto';

export class PayoutMonitorWorker {
  private paypal = new PayPalPayoutRail();
  private bank = new BankTransferPayoutRail();
  private platform = new PlatformBalancePayoutRail();

  public async runReconciliationCycle(): Promise<{ reconciledCount: number; totalClearedUsd: number }> {
    const db = getDb();
    const now = new Date().toISOString();
    const todayStr = now.slice(0, 10);

    // Find pending payouts
    const pendingOpps = db.prepare(`
      SELECT o.*, c.id as claim_id, c.receipt_reference
      FROM opportunities o
      JOIN opportunity_claims c ON o.id = c.opportunity_id
      WHERE o.status = 'PAYOUT_PENDING' AND c.execution_status = 'SUCCESS'
    `).all() as any[];

    let reconciledCount = 0;
    let totalClearedUsd = 0;

    for (const opp of pendingOpps) {
      const ref = opp.receipt_reference || `REC-${opp.id}`;
      let result;

      switch (opp.payout_method) {
        case 'PAYPAL':
          result = await this.paypal.reconcilePayout(ref);
          break;
        case 'BANK_TRANSFER':
        case 'ACH':
          result = await this.bank.reconcilePayout(ref);
          break;
        case 'PLATFORM_BALANCE':
        default:
          result = await this.platform.reconcilePayout(ref);
          break;
      }

      if (result.matched) {
        const clearedAmount = result.clearedAmountUsd || opp.reward_amount;
        const fees = result.feesUsd || 0.0;
        const netUsd = Number((clearedAmount - fees).toFixed(2));

        // 1. Update Opportunity Status
        db.prepare(`
          UPDATE opportunities
          SET status = 'PAYOUT_CONFIRMED',
              status_reason = ?,
              updated_at = ?
          WHERE id = ?
        `).run(
          `Payout confirmed on ${opp.payout_method} (Trans ID: ${result.transactionId || ref}).`,
          now,
          opp.id
        );

        // 2. Record Confirmed Receipt in Financial Ledger
        LedgerEngine.recordEntry({
          claimId: opp.claim_id,
          opportunityId: opp.id,
          bucket: 'RECEIVED_CONFIRMED',
          grossAmount: clearedAmount,
          fees,
          currency: result.currency || 'USD',
          payoutMethod: opp.payout_method as PayoutMethodType,
          transactionReference: result.transactionId || ref,
          verifiedAt: now,
          notes: `Cleared payout reconciled via ${opp.payout_method} rail`,
        });

        // 3. Update Today's Daily Metrics & Specific Rails
        let paypalInc = 0;
        let bankInc = 0;
        let platformInc = 0;
        if (opp.payout_method === 'PAYPAL') paypalInc = netUsd;
        else if (opp.payout_method === 'BANK_TRANSFER' || opp.payout_method === 'ACH') bankInc = netUsd;
        else platformInc = netUsd;

        db.prepare(`
          UPDATE daily_metrics
          SET cash_captured_today_usd = cash_captured_today_usd + ?,
              verified_rewards_usd = verified_rewards_usd + ?,
              successful_claims = successful_claims + 1,
              autonomous_completed_count = autonomous_completed_count + 1,
              paypal_cleared_usd = paypal_cleared_usd + ?,
              bank_cleared_usd = bank_cleared_usd + ?,
              platform_cleared_usd = platform_cleared_usd + ?,
              autonomous_completion_rate = ROUND((CAST(autonomous_completed_count + 1 AS REAL) / MAX(1, successful_claims + 1)) * 100.0, 1)
          WHERE date = ?
        `).run(netUsd, netUsd, paypalInc, bankInc, platformInc, todayStr);

        // 4. Audit Log
        db.prepare(`
          INSERT INTO audit_logs (
            id, timestamp, worker_name, action, target_id, actor, policy_check_result, reason, metadata
          ) VALUES (?, ?, 'PayoutMonitorWorker', 'PAYOUT_CONFIRMED', ?, 'AUTONOMOUS_AGENT', 'PASS', ?, ?)
        `).run(
          `audit-${randomUUID().slice(0, 8)}`,
          now,
          opp.id,
          `Confirmed cleared receipt of $${netUsd} via ${opp.payout_method}`,
          JSON.stringify({ transactionId: result.transactionId, clearedAmount, netUsd })
        );

        reconciledCount += 1;
        totalClearedUsd += netUsd;
      }
    }

    return { reconciledCount, totalClearedUsd };
  }
}
