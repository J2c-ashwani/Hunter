/**
 * Economic Scoring & Revenue Maximization Engine
 * System: Autonomous Zero-Cash Internet Opportunity Hunter & Cash Capture Agent
 *
 * OPTIMIZATION FUNCTION (Founder-Approved):
 *
 *   EXPECTED_NET_CASH_PER_MINUTE =
 *     (reward × P(available) × P(solver) × P(accepted) × P(payer) − AI/API cost)
 *     ÷ (engineering_minutes + revision_minutes)
 *
 * Key design decisions:
 * - NO hardcoded P(payout)=1.0 for any provider. All probabilities are empirical.
 * - AI/API cost is subtracted from the NUMERATOR, not added to the denominator.
 * - Freshness probability incorporates live state, not just age.
 * - Provider-specific payout probabilities: Algora=0.85, Opire=0.7, Gitcoin=0.6, Unverified=0.4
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

  // ── Revenue Maximization Fields ──────────────────────────────
  /** Minutes since issue was created on the source platform */
  issueAgeMinutes?: number;
  /** Number of open PRs targeting the same issue */
  competingPrCount?: number;
  /** AI estimate of solving probability (0.0–1.0) */
  solverConfidence?: number;
  /** Provider-specific payout probability (0.0–1.0). Algora=0.85, Opire=0.7, Gitcoin=0.6, Unverified=0.4 */
  payerPayoutProbability?: number;
  /** Expected time for post-PR revision cycles (minutes) */
  expectedRevisionMinutes?: number;
  /** Estimated AI/API cost in USD for solving this task */
  computeCostUsd?: number;
  /** Whether the issue has been confirmed open/active via live API check */
  liveStateConfirmed?: boolean;
  /** Whether the bounty/reward is confirmed still active (not withdrawn) */
  bountyStillActive?: boolean;
}

/**
 * Provider-specific prior payout probabilities (initial assumptions/priors).
 * NOTE (Founder Policy): These are priors, not empirical data, until backed by
 * our own observed settlement history. They are replaced by observed conversion
 * once sufficient real outcomes (>=5 per provider) are recorded.
 */
export const PROVIDER_PRIOR_PAYOUT_PROBABILITY: Record<string, number> = {
  'PREFUNDED_VERIFIED': 0.85,          // Algora escrow prior
  'PAYMENT_COMMITMENT_VERIFIED': 0.70, // Opire commitment prior
  'GITCOIN_TASK': 0.60,                // Gitcoin task prior
  'UNVERIFIED_BOUNTY': 0.40,           // Unverified source prior
};

export const PROVIDER_PAYOUT_PROBABILITY = PROVIDER_PRIOR_PAYOUT_PROBABILITY;

export class ScoringEngine {
  /**
   * Returns effective payout probability, prioritizing observed historical data
   * over initial assumptions (priors).
   */
  public static getEffectivePayoutProbability(
    fundingClass: string,
    observedRate?: number
  ): number {
    if (typeof observedRate === 'number' && observedRate > 0) {
      return Math.max(0.05, Math.min(0.98, observedRate));
    }
    return PROVIDER_PRIOR_PAYOUT_PROBABILITY[fundingClass] ?? PROVIDER_PRIOR_PAYOUT_PROBABILITY['UNVERIFIED_BOUNTY'];
  }

