import { describe, it, expect } from 'vitest';
import { ScoringEngine } from '../src/lib/engine/scoring';

describe('ScoringEngine (Economic Model & $/Min)', () => {
  it('should accurately calculate $/minute and Expected Net Value for high-yield opportunity', () => {
    // $20 reward in 2 minutes (120s) with 95% legitimacy, 95% eligibility, 95% payout certainty, 0 risk
    const score = ScoringEngine.calculateOpportunityScore({
      rewardAmount: 20.00,
      rewardCurrency: 'USD',
      estimatedTimeSeconds: 120, // 2 mins
      legitimacyScore: 95,
      eligibilityScore: 95,
      payoutCertainty: 95,
      riskScore: 0,
      urgency: 'NORMAL',
      cashRequired: 0,
    });

    expect(score.expectedNetValue).toBeGreaterThan(10);
    expect(score.moneyPerMinute).toBeGreaterThan(3);
    expect(['P0', 'P1', 'P2']).toContain(score.priorityTier);
  });

  it('should calculate $5 reward in 30 seconds taking into account empirical delivery probabilities and AI cost', () => {
    const score = ScoringEngine.calculateOpportunityScore({
      rewardAmount: 5.00,
      rewardCurrency: 'USD',
      estimatedTimeSeconds: 30, // 0.5 mins
      legitimacyScore: 100,
      eligibilityScore: 100,
      payoutCertainty: 100,
      riskScore: 0,
      urgency: 'NORMAL',
      cashRequired: 0,
    });

    // Net value accounts for compound execution probability and AI compute deduction ($0.10)
    expect(score.expectedNetValue).toBeGreaterThan(2.00);
    expect(score.expectedNetValue).toBeLessThan(4.50);
    expect(score.moneyPerMinute).toBeGreaterThan(2.00);
  });

  it('should assign P5 and 0 expected value if cash required > 0', () => {
    const score = ScoringEngine.calculateOpportunityScore({
      rewardAmount: 500.00,
      rewardCurrency: 'USD',
      estimatedTimeSeconds: 60,
      legitimacyScore: 90,
      eligibilityScore: 90,
      payoutCertainty: 90,
      riskScore: 10,
      urgency: 'NORMAL',
      cashRequired: 10.00, // VIOLATION
    });

    expect(score.priorityScore).toBe(0);
    expect(score.expectedNetValue).toBe(0);
    expect(score.moneyPerMinute).toBe(0);
    expect(score.priorityTier).toBe('P5');
  });
});
