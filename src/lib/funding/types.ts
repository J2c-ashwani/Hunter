/**
 * FSI Funding Intelligence Engine — Core Domain Types
 * System: Autonomous Revenue Operating System
 *
 * Implements strict domain typing for public grants, contributions,
 * tax credits, and procurement programs across Canada and North America.
 *
 * Enforces CEO P0 Mandates:
 * 1. Granular ProgramType taxonomy (10 distinct categories).
 * 2. Deterministic EligibilityEvaluation statuses (no fabricated probabilities).
 * 3. Temporal correctness & intake status tracking.
 */

export type ProgramType =
  | 'GRANT'
  | 'CONTRIBUTION'
  | 'REPAYABLE_CONTRIBUTION'
  | 'LOAN'
  | 'TAX_CREDIT'
  | 'WAGE_SUBSIDY'
  | 'PROCUREMENT'
  | 'VOUCHER'
  | 'ADVISORY_RESOURCE'
  | 'INTERNSHIP_CO_FUNDING';

export type IntakeStatus =
  | 'OPEN'
  | 'CLOSED'
  | 'ROLLING'
  | 'UPCOMING'
  | 'UNKNOWN';

export type VerificationStatus =
  | 'OFFICIAL_VERIFIED'
  | 'STALE'
  | 'REQUIRES_RECHECK';

export type EligibilityEvaluation =
  | 'RULE_ELIGIBLE'
  | 'RULE_INELIGIBLE'
  | 'POTENTIALLY_ELIGIBLE'
  | 'INSUFFICIENT_INFORMATION';

export interface EligibilityRules {
  requiresIncorporation?: boolean;
  requiresForProfit?: boolean;
  maxEmployees?: number;
  minOperatingYears?: number;
  allowedIndustries?: string[];
  allowedPurposes?: string[];
  targetJurisdiction?: string;
  targetProvincesOrStates?: string[];
}

export interface FundingProgramRecord {
  id: string;
  programName: string;
  provider: string;
  programType: ProgramType;
  jurisdiction: string;          // 'Canada' | 'United States' | 'Global'
  provincesOrStates?: string[];   // e.g. ['ON', 'QC'], or undefined if national
  currency: string;              // 'CAD' | 'USD'
  status: IntakeStatus;
  intakeOpenAt?: string;
  intakeCloseAt?: string;
  nextIntakeKnown?: string;
  fundingMin: number;
  fundingMax: number;
  officialSourceUrl: string;
  eligibilityRules: EligibilityRules;
  eligibleCosts: string[];
  officialRequiredDocuments?: string[]; // Authoritative documents explicitly required by official portal
  verificationStatus: VerificationStatus;
  lastVerifiedAt: string;
  sourceUpdatedAt?: string;
  sourceHash?: string;
}

export interface CompanyProfile {
  companyName?: string;
  country: string;               // 'Canada' | 'United States' | 'Other'
  stateOrProvince?: string;       // e.g. 'ON', 'CA', 'BC'
  industry: string;              // e.g. 'CleanTech', 'Technology', 'Manufacturing'
  businessStage: string;         // 'Idea', 'Early Stage', 'Growth', 'Established'
  employeeCount?: number;
  isForProfit?: boolean;
  isIncorporated?: boolean;
  operatingYears?: number;
  fundingPurpose: string;        // 'R&D', 'Export', 'Hiring', 'Clean Tech', 'Digital'
  fundingAmountNeeded?: number;
  companyDescription?: string;
  keywords?: string[];
}

export interface MatchedOpportunity {
  programId: string;
  programName: string;
  provider: string;
  programType: ProgramType;
  jurisdiction: string;
  status: IntakeStatus;
  fundingMin: number;
  fundingMax: number;
  currency: string;
  fitScore: number;              // 0 to 100 (deterministic)
  eligibility: EligibilityEvaluation;
  matchedCriteria: string[];
  unverifiedCriteria: string[];
  ineligibleReasons?: string[];
  deadline?: string;
  officialSourceUrl: string;
  lastVerifiedAt: string;
  matchRationale?: string;       // Natural-language synthesis from Gemini/rules
  documentationStatus: 'OFFICIALLY_SPECIFIED' | 'NOT_SPECIFIED_BY_SOURCE';
  requiredDocuments: string[];    // Authoritative ONLY from official government source
  suggestedPreparationChecklist: string[]; // Advisory preparation guidance, never presented as legal requirement
  recommendedNextAction: string;
}

export interface FundingIntelligenceReport {
  generatedAt: string;
  query: CompanyProfile;
  totalMatches: number;
  matchedOpportunities: MatchedOpportunity[];
  advisoryResources: MatchedOpportunity[];
  closedOrUpcomingPrograms: MatchedOpportunity[];
  executiveSummary?: string;
}
