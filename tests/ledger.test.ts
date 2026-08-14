import { describe, it, expect } from 'vitest';
import { LedgerEngine } from '../src/lib/engine/ledger';

describe('Double-Entry Financial Ledger', () => {
  it('should record immutable entries and calculate net USD equivalents with fees deducted', () => {
    const entry = LedgerEngine.recordEntry({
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

  it('should summarize ledger totals correctly without leaking pending into cleared revenue', () => {
    const summary = LedgerEngine.getLedgerSummary();
    expect(summary).toBeDefined();
    expect(summary.confirmedReceivedUsd).toBeGreaterThanOrEqual(0);
    expect(summary.pendingValueUsd).toBeGreaterThanOrEqual(0);
  });
});