  /**
   * Calculates financial score using the founder-approved formula:
   * EXPECTED_NET_CASH_PER_MINUTE = (reward × probabilities − AI cost) ÷ total_minutes
   */
  public static calculateOpportunityScore(input: ScoringInput): OpportunityScore {
    // Hard rejection if cash required > 0
    if (input.cashRequired > 0) {
      return this.zeroScore('CASH_REQUIRED');
    }

    const rate = input.exchangeRateToUsd ?? 1.0;
    const grossUsd = Math.max(0, input.rewardAmount * rate);
    const feesUsd = Math.max(0, input.estimatedFeesUsd ?? (grossUsd > 10 ? 0.50 : 0.0));
    const netRewardBase = Math.max(0, grossUsd - feesUsd);

    // ── Time Budget (denominator: minutes only, no cost mixing) ──
    const engineeringMinutes = Math.max(1, input.estimatedTimeSeconds / 60);
    const revisionMinutes = Math.max(0, input.expectedRevisionMinutes ?? (engineeringMinutes * 0.3)); // default 30% revision overhead
    const totalMinutes = engineeringMinutes + revisionMinutes;

    // ── Probability Stack ──

    // P(available): Authoritative live state dominates.
    // If live state is confirmed (OPEN + bounty active + unawarded), that dominates age.
    // Issue age only modulates P(available) when live state is UNKNOWN, avoiding double-counting.
    let pAvailable = 1.0;
    if (input.liveStateConfirmed === false || input.bountyStillActive === false) {
      pAvailable = 0.0; // Definitively unavailable
    } else if (input.liveStateConfirmed === true && input.bountyStillActive === true) {
      // Authoritative live state dominates: confirmed open and active
      pAvailable = 0.95;
    } else {
      // Fallback to age-based decay ONLY when authoritative live state is unknown
      const ageMin = input.issueAgeMinutes ?? 0;
      if (ageMin < 120) pAvailable = 0.90;
      else if (ageMin < 360) pAvailable = 0.80;
      else if (ageMin < 1440) pAvailable = 0.65;
      else pAvailable = 0.45;
    }

    // P(solver succeeds): from AI confidence or default
    const pSolver = Math.max(0, Math.min(1, input.solverConfidence ?? 0.75));

    // P(PR accepted): competition-adjusted
    const competing = input.competingPrCount ?? 0;
    let pAccepted: number;
    if (competing === 0) pAccepted = 0.85;
    else if (competing <= 2) pAccepted = 0.55;
    else if (competing <= 4) pAccepted = 0.30;
    else pAccepted = 0.15;

    // P(payer pays): provider-specific prior probability (or observed rate if available)
    const defaultPayerProb = input.payoutCertainty > 0
      ? (Math.max(0, Math.min(100, input.payoutCertainty)) / 100)
      : PROVIDER_PRIOR_PAYOUT_PROBABILITY['UNVERIFIED_BOUNTY'];
    const pPayer = Math.max(0, Math.min(1, input.payerPayoutProbability ?? defaultPayerProb));

    // Legacy probability (kept for backward compat in breakdown)
    const pLegitimacy = Math.max(0, Math.min(100, input.legitimacyScore)) / 100;
    const pEligibility = Math.max(0, Math.min(100, input.eligibilityScore)) / 100;
    const riskFactor = Math.max(0, Math.min(100, input.riskScore)) / 100;

    // ── Founder Formula: EXPECTED_NET_CASH_PER_MINUTE ──
    // Numerator: (reward × P(available) × P(solver) × P(accepted) × P(payer) − AI cost)
    const aiCost = Math.max(0, input.computeCostUsd ?? 0.10); // default ~$0.10 per task
    const expectedGrossCash = netRewardBase * pAvailable * pSolver * pAccepted * pPayer;
    const expectedNetCash = Math.max(0, expectedGrossCash - aiCost);

    // Denominator: total minutes (engineering + revision)
    const expectedNetCashPerMinute = totalMinutes > 0 ? expectedNetCash / totalMinutes : 0;

    // ── Composite success probability (for legacy/backward compat) ──
    const pSuccess = pAvailable * pSolver * pAccepted * pPayer * pLegitimacy * (1.0 - riskFactor * 0.2);

    const expectedNetValue = Number(expectedNetCash.toFixed(2));
    const moneyPerMinute = Number(expectedNetCashPerMinute.toFixed(4));

    // ── Urgency Multiplier ──
    // Avoid double-boosting freshness: if liveStateConfirmed is already true,
    // age-based urgency multiplier is dampened to prevent double-counting.
    let urgencyMultiplier = 1.0;
    switch (input.urgency) {
      case 'EXPIRING_NOW': urgencyMultiplier = input.liveStateConfirmed ? 1.10 : 1.25; break;
      case 'EXPIRING_TODAY': urgencyMultiplier = 1.10; break;
      case 'EXPIRING_SOON': urgencyMultiplier = 1.05; break;
      case 'EVERGREEN':
      case 'NORMAL':
      default: urgencyMultiplier = 1.0; break;
    }

    // ── Priority Score (0-100) ──
    // Revenue-maximization weighting:
    //   Expected $/min efficiency: 45% (scaled so $1.50/min reaches 100)
    //   Compound probability stack: 35% (normalized against realistic 0.55 ceiling)
    //   Expected net value:        20% (scaled so $50 net value reaches 100)
    let priorityScore = 0;
    if (expectedNetValue > 0 && pEligibility > 0.3) {
      const rateScore = Math.min(100, moneyPerMinute * 65);
      const compoundProb = pAvailable * pSolver * pAccepted * pPayer;
      const probabilityScore = Math.min(100, (compoundProb / 0.55) * 100);
      const valueScore = Math.min(100, expectedNetValue * 2);

      const rawScore = (rateScore * 0.45) + (probabilityScore * 0.35) + (valueScore * 0.20);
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
        estimatedExecutionMinutes: Number(totalMinutes.toFixed(2)),
        unavoidableCostUsd: Number(aiCost.toFixed(2)),
      },
    };
  }

  /**
   * Calculates a conversion priority score for an already-submitted PR.
   * Used by PostPRWorker to rank which open PRs to service first.
   *
   * conversionScore = reward × P(merge) × P(payer) ÷ estimated_minutes_to_completion
   */
  public static calculateConversionScore(params: {
    rewardAmount: number;
    pMerge: number;           // estimated probability of merge (0.0–1.0)
    pPayer: number;           // provider payout probability
    estimatedMinutesToCompletion: number;
  }): number {
    const { rewardAmount, pMerge, pPayer, estimatedMinutesToCompletion } = params;
    const minutes = Math.max(1, estimatedMinutesToCompletion);
    return (rewardAmount * pMerge * pPayer) / minutes;
  }

  /**
   * Dynamic NO-GO economics check.
   * Returns true if the opportunity should be REJECTED (not worth pursuing).
   *
   * Unlike a static ">=5 competing PRs" gate, this evaluates the full
   * economic picture: a $1,000 task with 5 weak competitors may still be worthwhile.
   */
  public static isNoGoEconomics(input: ScoringInput): { reject: boolean; reason: string } {
    const score = this.calculateOpportunityScore(input);

    // Dynamic threshold: minimum $0.10/min expected net cash
    // (i.e., at least $6/hour expected return after all probability discounts)
    const MIN_EXPECTED_CASH_PER_MINUTE = 0.10;

    if (score.moneyPerMinute < MIN_EXPECTED_CASH_PER_MINUTE && score.expectedNetValue > 0) {
      return {
        reject: true,
        reason: `NO-GO: Expected $${score.moneyPerMinute.toFixed(4)}/min < minimum $${MIN_EXPECTED_CASH_PER_MINUTE}/min threshold. ` +
          `Net value $${score.expectedNetValue}, priority ${score.priorityTier}.`,
      };
    }

    // Hard reject: zero or negative expected value
    if (score.expectedNetValue <= 0) {
      return {
        reject: true,
        reason: `NO-GO: Expected net value $${score.expectedNetValue} ≤ $0. Probabilities or AI cost make this unprofitable.`,
      };
    }

    // Solver confidence floor (don't waste compute on tasks the AI likely can't solve)
    const solverConf = input.solverConfidence ?? 0.75;
    if (solverConf < 0.3) {
      return {
        reject: true,
        reason: `NO-GO: Solver confidence ${(solverConf * 100).toFixed(0)}% < 30% minimum. Brain unlikely to produce acceptable patch.`,
      };
    }

    return { reject: false, reason: '' };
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
