/**
 * Double-Entry Financial Ledger Engine
 * System: Autonomous Zero-Cash Internet Opportunity Hunter & Cash Capture Agent
 */

import { LedgerBucket, LedgerEntry, LedgerSummary, PayoutMethodType, UnmatchedPayment } from '@/types';
import { getDb } from '../db';
import { randomUUID } from 'crypto';

export class LedgerEngine {
  /**
   * Records a double-entry ledger movement with explicit tripartite ID tracking
   */
  public static async recordEntry(entry: {
    claimId?: string;
    opportunityId?: string;
    bucket: LedgerBucket;
    grossAmount: number;
    fees?: number;
    currency?: string;
    exchangeRateToUsd?: number;
    payoutMethod: PayoutMethodType;
    purposeCode?: string;
    externalReference?: string;
    payoutTransactionId?: string;
    transactionReference?: string;
    notes?: string;
    verifiedAt?: string;
  }): Promise<LedgerEntry> {
    const db = getDb();
    const id = `ledg-${randomUUID().slice(0, 8)}`;
    const timestamp = new Date().toISOString();
    const fees = entry.fees || 0.0;
    const netAmount = Math.max(0, entry.grossAmount - fees);
    const currency = entry.currency || 'USD';
    const rate = entry.exchangeRateToUsd || 1.0;
    const netUsdEquivalent = Number((netAmount * rate).toFixed(2));
    const purposeCode = entry.purposeCode || 'P0802';

    await db.execute(`
      INSERT INTO financial_ledger (
        id, timestamp, claim_id, opportunity_id, bucket, gross_amount, fees,
        net_amount, currency, exchange_rate_to_usd, net_usd_equivalent,
        payout_method, purpose_code, external_reference, payout_transaction_id,
        transaction_reference, verified_at, notes
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `, [
      id,
      timestamp,
      entry.claimId || null,
      entry.opportunityId || null,
      entry.bucket,
      entry.grossAmount,
      fees,
      netAmount,
      currency,
      rate,
      netUsdEquivalent,
      entry.payoutMethod,
      purposeCode,
      entry.externalReference || null,
      entry.payoutTransactionId || null,
      entry.transactionReference || null,
      entry.verifiedAt || null,
      entry.notes || null
    ]);

    return {
      id,
      timestamp,
      claimId: entry.claimId,
      opportunityId: entry.opportunityId,
      bucket: entry.bucket,
      grossAmount: entry.grossAmount,
      fees,
      netAmount,
      currency,
      exchangeRateToUsd: rate,
      netUsdEquivalent,
      payoutMethod: entry.payoutMethod,
      purposeCode,
      externalReference: entry.externalReference,
      payoutTransactionId: entry.payoutTransactionId,
      transactionReference: entry.transactionReference,
      verifiedAt: entry.verifiedAt,
      notes: entry.notes,
    };
  }

  /**
   * Records an unverified / unattributed incoming deposit on a payout rail
   */
  public static async recordUnmatchedPayment(payment: {
    rail: PayoutMethodType;
    payoutTransactionId: string;
    grossAmount: number;
    currency?: string;
    usdEquivalent?: number;
    payerIdentifier?: string;
    unmatchedReason: string;
    rawMetadata?: string;
  }): Promise<UnmatchedPayment> {
    const db = getDb();
    const id = `unmatched-${randomUUID().slice(0, 8)}`;
    const now = new Date().toISOString();
    const currency = payment.currency || 'USD';
    const usdEquivalent = payment.usdEquivalent || payment.grossAmount;

    await db.execute(`
      INSERT INTO unmatched_payments (
        id, rail, payout_transaction_id, gross_amount, currency, usd_equivalent,
        payer_identifier, received_at, unmatched_reason, raw_metadata
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `, [
      id,
      payment.rail,
      payment.payoutTransactionId,
      payment.grossAmount,
      currency,
      usdEquivalent,
      payment.payerIdentifier || null,
      now,
      payment.unmatchedReason,
      payment.rawMetadata || null
    ]);

    // Also record in financial ledger as PAYMENT_UNMATCHED bucket
    await this.recordEntry({
      bucket: 'PAYMENT_UNMATCHED',
      grossAmount: payment.grossAmount,
      fees: 0,
      currency,
      payoutMethod: payment.rail,
      payoutTransactionId: payment.payoutTransactionId,
      transactionReference: payment.payoutTransactionId,
      notes: `[Unmatched Rail Deposit] ${payment.unmatchedReason}`,
      verifiedAt: now,
    });

    return {
      id,
      rail: payment.rail,
      payoutTransactionId: payment.payoutTransactionId,
      grossAmount: payment.grossAmount,
      currency,
      usdEquivalent,
      payerIdentifier: payment.payerIdentifier,
      receivedAt: now,
      unmatchedReason: payment.unmatchedReason,
      rawMetadata: payment.rawMetadata,
    };
  }

