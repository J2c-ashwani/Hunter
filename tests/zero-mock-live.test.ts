import { describe, it, expect } from 'vitest';
import { BankTransferPayoutRail } from '../src/lib/payouts/bank';
import { PlatformBalancePayoutRail } from '../src/lib/payouts/platform';
import { CompetitionAdapter } from '../src/lib/adapters/competition';
import { MicroTaskAdapter } from '../src/lib/adapters/microtask';
import { Opportunity } from '@/types';

describe('Zero-Mock Separation & Financial Truthfulness (LIVE Mode)', () => {
  it('should reject synthetic bank clearance on reference strings', async () => {
    const bankRail = new BankTransferPayoutRail();
    
    const res1 = await bankRail.reconcilePayout('CONF-12345');
    expect(res1.matched).toBe(false);
    expect(res1.clearedAmountUsd).toBeUndefined();

    const res2 = await bankRail.reconcilePayout('ACH-TEST-PAYOUT');
    expect(res2.matched).toBe(false);
  });

  it('should reject synthetic platform balance clearance without official API verification', async () => {
    const platformRail = new PlatformBalancePayoutRail();
    const res = await platformRail.reconcilePayout('PLATFORM-REF-999');
    expect(res.matched).toBe(false);
    expect(res.clearedAmountUsd).toBeUndefined();
  });

  it('should route competition claims to human verification in LIVE mode instead of minting fake receipts', async () => {
    const compAdapter = new CompetitionAdapter();
    const opp: Opportunity = {
      id: 'opp-comp-test',
      title: 'Algorithmic Benchmark Challenge',
      rewardAmount: 50.0,
      rewardCurrency: 'USD',
      sourceUrl: 'https://kaggle.com/competitions/test',
      category: 'COMPETITION_PRIZE',
      payoutMethod: 'PAYPAL',
      status: 'READY',
      automationStatus: 'AUTOMATION_ALLOWED',
      cashRequired: 0,
      netUsdEquivalent: 50.0,
      estimatedTimeSeconds: 300,
      negotiationRequired: false,
      purchaseRequired: false,
      eligibilityStatus: 'ELIGIBLE',
      urgency: 'NORMAL',
      legitimacyScore: 90,
      eligibilityScore: 90,
      payoutCertainty: 90,
      riskScore: 5,
      expectedNetValue: 45,
      moneyPerMinute: 9,
      priorityScore: 85,
      priorityTier: 'P1',
      firstSeenAt: new Date().toISOString(),
      lastVerifiedAt: new Date().toISOString(),
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
      sourceDomain: 'kaggle.com',
      sourceType: 'Competition',
      description: 'Test competition',
    };

    const res = await compAdapter.executePermittedClaim(opp, 'LIVE');
    expect(res.success).toBe(false);
    expect(res.requiresHumanAction).toBe(true);
    expect(res.externalReference).toBeUndefined();
  });

  it('should route microtask claims to human verification in LIVE mode instead of minting fake receipts', async () => {
    const microtaskAdapter = new MicroTaskAdapter();
    const opp: Opportunity = {
      id: 'opp-task-test',
      title: 'Voice Quality Evaluation',
      rewardAmount: 5.0,
      rewardCurrency: 'USD',
      sourceUrl: 'https://commonvoice.mozilla.org',
      category: 'MICRO_TASK',
      payoutMethod: 'PAYPAL',
      status: 'READY',
      automationStatus: 'AUTOMATION_ALLOWED',
      cashRequired: 0,
      netUsdEquivalent: 5.0,
      estimatedTimeSeconds: 60,
      negotiationRequired: false,
      purchaseRequired: false,
      eligibilityStatus: 'ELIGIBLE',
      urgency: 'NORMAL',
      legitimacyScore: 90,
      eligibilityScore: 90,
      payoutCertainty: 90,
      riskScore: 5,
      expectedNetValue: 4.5,
      moneyPerMinute: 4.5,
      priorityScore: 75,
      priorityTier: 'P2',
      firstSeenAt: new Date().toISOString(),
      lastVerifiedAt: new Date().toISOString(),
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
      sourceDomain: 'commonvoice.mozilla.org',
      sourceType: 'Microtask',
      description: 'Test microtask',
    };

    const res = await microtaskAdapter.executePermittedClaim(opp, 'LIVE');
    expect(res.success).toBe(false);
    expect(res.requiresHumanAction).toBe(true);
    expect(res.externalReference).toBeUndefined();
  });
});
