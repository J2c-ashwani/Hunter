/**
 * Core Domain Models & Type Definitions
 * System: Autonomous Zero-Cash Internet Opportunity Hunter & Cash Capture Agent (Resilient-Pasteur)
 */

export type OpportunityStatus =
  | 'DISCOVERED'
  | 'RESEARCH_DISCOVERED'
  | 'QUALIFIED'
  | 'READY_FOR_WORK'
  | 'SOLVING'
  | 'TESTING'
  | 'PATCH_VERIFIED'
  | 'PUSHING'
  | 'PR_CREATED'
  | 'UNDER_REVIEW'
  | 'MERGED'
  | 'PAYOUT_CONFIRMED'
  | 'PROVIDER_PAYMENT_CONFIRMED'
  | 'STRIPE_BALANCE_RECEIVED'
  | 'PAYOUT_CREATED'
  | 'PAYOUT_PAID'
  | 'BANK_RECEIVED'
  | 'UNVERIFIED'
  | 'VERIFYING'
  | 'VERIFIED'
  | 'ELIGIBILITY_CHECK'
  | 'ELIGIBLE'
  | 'SCORING'
  | 'READY'
  | 'EXECUTING'
  | 'SUBMITTED'
  | 'APPROVED'
  | 'PAYOUT_PENDING'
  | 'CONFIRMED_RECEIVED'
  | 'PAYMENT_UNMATCHED'
  | 'REJECTED'
  | 'INELIGIBLE'
  | 'SCAM_SUSPECTED'
  | 'CASH_REQUIRED'
  | 'NEGOTIATION_REQUIRED'
  | 'LONG_TASK'
  | 'AUTOMATION_PROHIBITED'
  | 'HUMAN_REQUIRED'
  | 'EXPIRED'
  | 'EXECUTION_FAILED'
  | 'PAYOUT_FAILED'
  | 'FALSE_POSITIVE_BOUNTY'      // Regex captured non-bounty text (e.g. "$20M" → "$20")
  | 'REJECTED_PROVIDER_REWARD'   // Provider explicitly rejected reward creation
  | 'STALE_ALREADY_SOLVED'       // Task was already solved by another contributor
  | 'AMOUNT_MISMATCH'            // Authoritative amount differs significantly from regex-parsed amount
  | 'PAYOUT_RAIL_UNAVAILABLE';   // No configured receiving account for this payment rail

export type OpportunityCategory =
  | 'SETTLEMENT_UNCLAIMED'
  | 'BOUNTY_SECURITY'
  | 'REBATE_PROMOTION'
  | 'MICRO_TASK'
  | 'COMPETITION_PRIZE'
  | 'OTHER_ZERO_CASH';

export type AutomationStatus =
  | 'AUTOMATION_ALLOWED'
  | 'AUTOMATION_UNKNOWN'
  | 'AUTOMATION_PROHIBITED'
  | 'RESEARCH_ONLY';

export type EligibilityStatus =
  | 'ELIGIBLE'
  | 'INELIGIBLE'
  | 'UNVERIFIED'
  | 'REQUIRES_MANUAL_REVIEW';

export type PriorityTier = 'P0' | 'P1' | 'P2' | 'P3' | 'P4' | 'P5';

export type PayoutMethodType =
  | 'PAYPAL'
  | 'BANK_TRANSFER'
  | 'ACH'
  | 'WIRE'
  | 'STRIPE_CONNECT'
  | 'CRYPTO'             // Generic crypto — asset + network stored separately
  | 'PLATFORM_BALANCE'
  | 'GIFT_CARD'
  | 'OTHER';

export type UrgencyLevel =
  | 'EXPIRING_NOW'      // < 24h
  | 'EXPIRING_TODAY'    // < 48h
  | 'EXPIRING_SOON'     // < 7 days
  | 'NORMAL'
  | 'EVERGREEN';

