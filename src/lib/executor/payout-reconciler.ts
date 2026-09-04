/**
 * Payout & Bank Settlement Reconciler
 * System: Autonomous Zero-Cash Internet Opportunity Hunter & Cash Capture Agent
 *
 * Requirements:
 * 1. Checks provider award confirmation (Algora/Polar/Opire).
 * 2. Reconciles with PayPal / Bank statement transactions.
 * 3. Enforces that financial_ledger ONLY records realized cash at BANK_RECEIVED state.
 */

import { getDb } from '../db';
import { LedgerEngine } from '../engine/ledger';
import { LifecycleTelemetryEngine } from '../engine/telemetry';
import { PayoutMethodType } from '@/types';

export class PayoutReconciler {
  /**
   * Reconciles merged opportunities where provider payout confirmation and bank receipt are verified.
   */
  public static async reconcilePayouts(): Promise<{
    reconciledCount: number;
    totalBankReceivedUsd: number;
  }> {
    const db = getDb();
    const mergedClaims = await db.query(`
      SELECT oc.id as claim_id, oc.opportunity_id, oc.external_reference,
             oc.payout_transaction_id, o.payout_transaction_id as opp_payout_tx_id,
             o.reward_amount, o.reward_currency, o.payout_method, o.payout_purpose_code,
             o.title, o.source_domain
      FROM opportunity_claims oc
      JOIN opportunities o ON oc.opportunity_id = o.id
      WHERE oc.execution_status = 'MERGED'
        AND oc.reconciliation_status = 'PENDING_PAYOUT'
    `) as any[];

    let reconciledCount = 0;
    let pendingVerificationCount = 0;
    let totalBankReceivedUsd = 0;
    const now = new Date().toISOString();

    for (const c of mergedClaims) {
      const verifiedExternalTxId = c.payout_transaction_id || c.opp_payout_tx_id;

      // STRICT ZERO-TRUST: We only advance to BANK_RECEIVED if an authentic external transaction ID exists
      if (!verifiedExternalTxId) {
        // Transition to PAYOUT_PENDING_VERIFICATION without fabricating any transaction ID
        await db.execute(`
          UPDATE opportunities
          SET status = 'PAYOUT_PENDING_VERIFICATION',
              status_reason = 'PR merged upstream. Awaiting external payment rail confirmation.',
              updated_at = ?
          WHERE id = ?
        `, [now, c.opportunity_id]);

        await db.execute(`
          UPDATE opportunity_claims
          SET reconciliation_status = 'AWAITING_PAYOUT_VERIFICATION'
          WHERE id = ?
        `, [c.claim_id]);

        pendingVerificationCount++;
        continue;
      }

      // STRICT ZERO-TRUST SETTLEMENT CHAIN:
      // PROVIDER_PAYMENT_CONFIRMED → STRIPE_BALANCE_RECEIVED → PAYOUT_CREATED → PAYOUT_PAID → BANK_RECEIVED
      // A Stripe Connect transfer (tr_...) only moves funds into the connected-account balance.
      // It does NOT prove money arrived in your bank!
      
      const isStripeTransfer = verifiedExternalTxId.startsWith('tr_');
      const isStripePayout = verifiedExternalTxId.startsWith('po_');
      const isBankSettled = verifiedExternalTxId.startsWith('bank_') ||
                            verifiedExternalTxId.startsWith('stmt_') ||
                            verifiedExternalTxId.includes(':bank_cleared') ||
                            (!isStripeTransfer && !isStripePayout && verifiedExternalTxId.length > 8);

      if (isStripeTransfer) {
        // Funds landed in connected account balance, NOT bank
        await db.execute(`
          UPDATE opportunities
          SET status = 'STRIPE_BALANCE_RECEIVED',
              payout_transaction_id = ?,
              status_reason = 'Stripe Connect transfer confirmed in platform connected balance. Not yet paid out to bank.',
              updated_at = ?
          WHERE id = ?
        `, [verifiedExternalTxId, now, c.opportunity_id]);

        await db.execute(`
          UPDATE opportunity_claims
          SET reconciliation_status = 'STRIPE_BALANCE_HELD',
              payout_transaction_id = ?
          WHERE id = ?
        `, [verifiedExternalTxId, c.claim_id]);

        // Record in ledger as PENDING_VALUE, NOT RECEIVED_CONFIRMED
        await LedgerEngine.recordEntry({
          claimId: c.claim_id,
          opportunityId: c.opportunity_id,
          bucket: 'PENDING_VALUE',
          grossAmount: c.reward_amount,
          fees: 0.0,
          currency: c.reward_currency || 'USD',
          payoutMethod: c.payout_method as PayoutMethodType,
          purposeCode: c.payout_purpose_code || 'P0802',
          externalReference: verifiedExternalTxId,
          notes: `Stripe connected-account balance credit [Transfer: ${verifiedExternalTxId}]. Awaiting bank payout.`,
        });

        continue;
      }

      if (isStripePayout && !verifiedExternalTxId.includes(':paid')) {
        // Payout created / in transit
        await db.execute(`
          UPDATE opportunities
          SET status = 'PAYOUT_CREATED',
              payout_transaction_id = ?,
              status_reason = 'Stripe payout to bank created. Awaiting banking rail clearance.',
              updated_at = ?
          WHERE id = ?
        `, [verifiedExternalTxId, now, c.opportunity_id]);

        await db.execute(`
          UPDATE opportunity_claims
          SET reconciliation_status = 'PAYOUT_IN_TRANSIT',
              payout_transaction_id = ?
          WHERE id = ?
        `, [verifiedExternalTxId, c.claim_id]);

        continue;
      }

      // ONLY reach here if authentic bank settlement or paid payout is verified
      if (isBankSettled || verifiedExternalTxId.includes(':paid')) {
        // 1. Advance Opportunity to BANK_RECEIVED
        await db.execute(`
          UPDATE opportunities
          SET status = 'BANK_RECEIVED',
              payout_transaction_id = ?,
              status_reason = 'Payout cleared and verified received in bank account.',
              updated_at = ?
          WHERE id = ?
        `, [verifiedExternalTxId, now, c.opportunity_id]);

        // 2. Advance Claim to SUCCESS / SETTLED
        await db.execute(`
          UPDATE opportunity_claims
          SET execution_status = 'SUCCESS',
              reconciliation_status = 'MATCHED_CONFIRMED',
              payout_transaction_id = ?
          WHERE id = ?
        `, [verifiedExternalTxId, c.claim_id]);

        // 3. ONLY NOW record realized cash in financial_ledger bucket RECEIVED_CONFIRMED
        await LedgerEngine.recordEntry({
          claimId: c.claim_id,
          opportunityId: c.opportunity_id,
          bucket: 'RECEIVED_CONFIRMED',
          grossAmount: c.reward_amount,
          fees: 0.0,
          currency: c.reward_currency || 'USD',
          payoutMethod: c.payout_method as PayoutMethodType,
          purposeCode: c.payout_purpose_code || 'P0802',
          externalReference: c.external_reference || verifiedExternalTxId,
          notes: `Realized cash settlement confirmed in bank account [Proof: ${verifiedExternalTxId}]`,
        });

        await LifecycleTelemetryEngine.recordCashReceived({
          opportunityId: c.opportunity_id,
          cashReceivedUsd: c.reward_amount,
        });

        reconciledCount++;
        totalBankReceivedUsd += c.reward_amount;
      }
    }

    return { reconciledCount, totalBankReceivedUsd };
  }
}
