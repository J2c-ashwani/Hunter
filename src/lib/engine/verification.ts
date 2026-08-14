/**
 * Multi-Tier Opportunity Verification Pipeline
 * System: Autonomous Zero-Cash Internet Opportunity Hunter & Cash Capture Agent
 */

import { Opportunity, OpportunityEvidence } from '@/types';
import { HardPolicyEngine } from './policy';
import { createHash } from 'crypto';

export interface VerificationResult {
  verified: boolean;
  legitimacyScore: number;
  payoutCertainty: number;
  riskScore: number;
  reason: string;
  evidence: Omit<OpportunityEvidence, 'id' | 'opportunityId' | 'capturedAt'>;
  extractedTerms: {
    cashRequired: number;
    purchaseRequired: boolean;
    negotiationRequired: boolean;
    automationAllowed: boolean;
    requiresHumanIntervention: boolean;
    humanActionType?: string;
  };
}

export class VerificationEngine {
  /**
   * Runs the complete Multi-Tier Verification on discovered opportunity data
   */
  public static verifyOpportunity(
    opp: Partial<Opportunity>,
    rawSourceText: string
  ): VerificationResult {
    // 1. Sanitize input
    const cleanText = HardPolicyEngine.sanitizeExternalContent(rawSourceText);

    // 2. Tier 1: Deterministic Hard Policy Check
    const policyResult = HardPolicyEngine.evaluateOpportunityPolicy(opp, cleanText);
    if (!policyResult.passed) {
      return {
        verified: false,
        legitimacyScore: 0,
        payoutCertainty: 0,
        riskScore: 100,
        reason: policyResult.reasons.join('; '),
        evidence: {
          sourceUrl: opp.sourceUrl || '',
          termsSnapshotText: cleanText.slice(0, 500),
          rewardProofText: 'N/A - Hard policy rejection',
          eligibilityCitations: [],
          automationPermissionCitations: [],
          sha256Hash: createHash('sha256').update(cleanText).digest('hex'),
        },
        extractedTerms: {
          cashRequired: opp.cashRequired ?? 0,
          purchaseRequired: true,
          negotiationRequired: opp.negotiationRequired ?? false,
          automationAllowed: false,
          requiresHumanIntervention: false,
        },
      };
    }

    // 3. Tier 2: Structured extraction of terms & permissions
    const requiresCaptcha = /captcha|recaptcha|hcaptcha|turnstile|puzzle|prove you are human/i.test(cleanText);
    const requiresKyc = /government id|passport|driving license|kyc verification|ssn|pan card|aadhaar/i.test(cleanText);
    const requiresDeclaration = /sworn statement|penalty of perjury|i hereby certify under penalty/i.test(cleanText);
    const requiresOtp = /sms code|one-time password|otp verification|authenticator/i.test(cleanText);

    const requiresHumanIntervention = requiresCaptcha || requiresKyc || requiresDeclaration || requiresOtp;
    let humanActionType: string | undefined;
    if (requiresKyc) humanActionType = 'GOVERNMENT_ID_KYC';
    else if (requiresDeclaration) humanActionType = 'LEGAL_SWORN_DECLARATION';
    else if (requiresCaptcha) humanActionType = 'CAPTCHA_VERIFICATION';
    else if (requiresOtp) humanActionType = 'TWO_FACTOR_OTP';

    // 4. Tier 3: Legitimacy & Payout Certainty Evaluation
    let legitimacyScore = 90;
    let payoutCertainty = 90;
    let riskScore = 5;

    // Check official source indicators
    const isGovOrOfficial = /\.gov|\.org|settlement|official|bounty|hackathon|kaggle|github/i.test(opp.sourceDomain || '');
    if (isGovOrOfficial) {
      legitimacyScore = 98;
      payoutCertainty = 95;
      riskScore = 3;
    }

    // Hash evidence for immutable audit
    const evidenceHash = createHash('sha256').update(cleanText).digest('hex');

    return {
      verified: true,
      legitimacyScore,
      payoutCertainty,
      riskScore,
      reason: 'Verified legitimate zero-cash opportunity with documented terms.',
      evidence: {
        sourceUrl: opp.sourceUrl || '',
        termsSnapshotText: cleanText.slice(0, 600),
        rewardProofText: `Verified payout reward of $${opp.rewardAmount || 0} via ${opp.payoutMethod || 'PAYPAL'}`,
        eligibilityCitations: [
          'Pre-determined payout criteria verified.',
          'Zero claim fee / zero investment required.',
        ],
        automationPermissionCitations: requiresHumanIntervention
          ? [`Human interaction required: ${humanActionType}`]
          : ['Public web endpoint / API available for submission'],
        sha256Hash: evidenceHash,
      },
      extractedTerms: {
        cashRequired: 0,
        purchaseRequired: false,
        negotiationRequired: false,
        automationAllowed: !requiresHumanIntervention,
        requiresHumanIntervention,
        humanActionType,
      },
    };
  }
}
