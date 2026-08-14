import { describe, it, expect } from 'vitest';
import { VerificationEngine } from '../src/lib/engine/verification';

describe('Human-In-The-Loop (HITL) Safety & Boundary Enforcement', () => {
  it('should intercept sworn legal statements and flag as HUMAN_REQUIRED', () => {
    const text = 'Claimant must sign sworn statement under penalty of perjury declaring purchase of product.';
    const result = VerificationEngine.verifyOpportunity(
      { title: 'Class Action', rewardAmount: 50, cashRequired: 0 },
      text
    );

    expect(result.verified).toBe(true);
    expect(result.extractedTerms.requiresHumanIntervention).toBe(true);
    expect(result.extractedTerms.humanActionType).toBe('LEGAL_SWORN_DECLARATION');
    expect(result.extractedTerms.automationAllowed).toBe(false);
  });

  it('should intercept government KYC requirements and flag as HUMAN_REQUIRED', () => {
    const text = 'State Treasury requires government ID or PAN card verification to release unclaimed funds.';
    const result = VerificationEngine.verifyOpportunity(
      { title: 'State Refund', rewardAmount: 120, cashRequired: 0 },
      text
    );

    expect(result.verified).toBe(true);
    expect(result.extractedTerms.requiresHumanIntervention).toBe(true);
    expect(result.extractedTerms.humanActionType).toBe('GOVERNMENT_ID_KYC');
  });

  it('should intercept CAPTCHA / OTP challenges and prohibit autonomous bypass', () => {
    const text = 'Please solve the Turnstile CAPTCHA and enter the SMS code sent to your phone.';
    const result = VerificationEngine.verifyOpportunity(
      { title: 'SMS Promo', rewardAmount: 10, cashRequired: 0 },
      text
    );

    expect(result.verified).toBe(true);
    expect(result.extractedTerms.requiresHumanIntervention).toBe(true);
    expect(result.extractedTerms.automationAllowed).toBe(false);
  });
});
