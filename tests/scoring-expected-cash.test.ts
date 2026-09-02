import { describe, it, expect } from 'vitest';
import { ScoringEngine, ScoringInput, PROVIDER_PAYOUT_PROBABILITY } from '../src/lib/engine/scoring';

describe('Revenue Maximization Scoring Engine', () => {
  describe('1. EXPECTED_NET_CASH_PER_MINUTE Formula', () => {
    it('subtracts AI cost from numerator and divides by total minutes (not mixing cost in denominator)', () => {
      const input: ScoringInput = {
        rewardAmount: 100,
        rewardCurrency: 'USD',
        estimatedTimeSeconds: 1800, // 30 engineering minutes
        expectedRevisionMinutes: 10, // 10 revision minutes -> 40 total minutes
        computeCostUsd: 0.20,
        legitimacyScore: 90,
        eligibilityScore: 90,
        payoutCertainty: 85,
        riskScore: 10,
        urgency: 'NORMAL',
        cashRequired: 0,
        liveStateConfirmed: true,
        bountyStillActive: true,
        competingPrCount: 0,
        solverConfidence: 0.80,
        payerPayoutProbability: 0.85,
      };

      const score = ScoringEngine.calculateOpportunityScore(input);

      // Expected calculation:
      // netRewardBase = 100 - 0.50 (fees) = 99.50
      // pAvailable = 0.95 (live state confirmed)
      // pSolver = 0.80
      // pAccepted = 0.85 (0 competing)
      // pPayer = 0.85
      // expectedGrossCash = 99.50 * 0.95 * 0.80 * 0.85 * 0.85 = ~54.639
      // expectedNetCash = 54.639 - 0.20 = ~54.439
      // totalMinutes = 30 + 10 = 40
      // moneyPerMinute = 54.439 / 40 = ~1.361

      expect(score.expectedNetValue).toBeGreaterThan(50);
      expect(score.moneyPerMinute).toBeGreaterThan(1.0);
      expect(score.priorityTier).toBe('P0');
    });

    it('ranks fresh $75 task with 0 competitors higher than stale $500 task with 5 competitors', () => {
      const freshTask: ScoringInput = {
        rewardAmount: 75,
        rewardCurrency: 'USD',
        estimatedTimeSeconds: 900, // 15 mins
        expectedRevisionMinutes: 5,
        issueAgeMinutes: 45, // <2h fresh sniper
        competingPrCount: 0,
        solverConfidence: 0.85,
        payerPayoutProbability: 0.85,
        legitimacyScore: 95,
        eligibilityScore: 95,
        payoutCertainty: 85,
        riskScore: 5,
        urgency: 'EXPIRING_NOW',
        cashRequired: 0,
      };

      const staleTask: ScoringInput = {
        rewardAmount: 500,
        rewardCurrency: 'USD',
        estimatedTimeSeconds: 14400, // 4 hours
        expectedRevisionMinutes: 3600 / 60, // 60 mins
        issueAgeMinutes: 2880, // 2 days old
        competingPrCount: 5, // heavy competition
        solverConfidence: 0.50,
        payerPayoutProbability: 0.50,
        legitimacyScore: 70,
        eligibilityScore: 80,
        payoutCertainty: 50,
        riskScore: 40,
        urgency: 'NORMAL',
        cashRequired: 0,
      };

      const freshScore = ScoringEngine.calculateOpportunityScore(freshTask);
      const staleScore = ScoringEngine.calculateOpportunityScore(staleTask);

      // Fresh task should yield significantly higher $/min
      expect(freshScore.moneyPerMinute).toBeGreaterThan(staleScore.moneyPerMinute);
      expect(freshScore.priorityScore).toBeGreaterThan(staleScore.priorityScore);
    });
  });

  describe('2. Provider Payout Prior Probabilities & Dynamic Learning', () => {
    it('defines prior probabilities below 1.0 for all providers (not empirical until historical data exists)', () => {
      expect(PROVIDER_PAYOUT_PROBABILITY['PREFUNDED_VERIFIED']).toBe(0.85);
      expect(PROVIDER_PAYOUT_PROBABILITY['PAYMENT_COMMITMENT_VERIFIED']).toBe(0.70);
      expect(PROVIDER_PAYOUT_PROBABILITY['GITCOIN_TASK']).toBe(0.60);
      expect(PROVIDER_PAYOUT_PROBABILITY['UNVERIFIED_BOUNTY']).toBe(0.40);

      // No provider may be hardcoded to 1.0
      for (const [provider, prob] of Object.entries(PROVIDER_PAYOUT_PROBABILITY)) {
        expect(prob).toBeLessThan(1.0);
        expect(prob).toBeGreaterThan(0.0);
      }
    });

    it('replaces prior with observed conversion rate when historical outcomes exist', () => {
      // Prior fallback when no observed data
      expect(ScoringEngine.getEffectivePayoutProbability('PREFUNDED_VERIFIED')).toBe(0.85);

      // Replaces with observed actual conversion rate
      const observedRate = 0.92;
      expect(ScoringEngine.getEffectivePayoutProbability('PREFUNDED_VERIFIED', observedRate)).toBe(0.92);
    });

    it('scores Algora escrow higher than identically-priced Opire commitment', () => {
      const base: ScoringInput = {
        rewardAmount: 100,
        rewardCurrency: 'USD',
        estimatedTimeSeconds: 1800,
        legitimacyScore: 85,
        eligibilityScore: 90,
        payoutCertainty: 80,
        riskScore: 15,
        urgency: 'NORMAL',
        cashRequired: 0,
        competingPrCount: 0,
      };

      const algoraScore = ScoringEngine.calculateOpportunityScore({
        ...base,
        payerPayoutProbability: PROVIDER_PAYOUT_PROBABILITY['PREFUNDED_VERIFIED'], // 0.85
      });

      const opireScore = ScoringEngine.calculateOpportunityScore({
        ...base,
        payerPayoutProbability: PROVIDER_PAYOUT_PROBABILITY['PAYMENT_COMMITMENT_VERIFIED'], // 0.70
      });

      expect(algoraScore.expectedNetValue).toBeGreaterThan(opireScore.expectedNetValue);
      expect(algoraScore.moneyPerMinute).toBeGreaterThan(opireScore.moneyPerMinute);
    });
  });

  describe('3. Dynamic NO-GO Economics Gate', () => {
    it('rejects tasks with negative or zero net expected value', () => {
      const worthlessInput: ScoringInput = {
        rewardAmount: 0,
        rewardCurrency: 'USD',
        estimatedTimeSeconds: 3600,
        legitimacyScore: 10,
        eligibilityScore: 10,
        payoutCertainty: 10,
        riskScore: 90,
        urgency: 'NORMAL',
        cashRequired: 0,
      };

      const check = ScoringEngine.isNoGoEconomics(worthlessInput);
      expect(check.reject).toBe(true);
      expect(check.reason).toContain('NO-GO');
    });

    it('rejects tasks where AI solver confidence is below 30%', () => {
      const lowConfidenceInput: ScoringInput = {
        rewardAmount: 200,
        rewardCurrency: 'USD',
        estimatedTimeSeconds: 1800,
        legitimacyScore: 90,
        eligibilityScore: 90,
        payoutCertainty: 85,
        riskScore: 10,
        urgency: 'NORMAL',
        cashRequired: 0,
        solverConfidence: 0.20, // Only 20% confident
      };

      const check = ScoringEngine.isNoGoEconomics(lowConfidenceInput);
      expect(check.reject).toBe(true);
      expect(check.reason).toContain('Solver confidence');
    });

    it('permits a high-value $1,000 task with 5 competitors if expected cash/min is viable', () => {
      const bigTask: ScoringInput = {
        rewardAmount: 1000,
        rewardCurrency: 'USD',
        estimatedTimeSeconds: 3600, // 60 mins
        expectedRevisionMinutes: 30, // 30 mins -> 90 mins total
        computeCostUsd: 0.50,
        competingPrCount: 5,
        solverConfidence: 0.70,
        payerPayoutProbability: 0.85,
        legitimacyScore: 95,
        eligibilityScore: 95,
        payoutCertainty: 85,
        riskScore: 10,
        urgency: 'NORMAL',
        cashRequired: 0,
        liveStateConfirmed: true,
        bountyStillActive: true,
      };

      const check = ScoringEngine.isNoGoEconomics(bigTask);
      expect(check.reject).toBe(false);
    });
  });

  describe('4. PostPRWorker Conversion Scoring', () => {
    it('ranks a near-finished $100 PR higher than a brand new $150 task', () => {
      // Near-finished: 2 revisions already done, high P(merge), ~5 mins left
      const nearFinishedScore = ScoringEngine.calculateConversionScore({
        rewardAmount: 100,
        pMerge: 0.85,
        pPayer: 0.85,
        estimatedMinutesToCompletion: 5,
      });

      // Brand new: 0 revisions done, lower P(merge), ~45 mins left
      const brandNewScore = ScoringEngine.calculateConversionScore({
        rewardAmount: 150,
        pMerge: 0.50,
        pPayer: 0.70,
        estimatedMinutesToCompletion: 45,
      });

      // Near-finished PR conversion velocity must outrank new task
      expect(nearFinishedScore).toBeGreaterThan(brandNewScore);
    });
  });
});
