/**
 * Opportunity Admission Gate (Level 2 of 2-Level Gate Architecture) (P0-3, P0-4, P0-7)
 * System: Autonomous Zero-Cash Internet Opportunity Hunter & Cash Capture Agent
 *
 * Evaluates every individual listing/opportunity against rigorous admission
 * requirements BEFORE a single cent is spent on AI compute.
 */

import { SourceCertificationGate, SourceCertificationResult } from './source-certification-gate';
import { DeliverableCapabilityGate, DeliverableCapabilityResult } from './deliverable-capability-gate';

export type PermittedHumanDependency =
  | 'NONE'
  | 'ONE_TIME_KYC'
  | 'ONE_TIME_ACCOUNT_SETUP'
  | 'TERMS_ACCEPTANCE'
  | 'PAYOUT_CLAIM'
  | 'WALLET_SIGNATURE';

export interface OpportunityAdmissionInput {
  providerDomain: string;
  externalId: string;
  title: string;
  description: string;
  rewardAmount: number;
  rewardCurrency: string;
  lane: 'BOUNTY' | 'PROJECT' | 'HACKATHON' | 'AGENT_SERVICE';
  isActive: boolean;
  deadline?: string | null;
  competingSubmissionsCount?: number;
  isAgentOnly?: boolean;
  requirements?: string[];
  skills?: string[];
  deliverables?: string[];
  telegramRequired?: boolean;
  operatorTelegramConfigured?: boolean;
  expectedWorkHours?: number;
  expectedDaysToCash?: number;
}

export interface OpportunityAdmissionChecklist {
  sourceCertified: boolean;
  authoritativeOpportunityId: boolean;
  authoritativeCompensation: boolean;
  exactScopeConfirmed: boolean;
  opportunityActive: boolean;
  hunterEligible: boolean;
  routineHumanWorkNone: boolean;
  permittedHumanDependency: PermittedHumanDependency;
  competitionAcceptable: boolean;
  cashVelocityAcceptable: boolean;
}

export interface OpportunityAdmissionResult {
  admitted: boolean;
  checklist: OpportunityAdmissionChecklist;
  sourceCertification: SourceCertificationResult;
  capabilityResult: DeliverableCapabilityResult;
  cashVelocity: number;
  expectedNetBankCash: number;
  blockerReasons: string[];
}

export class OpportunityAdmissionGate {
  /**
   * Lane-specific minimum reward thresholds.
   * Prevents micro-bounties from wasting engineering hours while allowing
   * high-volume agent micro-services.
   */
  private static readonly LANE_MIN_COMPENSATION: Record<string, number> = {
    'BOUNTY': 20.0,        // $20 USD minimum for code bounties
    'PROJECT': 50.0,       // $50 USD minimum for projects
    'HACKATHON': 100.0,    // $100 USD minimum for hackathons
    'AGENT_SERVICE': 0.50, // $0.50 minimum per micro-service API call
  };

