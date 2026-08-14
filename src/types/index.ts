/**
 * Core Domain Models & Type Definitions
 * System: Autonomous Zero-Cash Internet Opportunity Hunter & Cash Capture Agent (Resilient-Pasteur)
 */

export type OpportunityStatus =
  | 'DISCOVERED'
  | 'UNVERIFIED'
  | 'VERIFYING'
  | 'VERIFIED'
  | 'ELIGIBILITY_CHECK'
  | 'ELIGIBLE'
  | 'SCORING'
  | 'READY'
  | 'EXECUTING'
  | 'COMPLETED'
  | 'PAYOUT_PENDING'
  | 'PAYOUT_CONFIRMED'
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
  | 'PAYOUT_FAILED';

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
  | 'AUTOMATION_PROHIBITED';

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
  id: string;
  opportunityId: string;
  ownerId: string;
  idempotencyKey: string;
  executionMode: 'DRY_RUN' | 'LIVE';
  executionStatus: 'PENDING' | 'EXECUTING' | 'SUCCESS' | 'FAILED' | 'REJECTED';
  executedAt: string;
  submissionPayload?: string;
  responseEvidence?: string;
  receiptReference?: string;
  errorMessage?: string;
  decayCheckPassed: boolean;
}

export type LedgerBucket =
  | 'DISCOVERED_VALUE'
  | 'ELIGIBLE_VALUE'
  | 'ATTEMPTED_VALUE'
  | 'PENDING_VALUE'
  | 'RECEIVED_CONFIRMED'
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
  transactionReference?: string;
  verifiedAt?: string;
  notes?: string;
}

export interface LedgerSummary {
  discoveredValueUsd: number;
  eligibleValueUsd: number;
  attemptedValueUsd: number;
  pendingValueUsd: number;
  confirmedReceivedUsd: number;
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
  emergencyStop: boolean;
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
