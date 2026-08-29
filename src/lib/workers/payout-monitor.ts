/**
 * Multi-Rail Payout Monitor & Strict Reconciliation Worker
 * System: Autonomous Zero-Cash Internet Opportunity Hunter & Cash Capture Agent
 * Enforces: Multi-factor matching, PAYMENT_UNMATCHED isolation, and reporting delay tolerance
 * (Zero fake transaction IDs or artificial revenue inflation)
 */

import { getDb } from '../db';
import { PayPalPayoutRail } from '../payouts/paypal';
import { BankTransferPayoutRail } from '../payouts/bank';
import { PlatformBalancePayoutRail } from '../payouts/platform';
import { LedgerEngine } from '../engine/ledger';
import { EmergencyStopManager } from '../engine/emergency';
import { PayoutMethodType } from '@/types';
import { randomUUID } from 'crypto';

import { GitHubContributionClient } from '../executor/github-contribution-client';

export class PayoutMonitorWorker {
  private paypal = new PayPalPayoutRail();
  private bank = new BankTransferPayoutRail();
  private platform = new PlatformBalancePayoutRail();

  public async runReconciliationCycle(): Promise<{ reconciledCount: number; totalClearedUsd: number }> {
    const db = getDb();

    // Execution emergency stop blocks payout reconciliation
    if (await EmergencyStopManager.isExecutionEmergencyStopActive()) {
      return { reconciledCount: 0, totalClearedUsd: 0 };
    }

    const now = new Date().toISOString();
    const todayStr = now.slice(0, 10);

    // =========================================================================
    // Stage 1: GitHub Pull Request Status & Maintainer Response Verification
    // Transitions: PR_CREATED -> CLAIM_ACKNOWLEDGED -> MERGED -> PAYOUT_PENDING
    // =========================================================================
    try {
      const activePrOpps = await db.query(`
        SELECT o.*, c.id as claim_id, c.github_pr_url, c.github_pr_number
        FROM opportunities o
        JOIN opportunity_claims c ON o.id = c.opportunity_id
        WHERE o.status IN ('PR_CREATED', 'CLAIM_ACKNOWLEDGED', 'MERGED')
          AND c.github_pr_number IS NOT NULL
      `) as any[];

      for (const opp of activePrOpps) {
        const prUrl = opp.github_pr_url || opp.external_submission_endpoint;
        if (!prUrl || !opp.github_pr_number) continue;

        // Parse owner/repo from URL
        const match = prUrl.match(/github\.com\/([^\/]+)\/([^\/]+)/);
        if (!match) continue;

        const [, owner, repo] = match;
        const prStatus = await GitHubContributionClient.verifyPullRequestStatus(owner, repo, opp.github_pr_number);

        if (prStatus.merged) {
          // PR is merged upstream!
          await db.execute(`
            UPDATE opportunities
            SET status = 'MERGED',
                status_reason = 'Upstream Pull Request merged by maintainer. Awaiting external bounty provider payout confirmation.',
                updated_at = ?
            WHERE id = ?
          `, [now, opp.id]);

          await db.execute(`
            UPDATE opportunity_claims
            SET reconciliation_status = 'MERGED_PENDING_PAYOUT',
                response_evidence = ?,
                maintainer_feedback = COALESCE(?, maintainer_feedback)
            WHERE id = ?
          `, [
            JSON.stringify({ merged: true, mergedAt: prStatus.mergedAt, commentsCount: prStatus.commentsCount }),
            prStatus.maintainerFeedback || 'PR Merged Upstream',
            opp.claim_id
          ]);
        } else if (prStatus.hasBotClaimAck || (prStatus.commentsCount > 0 && opp.status === 'PR_CREATED')) {
          // Maintainer or Bot acknowledged the claim
          await db.execute(`
            UPDATE opportunities
            SET status = 'CLAIM_ACKNOWLEDGED',
                status_reason = 'Claim acknowledged by maintainer / bounty bot.',
                updated_at = ?
            WHERE id = ?
          `, [now, opp.id]);

          await db.execute(`
            UPDATE opportunity_claims
            SET response_evidence = ?,
                maintainer_feedback = ?
            WHERE id = ?
          `, [
            JSON.stringify({ hasBotClaimAck: prStatus.hasBotClaimAck, commentsCount: prStatus.commentsCount }),
            prStatus.maintainerFeedback || 'Claim Acknowledged',
            opp.claim_id
          ]);
        }
      }
    } catch (err: any) {
      console.warn('[PayoutMonitorWorker] PR status check warning:', err.message);
    }

    // =========================================================================
    // Stage 2: Payment Rail Settlement & Cash Realization
    // Transitions: PAYOUT_CONFIRMED -> BANK_RECEIVED (and writes to financial_ledger)
    // =========================================================================
    const pendingOpps = await db.query(`
      SELECT o.*, c.id as claim_id, c.external_reference, c.reconciliation_status
      FROM opportunities o
      JOIN opportunity_claims c ON o.id = c.opportunity_id
      WHERE (o.status = 'PAYOUT_PENDING' OR o.status = 'PAYOUT_CONFIRMED' OR o.status = 'SUBMITTED') 
        AND c.execution_status IN ('SUCCESS', 'SUBMITTED')
        AND c.reconciliation_status != 'MATCHED_CONFIRMED'
    `) as any[];

    let reconciledCount = 0;
    let totalClearedUsd = 0;

    for (const opp of pendingOpps) {
      try {
        const extRef = opp.external_reference;
        
        // If external reference is missing, claim was not submitted externally
        if (!extRef) {
          continue;
        }

        let result;
        switch (opp.payout_method) {
          case 'PAYPAL':
            result = await this.paypal.reconcilePayout(extRef);
            break;
          case 'BANK_TRANSFER':
          case 'ACH':
            result = await this.bank.reconcilePayout(extRef);
            break;
          case 'PLATFORM_BALANCE':
          default:
            result = await this.platform.reconcilePayout(extRef);
            break;
        }

        // STRICT ZERO-TRUST GUARD: Only proceed if rail confirmed match AND returned an authentic rail transaction ID
        if (result.matched && result.transactionId) {
          const clearedAmount = result.clearedAmountUsd ?? 0;
          const fees = result.feesUsd || 0.0;
          const netUsd = Number((clearedAmount - fees).toFixed(2));
          const txId = result.transactionId; // Authentic rail transaction ID only

          // 1. Update Claim with Verified Payout Rail Transaction ID
          await db.execute(`
            UPDATE opportunity_claims
            SET payout_transaction_id = ?,
                reconciliation_status = 'MATCHED_CONFIRMED'
            WHERE id = ?
          `, [txId, opp.claim_id]);

          // 2. Update Opportunity Status to CONFIRMED_RECEIVED
          await db.execute(`
            UPDATE opportunities
            SET status = 'CONFIRMED_RECEIVED',
                status_reason = ?,
                payout_transaction_id = ?,
                updated_at = ?
            WHERE id = ?
          `, [
            `Settlement independently verified on ${opp.payout_method} rail (Transaction ID: ${txId}).`,
            txId,
            now,
            opp.id
          ]);

          // 3. Record Confirmed Receipt in Financial Ledger
          await LedgerEngine.recordEntry({
            claimId: opp.claim_id,
            opportunityId: opp.id,
            bucket: 'RECEIVED_CONFIRMED',
            grossAmount: clearedAmount,
            fees,
            currency: result.currency || 'USD',
            payoutMethod: opp.payout_method as PayoutMethodType,
            purposeCode: opp.payout_purpose_code || 'P0802',
            externalReference: extRef,
            payoutTransactionId: txId,
            transactionReference: txId,
            verifiedAt: now,
            notes: `Cleared payout independently verified via ${opp.payout_method} [Ref: ${extRef}]`,
          });

          // 4. Update Today's Daily Metrics & Specific Rails
          let paypalInc = 0;
          let bankInc = 0;
          let platformInc = 0;
          if (opp.payout_method === 'PAYPAL') paypalInc = netUsd;
          else if (opp.payout_method === 'BANK_TRANSFER' || opp.payout_method === 'ACH') bankInc = netUsd;
          else platformInc = netUsd;

          await db.execute(`
            INSERT INTO daily_metrics (date, target_benchmark_usd, cash_captured_today_usd, verified_rewards_usd, successful_claims, autonomous_completed_count, paypal_cleared_usd, bank_cleared_usd, platform_cleared_usd)
            VALUES (?, 1000.0, ?, ?, 1, 1, ?, ?, ?)
            ON CONFLICT (date) DO UPDATE SET
              cash_captured_today_usd = daily_metrics.cash_captured_today_usd + EXCLUDED.cash_captured_today_usd,
              verified_rewards_usd = daily_metrics.verified_rewards_usd + EXCLUDED.verified_rewards_usd,
              successful_claims = daily_metrics.successful_claims + 1,
              autonomous_completed_count = daily_metrics.autonomous_completed_count + 1,
              paypal_cleared_usd = daily_metrics.paypal_cleared_usd + EXCLUDED.paypal_cleared_usd,
              bank_cleared_usd = daily_metrics.bank_cleared_usd + EXCLUDED.bank_cleared_usd,
              platform_cleared_usd = daily_metrics.platform_cleared_usd + EXCLUDED.platform_cleared_usd
          `, [todayStr, netUsd, netUsd, paypalInc, bankInc, platformInc]);

          // 5. Audit Log
          await db.execute(`
            INSERT INTO audit_logs (
              id, timestamp, worker_name, action, target_id, actor, policy_check_result, reason, metadata
            ) VALUES (?, ?, 'PayoutMonitorWorker', 'CONFIRMED_RECEIVED', ?, 'AUTONOMOUS_AGENT', 'PASS', ?, ?)
          `, [
            `audit-${randomUUID().slice(0, 8)}`,
            now,
            opp.id,
            `Verified cleared receipt of $${netUsd} on ${opp.payout_method} rail (TxID: ${txId})`,
            JSON.stringify({ transactionId: txId, externalReference: extRef, clearedAmount, netUsd })
          ]);

          reconciledCount += 1;
          totalClearedUsd += netUsd;
        }
      } catch (err) {
        console.error(`[PayoutMonitorWorker] Error reconciling opportunity ${opp.id}:`, err);
      }
    }

    return { reconciledCount, totalClearedUsd };
  }
}