  /**
   * Returns comprehensive financial ledger totals
   */
  public static async getLedgerSummary(): Promise<LedgerSummary> {
    const db = getDb();
    const rows = await db.query(`
      SELECT bucket, SUM(net_usd_equivalent) as total_usd, SUM(fees) as total_fees, COUNT(*) as count
      FROM financial_ledger
      GROUP BY bucket
    `) as { bucket: LedgerBucket; total_usd: number; total_fees: number; count: number }[];

    let discovered = 0;
    let eligible = 0;
    let submitted = 0;
    let pending = 0;
    let confirmed = 0;
    let unmatched = 0;
    let failed = 0;
    let rejected = 0;
    let fees = 0;
    let totalCount = 0;

    for (const r of rows) {
      totalCount += Number(r.count);
      fees += Number(r.total_fees || 0);
      switch (r.bucket) {
        case 'DISCOVERED_VALUE':
          discovered += Number(r.total_usd || 0);
          break;
        case 'ELIGIBLE_VALUE':
          eligible += Number(r.total_usd || 0);
          break;
        case 'SUBMITTED_VALUE':
          submitted += Number(r.total_usd || 0);
          break;
        case 'PENDING_VALUE':
          pending += Number(r.total_usd || 0);
          break;
        case 'RECEIVED_CONFIRMED':
          confirmed += Number(r.total_usd || 0);
          break;
        case 'PAYMENT_UNMATCHED':
          unmatched += Number(r.total_usd || 0);
          break;
        case 'FAILED_VALUE':
          failed += Number(r.total_usd || 0);
          break;
        case 'REJECTED_VALUE':
          rejected += Number(r.total_usd || 0);
          break;
      }
    }

    // Rail breakdowns for confirmed received
    const paypalTotal = Number((await db.queryOne(`
      SELECT SUM(net_usd_equivalent) as total FROM financial_ledger
      WHERE bucket = 'RECEIVED_CONFIRMED' AND payout_method = 'PAYPAL'
    `))?.total || 0);

    const bankTotal = Number((await db.queryOne(`
      SELECT SUM(net_usd_equivalent) as total FROM financial_ledger
      WHERE bucket = 'RECEIVED_CONFIRMED' AND payout_method IN ('BANK_TRANSFER', 'ACH', 'WIRE')
    `))?.total || 0);

    const platformTotal = Number((await db.queryOne(`
      SELECT SUM(net_usd_equivalent) as total FROM financial_ledger
      WHERE bucket = 'RECEIVED_CONFIRMED' AND payout_method NOT IN ('PAYPAL', 'BANK_TRANSFER', 'ACH', 'WIRE')
    `))?.total || 0);

    return {
      discoveredValueUsd: Number(discovered.toFixed(2)),
      eligibleValueUsd: Number(eligible.toFixed(2)),
      submittedValueUsd: Number(submitted.toFixed(2)),
      pendingValueUsd: Number(pending.toFixed(2)),
      confirmedReceivedUsd: Number(confirmed.toFixed(2)),
      unmatchedValueUsd: Number(unmatched.toFixed(2)),
      failedValueUsd: Number(failed.toFixed(2)),
      rejectedValueUsd: Number(rejected.toFixed(2)),
      totalFeesUsd: Number(fees.toFixed(2)),
      netClearedUsd: Number(confirmed.toFixed(2)),
      paypalClearedUsd: Number(paypalTotal.toFixed(2)),
      bankClearedUsd: Number(bankTotal.toFixed(2)),
      platformClearedUsd: Number(platformTotal.toFixed(2)),
      totalEntriesCount: totalCount,
    };
  }

  /**
   * Retrieves all ledger entries
   */
  public static async getAllEntries(limit: number = 100): Promise<LedgerEntry[]> {
    const db = getDb();
    const rows = await db.query(`
      SELECT * FROM financial_ledger
      ORDER BY timestamp DESC
      LIMIT $1
    `, [limit]) as any[];

    return rows.map((r) => ({
      id: r.id,
      timestamp: r.timestamp,
      claimId: r.claim_id,
      opportunityId: r.opportunity_id,
      bucket: r.bucket,
      grossAmount: r.gross_amount,
      fees: r.fees,
      netAmount: r.net_amount,
      currency: r.currency,
      exchangeRateToUsd: r.exchange_rate_to_usd,
      netUsdEquivalent: r.net_usd_equivalent,
      payoutMethod: r.payout_method,
      purposeCode: r.purpose_code || 'P0802',
      externalReference: r.external_reference,
      payoutTransactionId: r.payout_transaction_id,
      transactionReference: r.transaction_reference,
      verifiedAt: r.verified_at,
      notes: r.notes,
    }));
  }

  /**
   * Retrieves unmatched rail deposits
   */
  public static async getUnmatchedPayments(): Promise<UnmatchedPayment[]> {
    const db = getDb();
    try {
      const rows = await db.query(`
        SELECT * FROM unmatched_payments
        ORDER BY received_at DESC
      `) as any[];

      return rows.map((r) => ({
        id: r.id,
        rail: r.rail,
        payoutTransactionId: r.payout_transaction_id,
        grossAmount: r.gross_amount,
        currency: r.currency,
        usdEquivalent: r.usd_equivalent,
        payerIdentifier: r.payer_identifier,
        receivedAt: r.received_at,
        unmatchedReason: r.unmatched_reason,
        rawMetadata: r.raw_metadata,
      }));
    } catch (e) {
      return [];
    }
  }
}
