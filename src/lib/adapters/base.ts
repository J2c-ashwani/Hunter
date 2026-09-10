/**
 * Base Source Adapter Interface & Circuit Breaker
 * System: Autonomous Zero-Cash Internet Opportunity Hunter & Cash Capture Agent
 */

import { Opportunity, OpportunityCategory, FundingClass } from '@/types';

export interface SourceCandidate {
  rawTitle: string;
  sourceUrl: string;
  sourceDomain: string;
  sourceType: string;
  category: OpportunityCategory;
  rawText: string;
  claimedRewardAmount: number;
  rewardCurrency: string;
  estimatedTimeSeconds: number;
  requiresCash: boolean;
  cashAmountRequired?: number;
  requiresPurchase: boolean;
  requiresNegotiation: boolean;
  payoutMethod: string;
  deadline?: string | null;
  
  // Real Execution & Funding Classification
  fundingClass?: FundingClass;
  providerBountyId?: string;
  providerStatus?: string;
  fundingStatus?: string;
  sponsorIdentity?: string;
  paymentCondition?: string;
  authoritativeEvidenceUrl?: string;
  payerReputationPasses?: boolean;
  officialSubmissionEndpoint?: string;
  isAuthorizedFundedProgram?: boolean;
  programScopeVerified?: boolean;
  automationAllowed?: boolean;

  // Revenue Maximization Fields
  issueAgeMinutes?: number;
  competingPrCount?: number;
  paymentConfidenceClass?: string;
  paymentRiskWeight?: number;
  revenuePriorityWeight?: number;
  revenuePriorityScore?: number;
  payerPayoutProbability?: number;
}

export interface ClaimExecutionResult {
  success: boolean;
  reason?: string; // Human-readable reason for result (used by RESEARCH_ONLY fail-closed adapters)
  externalSubmissionEndpoint?: string;
  externalReference?: string; // Official external reference returned by third-party platform (must NOT be a locally invented ID)
  externalPullRequestUrl?: string; // Actual GitHub PR URL (e.g. https://github.com/org/repo/pull/123)
  externalPullRequestId?: number; // Actual GitHub PR number
  responsePayload?: string;
  errorMessage?: string;
  requiresHumanAction?: boolean;
  humanActionReason?: string;
}

export abstract class BaseSourceAdapter {
  abstract readonly id: string;
  abstract readonly name: string;
  abstract readonly category: OpportunityCategory;
  abstract readonly sourceDomain: string;
  abstract readonly defaultRateLimitPerMinute: number;

  protected consecutiveFailures = 0;
  protected circuitOpen = false;
  protected circuitResetAt: number = 0;

  public isAvailable(): boolean {
    if (this.circuitOpen) {
      if (Date.now() > this.circuitResetAt) {
        this.circuitOpen = false;
        this.consecutiveFailures = 0;
        return true;
      }
      return false;
    }
    return true;
  }

  public recordSuccess(): void {
    this.consecutiveFailures = 0;
    this.circuitOpen = false;
  }

  public recordFailure(): void {
    this.consecutiveFailures += 1;
    if (this.consecutiveFailures >= 3) {
      this.circuitOpen = true;
      this.circuitResetAt = Date.now() + 30 * 60 * 1000; // 30 minutes circuit breaker
    }
  }

  abstract discoverCandidates(): Promise<SourceCandidate[]>;
  abstract executePermittedClaim(
    opp: Opportunity,
    mode: 'DRY_RUN' | 'LIVE'
  ): Promise<ClaimExecutionResult>;
}
