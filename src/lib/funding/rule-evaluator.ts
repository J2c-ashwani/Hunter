/**
 * RuleEvaluator — Deterministic Eligibility & Fit Scoring
 * System: Autonomous Revenue Operating System
 *
 * Enforces CEO P0-2 Mandate:
 * Eligibility decisions and fit scoring are 100% deterministic code.
 * Gemini NEVER decides legal eligibility and NEVER manufactures probabilities.
 */

import { CompanyProfile, FundingProgramRecord, EligibilityEvaluation } from './types';

export interface RuleEvaluationOutput {
  fitScore: number;
  eligibility: EligibilityEvaluation;
  matchedCriteria: string[];
  unverifiedCriteria: string[];
  ineligibleReasons: string[];
  recommendedNextAction: string;
}

export class RuleEvaluator {
  /**
   * Evaluates a company profile against a verified funding program record.
   */
  public static evaluate(company: CompanyProfile, program: FundingProgramRecord): RuleEvaluationOutput {
    const matchedCriteria: string[] = [];
    const unverifiedCriteria: string[] = [];
    const ineligibleReasons: string[] = [];
    let score = 50; // Baseline starting score for candidate in registry

    const rules = program.eligibilityRules;

    // 1. Jurisdiction Hard Filter
    if (rules.targetJurisdiction && rules.targetJurisdiction !== 'Global') {
      if (company.country.toLowerCase() !== rules.targetJurisdiction.toLowerCase()) {
        ineligibleReasons.push(
          `Company jurisdiction (${company.country}) does not match program requirement (${rules.targetJurisdiction}).`
        );
      } else {
        matchedCriteria.push(`Jurisdiction matches ${rules.targetJurisdiction}.`);
        score += 10;
      }
    }

    // 2. Province / State Sub-jurisdiction Filter
    if (rules.targetProvincesOrStates && rules.targetProvincesOrStates.length > 0) {
      if (!company.stateOrProvince) {
        unverifiedCriteria.push(
          `Program is limited to ${rules.targetProvincesOrStates.join(', ')}. Company state/province was not specified.`
        );
      } else {
        const companyProv = company.stateOrProvince.toUpperCase();
        const matchesProv = rules.targetProvincesOrStates.some((p) => p.toUpperCase() === companyProv);
        if (!matchesProv) {
          ineligibleReasons.push(
            `Company location (${company.stateOrProvince}) does not match target region (${rules.targetProvincesOrStates.join(', ')}).`
          );
        } else {
          matchedCriteria.push(`Regional location (${company.stateOrProvince}) verified eligible.`);
          score += 10;
        }
      }
    }

    // 3. Incorporation Status
    if (rules.requiresIncorporation) {
      if (company.isIncorporated === false) {
        ineligibleReasons.push('Program requires applicant to be an incorporated legal entity.');
      } else if (company.isIncorporated === true) {
        matchedCriteria.push('Incorporation status verified.');
        score += 5;
      } else {
        unverifiedCriteria.push('Incorporation requirement not confirmed by applicant profile.');
      }
    }

    // 4. For-Profit Status
    if (rules.requiresForProfit) {
      if (company.isForProfit === false) {
        ineligibleReasons.push('Program is reserved strictly for for-profit commercial enterprises.');
      } else if (company.isForProfit === true) {
        matchedCriteria.push('For-profit commercial status verified.');
        score += 5;
      } else {
        unverifiedCriteria.push('For-profit status not confirmed in applicant profile.');
      }
    }

    // 5. Employee Count Ceiling
    if (typeof rules.maxEmployees === 'number') {
      if (typeof company.employeeCount === 'number') {
        if (company.employeeCount > rules.maxEmployees) {
          ineligibleReasons.push(
            `Employee headcount (${company.employeeCount}) exceeds program ceiling of ${rules.maxEmployees} employees.`
          );
        } else {
          matchedCriteria.push(`Headcount (${company.employeeCount}) satisfies SME ceiling of <= ${rules.maxEmployees} employees.`);
          score += 10;
        }
      } else {
        unverifiedCriteria.push(`Headcount limit (<= ${rules.maxEmployees} employees) needs verification.`);
      }
    }

    // 6. Minimum Operating History
    if (typeof rules.minOperatingYears === 'number') {
      if (typeof company.operatingYears === 'number') {
        if (company.operatingYears < rules.minOperatingYears) {
          ineligibleReasons.push(
            `Operating history (${company.operatingYears} years) is below minimum required ${rules.minOperatingYears} years.`
          );
        } else {
          matchedCriteria.push(`Operating track record (${company.operatingYears} years) meets threshold.`);
          score += 5;
        }
      } else {
        unverifiedCriteria.push(`Minimum operational age (${rules.minOperatingYears} years) needs confirmation.`);
      }
    }

    // 7. Industry Alignment
    if (rules.allowedIndustries && rules.allowedIndustries.length > 0) {
      const companyInd = company.industry.toLowerCase();
      const industryMatch = rules.allowedIndustries.some((ind) =>
        companyInd.includes(ind.toLowerCase()) || ind.toLowerCase().includes(companyInd)
      );

      if (!industryMatch) {
        ineligibleReasons.push(
          `Target industry '${company.industry}' is outside eligible sectors: ${rules.allowedIndustries.join(', ')}.`
        );
      } else {
        matchedCriteria.push(`Industry sector '${company.industry}' matches eligible focus.`);
        score += 10;
      }
    }

    // 8. Purpose of Funding Alignment
    if (rules.allowedPurposes && rules.allowedPurposes.length > 0) {
      const companyPurpose = company.fundingPurpose.toLowerCase();
      const purposeMatch = rules.allowedPurposes.some((p) =>
        companyPurpose.includes(p.toLowerCase()) || p.toLowerCase().includes(companyPurpose)
      );

      if (!purposeMatch) {
        ineligibleReasons.push(
          `Stated funding purpose '${company.fundingPurpose}' is not covered by eligible expenditure types: ${rules.allowedPurposes.join(', ')}.`
        );
      } else {
        matchedCriteria.push(`Funding purpose '${company.fundingPurpose}' aligns with program mandate.`);
        score += 10;
      }
    }

    // Determine Final Eligibility Status
    let eligibility: EligibilityEvaluation;

    if (ineligibleReasons.length > 0) {
      eligibility = 'RULE_INELIGIBLE';
      score = Math.min(score, 35); // Cap score if ineligible
    } else if (unverifiedCriteria.length === 0) {
      eligibility = 'RULE_ELIGIBLE';
      score = Math.min(100, Math.max(score, 80));
    } else if (matchedCriteria.length > 0) {
      eligibility = 'POTENTIALLY_ELIGIBLE';
      score = Math.min(85, Math.max(score, 60));
    } else {
      eligibility = 'INSUFFICIENT_INFORMATION';
      score = 45;
    }

    // Next Action Recommendation
    let recommendedNextAction: string;
    if (program.programType === 'ADVISORY_RESOURCE') {
      recommendedNextAction = `Consult official resource at ${program.officialSourceUrl} for specialized program navigation.`;
    } else if (eligibility === 'RULE_INELIGIBLE') {
      recommendedNextAction = `Do not submit application. Program is unsuitable due to: ${ineligibleReasons[0]}`;
    } else if (eligibility === 'RULE_ELIGIBLE') {
      recommendedNextAction = `Verify intake dates and assemble project scope for ${program.programName} at ${program.officialSourceUrl}.`;
    } else {
      recommendedNextAction = `Confirm outstanding criteria (${unverifiedCriteria[0] || 'profile details'}) before preparing application.`;
    }

    return {
      fitScore: score,
      eligibility,
      matchedCriteria,
      unverifiedCriteria,
      ineligibleReasons,
      recommendedNextAction,
    };
  }
}
