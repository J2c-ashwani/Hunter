/**
 * Eligibility Verification Engine
 * System: Autonomous Zero-Cash Internet Opportunity Hunter & Cash Capture Agent
 */

import { OwnerProfile, EligibilityStatus } from '@/types';

export interface EligibilityRequirement {
  jurisdictions?: string[];
  requiredPlatforms?: string[];
  requiresPaypalKyc?: boolean;
  requiresBankAccount?: boolean;
  requiresPanTaxDoc?: boolean;
  minAgeYears?: number;
}

export interface EligibilityResult {
  status: EligibilityStatus;
  score: number; // 0-100
  matchedCriteria: string[];
  unmetCriteria: string[];
  requiresManualReview: boolean;
  manualReviewReason?: string;
}

export class EligibilityEngine {
  /**
   * Evaluates the owner's real verified profile against opportunity constraints.
   * Hard Rule: Never fabricate eligibility, never assume fake identities.
   */
  public static evaluateEligibility(
    owner: OwnerProfile,
    requirements: EligibilityRequirement
  ): EligibilityResult {
    const matchedCriteria: string[] = [];
    const unmetCriteria: string[] = [];
    let requiresManualReview = false;
    let manualReviewReason: string | undefined;

    // 1. Jurisdiction Check
    if (requirements.jurisdictions && requirements.jurisdictions.length > 0) {
      const isGlobal = requirements.jurisdictions.includes('GLOBAL') || requirements.jurisdictions.includes('ALL');
      const hasMatchingJurisdiction = isGlobal || requirements.jurisdictions.some((j) =>
        owner.jurisdictions.includes(j.toUpperCase()) ||
        owner.country.toUpperCase() === j.toUpperCase()
      );

      if (hasMatchingJurisdiction) {
        matchedCriteria.push(`Jurisdiction matches: [${requirements.jurisdictions.join(', ')}]`);
      } else {
        unmetCriteria.push(
          `Owner jurisdiction [${owner.jurisdictions.join(', ')}] does not qualify for required [${requirements.jurisdictions.join(', ')}]`
        );
      }
    } else {
      matchedCriteria.push('No geographic restrictions specified (Open)');
    }

    // 2. Platform Account Verification
    if (requirements.requiredPlatforms && requirements.requiredPlatforms.length > 0) {
      for (const platform of requirements.requiredPlatforms) {
        if (owner.verifiedPlatforms.includes(platform)) {
          matchedCriteria.push(`Owner has verified platform account: ${platform}`);
        } else {
          unmetCriteria.push(`Missing verified platform account: ${platform}`);
        }
      }
    }

    // 3. Payment Rails & KYC Requirements
    if (requirements.requiresPaypalKyc) {
      if (owner.paypalEmail && owner.paypalKycVerified) {
        matchedCriteria.push('Verified PayPal account with completed KYC confirmed');
      } else {
        unmetCriteria.push('Active KYC-verified PayPal account required');
      }
    }

    if (requirements.requiresBankAccount) {
      if (owner.bankAccountConfigured) {
        matchedCriteria.push('Configured bank payout destination available');
      } else {
        unmetCriteria.push('Verified bank account routing required');
      }
    }

    if (requirements.requiresPanTaxDoc) {
      if (owner.taxPanProvided) {
        matchedCriteria.push('PAN / Tax compliance documentation verified on file');
      } else {
        requiresManualReview = true;
        manualReviewReason = 'International payout tax declaration form required';
      }
    }

    // Score computation
    const totalChecks = matchedCriteria.length + unmetCriteria.length;
    let score = totalChecks > 0 ? (matchedCriteria.length / totalChecks) * 100 : 100;

    if (unmetCriteria.length > 0) {
      score = 0; // Hard fail if any strict criteria is unmet
      return {
        status: 'INELIGIBLE',
        score: 0,
        matchedCriteria,
        unmetCriteria,
        requiresManualReview: false,
      };
    }

    if (requiresManualReview) {
      return {
        status: 'REQUIRES_MANUAL_REVIEW',
        score: 75,
        matchedCriteria,
        unmetCriteria,
        requiresManualReview: true,
        manualReviewReason,
      };
    }

    return {
      status: 'ELIGIBLE',
      score: 100,
      matchedCriteria,
      unmetCriteria,
      requiresManualReview: false,
    };
  }
}
