/**
 * ExplanationEngine — AI Evidence & Match Synthesis (Gemini)
 * System: Autonomous Revenue Operating System
 *
 * Enforces CEO P0-2 Mandate:
 * - Gemini explains the evidence and context of a match based strictly on facts.
 * - Gemini NEVER overrides deterministic eligibility or invents award probabilities.
 * - Enforces bounded token expenditure and strict JSON output parsing.
 */

import { GeminiClient } from '../executor/gemini-client';
import { CompanyProfile, FundingProgramRecord } from './types';
import { RuleEvaluationOutput } from './rule-evaluator';

export interface MatchExplanation {
  matchRationale: string;
  requiredDocuments: string[];
  actionableSteps: string[];
}

export class ExplanationEngine {
  /**
   * Generates a detailed natural-language explanation of why a company aligns with a program.
   */
  public static async explainMatch(
    company: CompanyProfile,
    program: FundingProgramRecord,
    evaluation: RuleEvaluationOutput
  ): Promise<MatchExplanation> {
    // If clearly ineligible, generate deterministic explanation without wasting LLM compute
    if (evaluation.eligibility === 'RULE_INELIGIBLE') {
      return {
        matchRationale: `Company does not satisfy hard program criteria: ${evaluation.ineligibleReasons.join('; ')}`,
        requiredDocuments: [],
        actionableSteps: ['Explore alternative programs whose criteria align with your corporate profile.'],
      };
    }

    const prompt = `You are a Principal Public Funding & Grant Advisor.
Synthesize an evidence-based explanation for the following company and verified funding program.

Company Profile:
- Industry: ${company.industry}
- Country / Region: ${company.country} ${company.stateOrProvince ? `(${company.stateOrProvince})` : ''}
- Stage: ${company.businessStage}
- Employees: ${company.employeeCount ?? 'Not specified'}
- Purpose: ${company.fundingPurpose}
- Description: ${company.companyDescription ? company.companyDescription.slice(0, 1000) : 'None provided'}

Funding Program:
- Name: ${program.programName}
- Provider: ${program.provider}
- Type: ${program.programType}
- Target: ${program.jurisdiction}
- Funding Range: $${program.fundingMin.toLocaleString()} - $${program.fundingMax.toLocaleString()} ${program.currency}
- Deterministic Evaluation: ${evaluation.eligibility} (Score: ${evaluation.fitScore}/100)
- Matched Criteria: ${evaluation.matchedCriteria.join('; ')}
- Unverified Criteria: ${evaluation.unverifiedCriteria.join('; ')}

Instructions:
1. Explain WHY the company's project/activities align with this program mandate based strictly on provided facts.
2. List 3-5 typical official documents needed (e.g. project budget, incorporation cert, financial statements, technical proposal).
3. Provide 2-3 specific immediate action steps before submitting.
4. DO NOT invent deadlines or make promises of funding.
5. Respond ONLY with valid JSON matching this schema:
{
  "matchRationale": "<2-3 sentence clear explanation of the alignment>",
  "requiredDocuments": ["<document 1>", "<document 2>"],
  "actionableSteps": ["<step 1>", "<step 2>"]
}`;

    try {
      const res = await GeminiClient.generateContent(prompt, {
        tier: 'fast',
        maxOutputTokens: 1024,
        temperature: 0.2,
        timeoutMs: 12000,
        maxCostBudgetUsd: 0.10,
      });

      if (res.success && res.text) {
        try {
          const parsed = JSON.parse(res.text);
          return {
            matchRationale: parsed.matchRationale || `Aligned with ${program.programName} objectives.`,
            requiredDocuments: Array.isArray(parsed.requiredDocuments) ? parsed.requiredDocuments : [],
            actionableSteps: Array.isArray(parsed.actionableSteps) ? parsed.actionableSteps : [],
          };
        } catch {
          // If JSON parse fails, safely fallback
        }
      }
    } catch (err: any) {
      console.warn(`[ExplanationEngine] Gemini call failed:`, err.message);
    }

    // High-quality deterministic fallback if Gemini is offline
    return {
      matchRationale: `Company matches ${evaluation.matchedCriteria.length} verified program criteria for ${program.programName}.`,
      requiredDocuments: [
        'Certificate of Incorporation and corporate registration',
        'Detailed project timeline and expenditure budget',
        'Last 2 years financial statements or accountant review',
      ],
      actionableSteps: [
        `Review full eligibility guidelines at official portal: ${program.officialSourceUrl}`,
        'Prepare detailed scope of work aligned with eligible project expenditures.',
      ],
    };
  }
}
