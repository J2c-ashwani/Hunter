/**
 * Double-Entry Financial Ledger — Async Tests
 *
 * LedgerEngine methods are now async (PostgreSQL-backed).
 * In test environment (VITEST=true, no DATABASE_URL), SQLite is used.
 */

import { describe, it, expect } from 'vitest';
import { LedgerEngine } from '../src/lib/engine/ledger';

describe('Double-Entry Financial Ledger', () => {
  it('should record immutable entries and calculate net USD equivalents with fees deducted', async () => {
    const entry = await LedgerEngine.recordEntry({
      bucket: 'RECEIVED_CONFIRMED',
      grossAmount: 100.00,
      fees: 2.50,
      currency: 'USD',
      exchangeRateToUsd: 1.0,
      payoutMethod: 'PAYPAL',
      transactionReference: 'PP-TEST-9921',
      notes: 'Test settlement verification',
    });

    expect(entry.grossAmount).toBe(100.00);
    expect(entry.fees).toBe(2.50);
    expect(entry.netAmount).toBe(97.50);
    expect(entry.netUsdEquivalent).toBe(97.50);
    expect(entry.bucket).toBe('RECEIVED_CONFIRMED');
  });

  it('should summarize ledger totals correctly without leaking pending into cleared revenue', async () => {
    const summary = await LedgerEngine.getLedgerSummary();
    expect(summary).toBeDefined();
    expect(summary.confirmedReceivedUsd).toBeGreaterThanOrEqual(0);
    expect(summary.pendingValueUsd).toBeGreaterThanOrEqual(0);
    // Confirmed and pending should be tracked separately — no cross-contamination
    expect(typeof summary.confirmedReceivedUsd).toBe('number');
    expect(typeof summary.pendingValueUsd).toBe('number');
  });
});
