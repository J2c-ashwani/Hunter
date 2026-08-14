/**
 * Double-Entry Financial Ledger Engine
 * System: Autonomous Zero-Cash Internet Opportunity Hunter & Cash Capture Agent
 */

import { LedgerBucket, LedgerEntry, PayoutMethodType } from '@/types';
import { getDb } from '../db';
import { randomUUID } from 'crypto';

export interface LedgerSummary {
  discoveredValueUsd: number;
  eligibleValueUsd: number;
  attemptedValueUsd: number;
  pendingValueUsd: number;
  confirmedReceivedUsd: number;
  failedValueUsd: number;
  rejectedValueUsd: number;
  totalFeesUsd: number;
  netClearedUsd: number;
  totalEntriesCount: number;
}

export class LedgerEngine {
  /**
   * Records a double-entry ledger movement
   */
  public static recordEntry(entry: {
    claimId?: string;
    opportunityId?: string;
    bucket: LedgerBucket;
    grossAmount: number;
    fees?: number;
    currency?: string;
    exchangeRateToUsd?: number;
    payoutMethod: PayoutMethodType;
    purposeCode?: string;
    transactionReference?: string;
    notes?: string;
    verifiedAt?: string;
  }): LedgerEntry {
    const db = getDb();
    const id = `ledg-${randomUUID().slice(0, 8)}`;
    const timestamp = new Date().toISOString();
    const fees = entry.fees || 0.0;
    const netAmount = Math.max(0, entry.grossAmount - fees);
    const currency = entry.currency || 'USD';
    const rate = entry.exchangeRateToUsd || 1.0;
    const netUsdEquivalent = Number((netAmount * rate).toFixed(2));
    const purposeCode = entry.purposeCode || 'P0802';

    db.prepare(`
      INSERT INTO financial_ledger (
        id, timestamp, claim_id, opportunity_id, bucket, gross_amount, fees,
        net_amount, currency, exchange_rate_to_usd, net_usd_equivalent,
        payout_method, purpose_code, transaction_reference, verified_at, notes
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).run(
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
      entry.transactionReference || null,
      entry.verifiedAt || null,
      entry.notes || null
    );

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
      transactionReference: entry.transactionReference,
      verifiedAt: entry.verifiedAt,
      notes: entry.notes,
    };
  }

  /**
   * Returns comprehensive financial ledger totals
   */
  public static getLedgerSummary(): LedgerSummary {
    const db = getDb();
    const rows = db.prepare(`
      SELECT bucket, SUM(net_usd_equivalent) as total_usd, SUM(fees) as total_fees, COUNT(*) as count
      FROM financial_ledger
      GROUP BY bucket
    `).all() as { bucket: LedgerBucket; total_usd: number; total_fees: number; count: number }[];

    let discovered = 0;
    let eligible = 0;
    let attempted = 0;
    let pending = 0;
    let confirmed = 0;
    let failed = 0;
    let rejected = 0;
    let fees = 0;
    let totalCount = 0;

    for (const r of rows) {
      totalCount += r.count;
      fees += r.total_fees || 0;
      switch (r.bucket) {
        case 'DISCOVERED_VALUE':
          discovered += r.total_usd || 0;
          break;
        case 'ELIGIBLE_VALUE':
          eligible += r.total_usd || 0;
          break;
        case 'ATTEMPTED_VALUE':
          attempted += r.total_usd || 0;
          break;
        case 'PENDING_VALUE':
          pending += r.total_usd || 0;
          break;
        case 'RECEIVED_CONFIRMED':
          confirmed += r.total_usd || 0;
          break;
        case 'FAILED_VALUE':
          failed += r.total_usd || 0;
          break;
        case 'REJECTED_VALUE':
          rejected += r.total_usd || 0;
          break;
      }
    }

    // Rail breakdowns for confirmed received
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
      discoveredValueUsd: Number(discovered.toFixed(2)),
      eligibleValueUsd: Number(eligible.toFixed(2)),
      attemptedValueUsd: Number(attempted.toFixed(2)),
      pendingValueUsd: Number(pending.toFixed(2)),
      confirmedReceivedUsd: Number(confirmed.toFixed(2)),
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
  public static getAllEntries(limit: number = 100): LedgerEntry[] {
    const db = getDb();
    const rows = db.prepare(`
      SELECT * FROM financial_ledger
      ORDER BY timestamp DESC
      LIMIT ?
    `).all(limit) as any[];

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
      transactionReference: r.transaction_reference,
      verifiedAt: r.verified_at,
      notes: r.notes,
    }));
  }
}
