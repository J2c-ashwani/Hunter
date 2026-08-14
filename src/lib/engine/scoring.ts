/**
 * Economic Scoring & Money-Per-Minute Engine
 * System: Autonomous Zero-Cash Internet Opportunity Hunter & Cash Capture Agent
 */

import { OpportunityScore, PriorityTier, UrgencyLevel } from '@/types';

export interface ScoringInput {
  rewardAmount: number;
  rewardCurrency: string;
  exchangeRateToUsd?: number;
  estimatedTimeSeconds: number;
  legitimacyScore: number;       // 0-100
  eligibilityScore: number;      // 0-100
  payoutCertainty: number;       // 0-100
  riskScore: number;             // 0-100 (0 = lowest risk)
  urgency: UrgencyLevel;
  cashRequired: number;          // Must be 0
  estimatedFeesUsd?: number;
}

export class ScoringEngine {
  /**
   * Calculates financial score, $/min, and 0-100 priority score
   */
  public static calculateOpportunityScore(input: ScoringInput): OpportunityScore {
    // Hard rejection if cash required > 0
    if (input.cashRequired > 0) {
      return this.zeroScore('CASH_REQUIRED');
    }

    const rate = input.exchangeRateToUsd ?? 1.0;
    const grossUsd = Math.max(0, input.rewardAmount * rate);
    const feesUsd = Math.max(0, input.estimatedFeesUsd ?? (grossUsd > 10 ? 0.50 : 0.0));
    const executionMinutes = Math.max(0.25, input.estimatedTimeSeconds / 60);

    // Probabilities (0.0 to 1.0)
    const pLegitimacy = Math.max(0, Math.min(100, input.legitimacyScore)) / 100;
    const pEligibility = Math.max(0, Math.min(100, input.eligibilityScore)) / 100;
    const pPayout = Math.max(0, Math.min(100, input.payoutCertainty)) / 100;
    const riskFactor = Math.max(0, Math.min(100, input.riskScore)) / 100;

    // Composite success probability
    const pSuccess = pLegitimacy * pEligibility * pPayout * (1.0 - riskFactor * 0.4);

    // Expected Net Value (Net USD after fees and probabilities)
    const netRewardBase = Math.max(0, grossUsd - feesUsd);
    const expectedNetValue = Number((netRewardBase * pSuccess).toFixed(2));

    // Money Per Minute ($/min)
    const moneyPerMinute = Number((expectedNetValue / executionMinutes).toFixed(2));

    // Urgency Multiplier
    let urgencyMultiplier = 1.0;
    switch (input.urgency) {
      case 'EXPIRING_NOW':
        urgencyMultiplier = 1.25;
        break;
      case 'EXPIRING_TODAY':
        urgencyMultiplier = 1.15;
        break;
      case 'EXPIRING_SOON':
        urgencyMultiplier = 1.05;
        break;
      case 'EVERGREEN':
      case 'NORMAL':
      default:
        urgencyMultiplier = 1.0;
        break;
    }

    // Priority Score (0-100)
    // Weighted combination: $/min efficiency (45%), legitimacy & payout certainty (40%), expected value (15%)
    let priorityScore = 0;
    if (expectedNetValue > 0 && pEligibility > 0.5) {
      const rateScore = Math.min(100, moneyPerMinute * 10); // $10/min gives 100
      const qualityScore = (input.legitimacyScore + input.payoutCertainty) / 2;
      const valueScore = Math.min(100, expectedNetValue * 2.5);
      
      const rawScore = (rateScore * 0.45) + (qualityScore * 0.40) + (valueScore * 0.15);
      priorityScore = Math.min(100, Math.max(0, rawScore * urgencyMultiplier));
    }

    priorityScore = Number(priorityScore.toFixed(1));
    const priorityTier = this.determinePriorityTier(priorityScore);

    return {
      legitimacyScore: input.legitimacyScore,
      eligibilityScore: input.eligibilityScore,
      payoutCertainty: input.payoutCertainty,
      riskScore: input.riskScore,
      expectedNetValue,
      moneyPerMinute,
      priorityScore,
      priorityTier,
      calculationBreakdown: {
        grossRewardUsd: Number(grossUsd.toFixed(2)),
        estimatedFeesUsd: Number(feesUsd.toFixed(2)),
        probabilitySuccess: Number(pSuccess.toFixed(3)),
        estimatedExecutionMinutes: Number(executionMinutes.toFixed(2)),
        unavoidableCostUsd: 0,
      },
    };
  }

  public static determinePriorityTier(score: number): PriorityTier {
    if (score >= 90) return 'P0'; // Extreme Priority (High $/min + Zero Friction)
    if (score >= 80) return 'P1'; // Very High
    if (score >= 65) return 'P2'; // High
    if (score >= 50) return 'P3'; // Medium
    if (score >= 35) return 'P4'; // Low / Manual Review
    return 'P5';                 // Reject / Ineligible
  }

  private static zeroScore(reason: string): OpportunityScore {
    return {
      legitimacyScore: 0,
      eligibilityScore: 0,
      payoutCertainty: 0,
      riskScore: 100,
      expectedNetValue: 0,
      moneyPerMinute: 0,
      priorityScore: 0,
      priorityTier: 'P5',
      calculationBreakdown: {
        grossRewardUsd: 0,
        estimatedFeesUsd: 0,
        probabilitySuccess: 0,
        estimatedExecutionMinutes: 0,
        unavoidableCostUsd: 0,
      },
    };
  }
}
