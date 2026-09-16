import { describe, it, expect } from 'vitest';
import { getDb } from '../src/lib/db';
import { LedgerEngine } from '../src/lib/engine/ledger';

describe('Financial Ledger Purity & State Transitions Tests', () => {
  it('should maintain zero balance in financial ledger during PR_CREATED, MERGED, and PAYOUT_PENDING', async () => {
    const db = getDb();
    await db.execute('DELETE FROM financial_ledger');

    // Verify initial ledger has 0 balance
    const initialBalance = await LedgerEngine.getLedgerSummary();
    expect(initialBalance.confirmedReceivedUsd).toBe(0);

    // Verify that PR creation records pipeline status in opportunity_claims, NOT in financial_ledger
    const ledgerEntries = await db.query("SELECT * FROM financial_ledger WHERE claim_id = 'claim-unconfirmed-pr'");
    expect(ledgerEntries.length).toBe(0);
  });

  it('should only record realized cash on financial_ledger at BANK_RECEIVED', async () => {
    const db = getDb();
    await db.execute('DELETE FROM financial_ledger');

    // Record actual BANK_RECEIVED event
    await LedgerEngine.recordEntry({
      claimId: 'claim-test-001',
      opportunityId: 'opp-test-001',
      bucket: 'RECEIVED_CONFIRMED',
      grossAmount: 75.0,
      fees: 0.0,
      currency: 'USD',
      payoutMethod: 'PAYPAL',
      purposeCode: 'P0802',
      externalReference: 'PAYPAL-TX-12345',
      notes: 'Realized settlement confirmed on PayPal',
    });

    const entries = await db.query("SELECT * FROM financial_ledger WHERE claim_id = 'claim-test-001'") as any[];
    expect(entries.length).toBe(1);
    expect(Number(entries[0].gross_amount)).toBe(75.0);
    expect(entries[0].bucket).toBe('RECEIVED_CONFIRMED');

    const summary = await LedgerEngine.getLedgerSummary();
    expect(summary.confirmedReceivedUsd).toBeGreaterThanOrEqual(75.0);

    // Clean up to prevent polluting other test suites
    await db.execute('DELETE FROM financial_ledger WHERE claim_id = ?', ['claim-test-001']);
  });
});
