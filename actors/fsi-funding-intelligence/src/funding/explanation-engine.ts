import { CompanyProfile, FundingProgramRecord } from './types';
import { RuleEvaluationOutput } from './rule-evaluator';

export interface MatchExplanation {
  matchRationale: string;
  suggestedPreparationChecklist: string[];
  actionableSteps: string[];
}

export class ExplanationEngine {
  public static async explainMatch(
    company: CompanyProfile,
    program: FundingProgramRecord,
    evaluation: RuleEvaluationOutput
  ): Promise<MatchExplanation> {
    if (evaluation.eligibility === 'RULE_INELIGIBLE') {
      return {
        matchRationale: `Company does not satisfy hard program criteria: ${evaluation.ineligibleReasons.join('; ')}`,
        suggestedPreparationChecklist: [],
        actionableSteps: ['Explore alternative programs whose criteria align with your corporate profile.'],
      };
    }

    const geminiKey = process.env.GEMINI_API_KEY;
    if (geminiKey && !process.env.VITEST) {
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

Respond ONLY with valid JSON matching:
{
  "matchRationale": "<2-3 sentence clear explanation>",
  "suggestedPreparationChecklist": ["<tip 1>", "<tip 2>"],
  "actionableSteps": ["<step 1>", "<step 2>"]
}`;

      const model = process.env.AI_MODEL_NAME || 'gemini-3.5-flash-lite';
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 12000);
      try {
        const res = await fetch(
          `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${geminiKey}`,
          {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              contents: [{ parts: [{ text: prompt }] }],
              generationConfig: {
                maxOutputTokens: 1024,
                temperature: 0.2,
                responseMimeType: 'application/json',
              },
            }),
            signal: controller.signal,
          }
        );

        if (res.ok) {
          const data = await res.json();
          const text = data.candidates?.[0]?.content?.parts?.[0]?.text;
          if (text) {
            const parsed = JSON.parse(text);
            return {
              matchRationale: parsed.matchRationale || `Aligned with ${program.programName} objectives.`,
              suggestedPreparationChecklist: Array.isArray(parsed.suggestedPreparationChecklist)
                ? parsed.suggestedPreparationChecklist
                : [],
              actionableSteps: Array.isArray(parsed.actionableSteps) ? parsed.actionableSteps : [],
            };
          }
        }
      } catch {
        // Fallback to deterministic explanation
      } finally {
        clearTimeout(timer);
      }
    }

    return {
      matchRationale: `Company matches ${evaluation.matchedCriteria.length} verified program criteria for ${program.programName}.`,
      suggestedPreparationChecklist: [
        'Organize internal project expenditure breakdown and timeline milestones',
        'Prepare accountant-reviewed corporate financial summaries',
        'Draft technical project abstract aligned with program objectives',
      ],
      actionableSteps: [
        `Review full eligibility guidelines at official portal: ${program.officialSourceUrl}`,
        'Prepare detailed scope of work aligned with eligible project expenditures.',
      ],
    };
  }
}