export interface OpportunityScore {
  legitimacyScore: number;           // 0-100
  eligibilityScore: number;          // 0-100
  payoutCertainty: number;           // 0-100
  riskScore: number;                 // 0-100 (lower is better)
  expectedNetValue: number;          // Net USD after fees & probabilities
  moneyPerMinute: number;            // Expected Net Value / Estimated Minutes
  priorityScore: number;             // 0-100 combined ranking
  priorityTier: PriorityTier;
  calculationBreakdown: {
    grossRewardUsd: number;
    estimatedFeesUsd: number;
    probabilitySuccess: number;
    estimatedExecutionMinutes: number;
    unavoidableCostUsd: number;
  };
}

export interface OpportunityEvidence {
  id: string;
  opportunityId: string;
  sourceUrl: string;
  termsSnapshotText: string;
  rewardProofText: string;
  eligibilityCitations: string[];
  automationPermissionCitations: string[];
  sha256Hash: string;
  capturedAt: string;
}

export type FundingClass =
  | 'PREFUNDED_VERIFIED'          // Class A: Authoritative provider evidence proves money is already funded/reserved/charged
  | 'PAYMENT_COMMITMENT_VERIFIED' // Class B: Real provider bounty + identifiable sponsor + valid payment mechanism + payout terms, but funds not proven prefunded
  | 'UNVERIFIED_BOUNTY'           // Class C: GitHub label/comment/text only. No authoritative provider-side financial evidence
  | 'FALSE_POSITIVE';             // Class X: Confirmed not a real bounty

/**
 * Verification Level — HOW the bounty was verified.
 * Orthogonal to FundingClass (which describes WHAT was verified).
 * An API can verify either an escrowed bounty or merely a payment commitment.
 */
export type VerificationLevel =
  | 'PROVIDER_API_VERIFIED'       // Structured provider API confirmed bounty record
  | 'PROVIDER_PAGE_VERIFIED'      // Provider web page contained structured bounty data
  | 'UNVERIFIED';                 // Regex/heuristic only — not authoritative

/**
 * Claim execution statuses including voided states for reclassified phantom claims.
 * Preserves history while marking claims as non-payable.
 */
export type ClaimVoidReason =
  | 'VOIDED_FALSE_POSITIVE'       // Claimed bounty was never real
  | 'VOIDED_REJECTED_REWARD'      // Provider explicitly rejected the reward
  | 'VOIDED_STALE_TASK';          // Task was already solved

export interface Opportunity {
  id: string;
  title: string;
  category: OpportunityCategory;
  sourceUrl: string;
  sourceDomain: string;
  sourceType: string;
  description: string;
  rewardAmount: number;
  rewardCurrency: string;
  netUsdEquivalent: number;
  estimatedTimeSeconds: number;
  cashRequired: number;              // HARD POLICY: MUST BE 0
  negotiationRequired: boolean;      // HARD POLICY: MUST BE FALSE
  purchaseRequired: boolean;         // HARD POLICY: MUST BE FALSE
  eligibilityStatus: EligibilityStatus;
  automationStatus: AutomationStatus;
  payoutMethod: PayoutMethodType;
  payoutPurposeCode: string;         // Dynamic RBI Code: P1505 (Settlement), P1107 (Prize), P0802 (Bounty), P0803 (Micro-task), P1306 (Rebate)
  deadline: string | null;
  urgency: UrgencyLevel;
  
  // Real Execution & Funding Classification
  fundingClass?: FundingClass;
  providerBountyId?: string;
  providerStatus?: string;
  fundingStatus?: string;
  sponsorIdentity?: string;
  paymentCondition?: string;
  authoritativeEvidenceUrl?: string;
  payerReputationPasses?: boolean;
  externalSubmissionEndpoint?: string;
  externalReference?: string;        // Returned by the official external platform
  payoutTransactionId?: string;      // Verified on the payout rail
  
  // Scores
  legitimacyScore: number;
  eligibilityScore: number;
  payoutCertainty: number;
  riskScore: number;
  expectedNetValue: number;
  moneyPerMinute: number;
  priorityScore: number;
  priorityTier: PriorityTier;
  