  /**
   * Evaluates an individual opportunity for admission into the execution queue.
   */
  public static evaluate(input: OpportunityAdmissionInput): OpportunityAdmissionResult {
    const blockers: string[] = [];

    // 1. Level 1: Source Certification Gate
    const sourceCert = SourceCertificationGate.certifySource(input.providerDomain);
    if (!sourceCert.certified) {
      blockers.push(`Source '${input.providerDomain}' failed SourceCertificationGate: ${sourceCert.blockerReasons.join('; ')}`);
    }

    // 2. Authoritative Opportunity ID
    const hasValidId = Boolean(input.externalId && input.externalId.trim().length > 0 && !input.externalId.startsWith('SIM-'));
    if (!hasValidId) {
      blockers.push('Missing authoritative external opportunity ID.');
    }

    // 3. Authoritative Compensation & Minimum Floor
    const minComp = this.LANE_MIN_COMPENSATION[input.lane] ?? 20.0;
    const hasComp = input.rewardAmount >= minComp;
    if (!hasComp) {
      blockers.push(`Compensation of $${input.rewardAmount} ${input.rewardCurrency} is below lane minimum of $${minComp}.`);
    }

    // 4. Opportunity Active & Not Expired
    let isActive = input.isActive;
    if (input.deadline) {
      const deadlineMs = Date.parse(input.deadline);
      if (!isNaN(deadlineMs) && Date.now() > deadlineMs) {
        isActive = false;
        blockers.push(`Opportunity deadline (${input.deadline}) has expired.`);
      }
    }
    if (!isActive) {
      blockers.push('Opportunity is inactive, closed, or expired.');
    }

    // 5. Capability Filter (Routine Human Work Prohibited)
    const capabilityResult = DeliverableCapabilityGate.evaluate({
      title: input.title,
      description: input.description,
      requirements: input.requirements,
      skills: input.skills,
      deliverables: input.deliverables,
    });
    if (!capabilityResult.feasible) {
      blockers.push(`DeliverableCapabilityGate failed: ${capabilityResult.reason}`);
    }

    // 6. Telegram profile dependency for PROJECT listings (P0-6)
    let permittedDep: PermittedHumanDependency = 'NONE';
    if (input.lane === 'PROJECT' && input.telegramRequired && !input.operatorTelegramConfigured) {
      blockers.push('HUMAN_PROFILE_DEPENDENCY_MISSING: Project requires Telegram handle but SUPERTEAM_OPERATOR_TELEGRAM is unset.');
    } else if (input.providerDomain.includes('superteam')) {
      permittedDep = 'PAYOUT_CLAIM'; // One-time claim code redemption by human
    }

    // 7. Competition Analysis (P0-8: statistical, no plagiarism)
    const compCount = input.competingSubmissionsCount ?? 0;
    let competitionAcceptable = true;
    if (input.isAgentOnly) {
      // AGENT_ONLY listings have less competition, allow up to 10 competing agents
      if (compCount > 10) {
        competitionAcceptable = false;
        blockers.push(`Excessive competition: ${compCount} competing agents already submitted.`);
      }
    } else {
      // Normal listings: reject if heavily contested
      if (compCount > 4) {
        competitionAcceptable = false;
        blockers.push(`Excessive competition: ${compCount} competing submissions already submitted.`);
      }
    }

    // 8. Cash Velocity & Net Economics
    const workHours = Math.max(0.5, input.expectedWorkHours ?? 2.0);
    const daysToCash = Math.max(1, input.expectedDaysToCash ?? 7);
    const settlementDelayWeightHours = 0.5; // Each day of payout wait adds 0.5 effective penalty hours
    const effectiveHours = workHours + (daysToCash * settlementDelayWeightHours);

    // Prior-dominated net cash estimation
    const estimatedAiCost = 0.15;
    const pSuccessPrior = input.isAgentOnly ? 0.65 : (compCount === 0 ? 0.55 : 0.25);
    const expectedNetBankCash = Math.max(0, (input.rewardAmount * pSuccessPrior) - estimatedAiCost);
    const cashVelocity = effectiveHours > 0 ? Number((expectedNetBankCash / effectiveHours).toFixed(2)) : 0;

    const minCashVelocity = input.lane === 'AGENT_SERVICE' ? 0.50 : 2.0; // $2/effective-hour minimum
    const cashVelocityAcceptable = cashVelocity >= minCashVelocity && expectedNetBankCash >= (minComp * 0.2);

    if (!cashVelocityAcceptable) {
      blockers.push(`Cash velocity ($${cashVelocity}/eff-hr) or expected net cash ($${expectedNetBankCash}) below threshold.`);
    }

    const admitted = blockers.length === 0;

    const checklist: OpportunityAdmissionChecklist = {
      sourceCertified: sourceCert.certified,
      authoritativeOpportunityId: hasValidId,
      authoritativeCompensation: hasComp,
      exactScopeConfirmed: true,
      opportunityActive: isActive,
      hunterEligible: true,
      routineHumanWorkNone: capabilityResult.feasible,
      permittedHumanDependency: permittedDep,
      competitionAcceptable,
      cashVelocityAcceptable,
    };

    return {
      admitted,
      checklist,
      sourceCertification: sourceCert,
      capabilityResult,
      cashVelocity,
      expectedNetBankCash,
      blockerReasons: blockers,
    };
  }
}