  status: OpportunityStatus;
  statusReason?: string;
  humanActionRequiredReason?: string;
  humanActionInstructions?: string;
  
  // Provenance & Timestamps
  firstSeenAt: string;
  lastVerifiedAt: string;
  expiresAt: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface OpportunityClaim {
  id: string;                         // internal_claim_id generated by database
  opportunityId: string;
  ownerId: string;
  idempotencyKey: string;
  executionMode: 'DRY_RUN' | 'LIVE';
  executionStatus: 'PENDING' | 'EXECUTING' | 'SUBMITTED' | 'SUCCESS' | 'FAILED' | 'REJECTED';
  executedAt: string;
  submissionPayload?: string;
  responseEvidence?: string;
  externalSubmissionEndpoint?: string;
  externalReference?: string;         // Official platform confirmation reference (NULL if not submitted)
  payoutTransactionId?: string;       // Independent rail transaction ID (NULL until cleared on rail)
  reconciliationStatus: 'UNRECONCILED' | 'PENDING_SETTLEMENT' | 'MATCHED_CONFIRMED' | 'UNMATCHED';
  errorMessage?: string;
  decayCheckPassed: boolean;
}

export type LedgerBucket =
  | 'DISCOVERED_VALUE'
  | 'ELIGIBLE_VALUE'
  | 'SUBMITTED_VALUE'
  | 'PENDING_VALUE'
  | 'ONCHAIN_SETTLED'
  | 'CRYPTO_WALLET_RECEIVED'
  | 'RECEIVED_CONFIRMED'
  | 'PAYMENT_UNMATCHED'
  | 'FAILED_VALUE'
  | 'REJECTED_VALUE';

export interface LedgerEntry {
  id: string;
  timestamp: string;
  claimId?: string;
  opportunityId?: string;
  bucket: LedgerBucket;
  grossAmount: number;
  fees: number;
  netAmount: number;
  currency: string;
  exchangeRateToUsd: number;
  netUsdEquivalent: number;
  payoutMethod: PayoutMethodType;
  purposeCode: string;
  externalReference?: string;
  payoutTransactionId?: string;
  transactionReference?: string;
  verifiedAt?: string;
  notes?: string;
}

export interface UnmatchedPayment {
  id: string;
  rail: PayoutMethodType;
  payoutTransactionId: string;
  grossAmount: number;
  currency: string;
  usdEquivalent: number;
  payerIdentifier?: string;
  receivedAt: string;
  unmatchedReason: string;
  rawMetadata?: string;
}

export interface LedgerSummary {
  discoveredValueUsd: number;
  eligibleValueUsd: number;
  submittedValueUsd: number;
  pendingValueUsd: number;
  confirmedReceivedUsd: number;
  unmatchedValueUsd: number;
  failedValueUsd: number;
  rejectedValueUsd: number;
  totalFeesUsd: number;
  netClearedUsd: number;
  paypalClearedUsd?: number;
  bankClearedUsd?: number;
  platformClearedUsd?: number;
  totalEntriesCount: number;
}

export interface OwnerProfile {
  id: string;
  fullName: string;
  email: string;
  country: string;
  region: string;
  jurisdictions: string[];           // e.g. ['US', 'IN', 'GLOBAL']
  languages: string[];
  paypalEmail?: string;
  paypalKycVerified: boolean;
  bankAccountConfigured: boolean;
  bankRoutingDetailsMasked?: string;
  taxPanProvided: boolean;           // Compliance requirement for Indian PayPal / international
  purposeCode: string;               // e.g. 'P0802' for Software/IT services / rewards
  verifiedPlatforms: string[];       // e.g. ['GitHub', 'HackerOne', 'Kaggle']
  createdAt: string;
  updatedAt: string;
}

export interface AuditLog {
  id: string;
  timestamp: string;
  workerName: string;
  action: string;
  targetId?: string;
  actor: 'AUTONOMOUS_AGENT' | 'OWNER' | 'SYSTEM_CRON';
  policyCheckResult: 'PASS' | 'FAIL' | 'BLOCKED' | 'WARNED';
  reason?: string;
  metadata?: Record<string, unknown>;
}

export interface SecurityEvent {
  id: string;
  timestamp: string;
  severity: 'INFO' | 'LOW' | 'MEDIUM' | 'HIGH' | 'CRITICAL';
  eventType:
    | 'PROMPT_INJECTION_DETECTED'
    | 'SCAM_TRAP_BLOCKED'
    | 'CASH_REQUIREMENT_INTERCEPTED'
    | 'EMERGENCY_STOP_TRIGGERED'
    | 'UNAUTHORIZED_ACCESS_ATTEMPT'
    | 'RATE_LIMIT_EXCEEDED'
    | 'CIRCUIT_BREAKER_TRIPPED';
  sourceDomain?: string;
  details: string;
  sanitizedPayloadSummary?: string;
}

export interface SystemSettings {
  id: string;
  dryRunMode: boolean;
  liveExecutionEnabled: boolean;
  autoExecutionEnabled: boolean;     // Autonomous-First: automatically execute permitted ready claims
  executionEmergencyStop: boolean;   // Blocks execution & payout only, NOT discovery/research
  researchEnabled: boolean;          // Controls whether discovery/research cycle runs
  dailyBenchmarkUsd: number;         // Default $100
  continuousHuntingEnabled: boolean;
  scanIntervalSeconds: number;       // Default 300 (5 mins)
  autoExecutionP0Only: boolean;
  maxExecutionTimeMinutes: number;   // Max time allowed for single task
  tier3AiModelEnabled: boolean;
  updatedAt: string;
}

export interface DailyMetric {
  date: string;                      // YYYY-MM-DD
  targetBenchmarkUsd: number;
  cashCapturedTodayUsd: number;
  pendingPayoutsUsd: number;
  verifiedRewardsUsd: number;
  opportunitiesFound: number;
  opportunitiesVerified: number;
  opportunitiesEligible: number;
  opportunitiesExecuted: number;
  successfulClaims: number;
  autonomousCompletedCount: number;  // Completed 100% autonomously with 0 human intervention
  autonomousCompletionRate: number;  // (autonomousCompletedCount / totalLegitimateExecutable) * 100
  failedClaims: number;
  scamsRejected: number;
  averageMoneyPerMinute: number;
  huntingHoursActive: number;
  paypalClearedUsd?: number;
  bankClearedUsd?: number;
  platformClearedUsd?: number;
}

export interface PullRequestProof {
  githubPrUrl: string;       // e.g. https://github.com/owner/repo/pull/123
  githubPrId: number;        // Numerical GitHub API PR ID
  githubPrNumber: number;    // PR number within repository
  commitSha: string;         // Head commit SHA of the contribution
  forkOwner: string;         // Fork repository owner
  forkRepo: string;          // Fork repository name
  branchName: string;        // Branch pushed
  merged?: boolean;
  mergedAt?: string | null;
}

export interface DeltaTestReport {
  passed: boolean;
  baselineFailuresCount: number;
  baselineFailures: string[];
  postPatchFailuresCount: number;
  postPatchFailures: string[];
  newRegressionsCount: number;
  newRegressions: string[];
  regressionTestPassed: boolean;
  testExecutionDurationMs: number;
  rawOutputSnippet?: string;
  typecheckPassed?: boolean;
  typecheckError?: string;
  buildPassed?: boolean;
  buildError?: string;
}

export interface DiffAuditReport {
  passed: boolean;
  linesAdded: number;
  linesDeleted: number;
  totalLinesChanged: number;
  productionLinesChanged?: number;
  testLinesChanged?: number;
  docLinesChanged?: number;
  generatedLinesChanged?: number;
  compactionRequired?: boolean;
  riskTier?: 'NORMAL' | 'HIGH_RISK' | 'FAIL_CLOSED';
  filesModifiedCount: number;
  filesModified: string[];
  sensitivePatternsMatched: string[];
  circuitBreakerTripped: boolean;
  circuitBreakerReason?: string;
  diffText?: string;
}
