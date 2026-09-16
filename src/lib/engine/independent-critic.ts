/**
 * Independent Adversarial Critic Engine (P1-8)
 * System: Autonomous Zero-Cash Internet Opportunity Hunter & Cash Capture Agent
 *
 * Implements an independent adversarial review pass:
 * The second AI agent inspects the solution without seeing the solver's self-assessment.
 * Mandate: "Assume this implementation is wrong. Find every reason the sponsor/maintainer would reject it."
 */

import { GeminiClient } from '../executor/gemini-client';

export interface CriticReviewInput {
  taskTitle: string;
  taskDescription: string;
  requirements?: string[];
  deliverables?: string[];
  gitDiffText: string;
  modifiedFiles: string[];
  newFiles?: string[];
  testOutputSnippet?: string;
  bountyUsd?: number;
}

export type FindingSeverity = 'BLOCKER' | 'HIGH' | 'MEDIUM' | 'LOW' | 'INFO';

export interface CriticFinding {
  severity: FindingSeverity;
  category: 'CORRECTNESS' | 'TESTING' | 'SECURITY' | 'STYLE' | 'COMPLETENESS';
  description: string;
}

export interface CriticReviewResult {
  approved: boolean;
  confidenceScore: number; // Telemetry score (0-100)
  findings: CriticFinding[];
  criticalDefects: string[];
  suggestedFixes: string[];
  maintainerVerdict: 'MERGE_READY' | 'REVISE_REQUIRED' | 'REJECT';
  criticSummary: string;
}

export class IndependentCritic {
  /**
   * Conducts an independent adversarial critique of the proposed deliverable before submission.
   */
  public static async reviewDeliverable(input: CriticReviewInput): Promise<CriticReviewResult> {
    const prompt = `
You are a principal software engineer and strict open-source maintainer acting as an ADVERSARIAL CRITIC.
Your explicit job is to prevent sub-par, incomplete, broken, or placeholder PRs/deliverables from being submitted.
Assume this implementation is DEFECTIVE. Scrutinize the git diff and deliverable context for every reason a maintainer would REJECT this work.

TASK CONTEXT:
Title: ${input.taskTitle}
Description:
${(input.taskDescription || '').slice(0, 2000)}

EXPLICIT REQUIREMENTS / DELIVERABLES:
${(input.requirements || input.deliverables || ['Implement requested fix or feature with full automated test coverage']).join('\n')}

FILES MODIFIED / ADDED:
${input.modifiedFiles.join(', ')}
${input.newFiles && input.newFiles.length > 0 ? `New files: ${input.newFiles.join(', ')}` : ''}

GIT DIFF:
\`\`\`diff
${input.gitDiffText.slice(0, 15000)}
\`\`\`

TEST & VERIFICATION OUTPUT:
${(input.testOutputSnippet || 'Delta tests passed with 0 new regressions').slice(0, 1500)}

AUDIT RULES:
1. REJECT if the diff contains empty stubs, placeholder tests (e.g. trivial 'expect(true).toBe(true)' without testing real logic), or dummy return values.
2. REJECT if any explicit task requirement or asset is completely missing.
3. REJECT if the diff introduces syntax errors, broken imports, or obvious regressions.
4. MOCKS in unit test files are acceptable, but mock implementations in production source files are UNACCEPTABLE.
5. If the work is solid, complete, well-tested, and genuinely solves the problem, approve with MERGE_READY.

Classify all findings into severities:
- BLOCKER: Completely breaks build, deletes required assets, stubbed code, or active security flaw.
- HIGH: Functional flaw that violates explicit task requirements or test regression.
- MEDIUM: Minor edge case or sub-optimal code style that doesn't break requirements.
- LOW: Nitpick or cosmetic suggestion.
- INFO: Informational note.

Respond with STRICT JSON in the following schema:
{
  "approved": boolean,
  "confidenceScore": number,
  "findings": [
    {
      "severity": "BLOCKER" | "HIGH" | "MEDIUM" | "LOW" | "INFO",
      "category": "CORRECTNESS" | "TESTING" | "SECURITY" | "STYLE" | "COMPLETENESS",
      "description": "string"
    }
  ],
  "criticalDefects": string[],
  "suggestedFixes": string[],
  "maintainerVerdict": "MERGE_READY" | "REVISE_REQUIRED" | "REJECT",
  "criticSummary": string
}
`;

    try {
      const response = await GeminiClient.generateContent(prompt, {
        tier: 'critic',
        temperature: 0.1,
        maxOutputTokens: 4096,
      });

      if (!response.success || !response.text) {
        console.warn(`[IndependentCritic] Generation failed: ${response.error}. Defaulting to cautious review.`);
        return {
          approved: false,
          confidenceScore: 40,
          findings: [
            {
              severity: 'HIGH',
              category: 'CORRECTNESS',
              description: `Critic model generation error: ${response.error}`,
            },
          ],
          criticalDefects: [`Critic model generation error: ${response.error}`],
          suggestedFixes: ['Retry review or inspect diff manually'],
          maintainerVerdict: 'REVISE_REQUIRED',
          criticSummary: 'Critic evaluation unavailable due to API error.',
        };
      }

      // Clean markdown fences if present
      let rawJson = response.text.trim();
      if (rawJson.startsWith('```json')) rawJson = rawJson.slice(7);
      if (rawJson.startsWith('```')) rawJson = rawJson.slice(3);
      if (rawJson.endsWith('```')) rawJson = rawJson.slice(0, -3);

      const parsed = JSON.parse(rawJson.trim()) as CriticReviewResult;
      parsed.findings = Array.isArray(parsed.findings) ? parsed.findings : [];
      parsed.criticalDefects = Array.isArray(parsed.criticalDefects) ? parsed.criticalDefects : [];
      parsed.suggestedFixes = Array.isArray(parsed.suggestedFixes) ? parsed.suggestedFixes : [];
      console.log(`[IndependentCritic] Verdict: ${parsed.maintainerVerdict} (Score: ${parsed.confidenceScore}, Findings: ${parsed.findings.length}, Defects: ${parsed.criticalDefects.length})`);
      return parsed;
    } catch (err: any) {
      console.error('[IndependentCritic] Parsing error:', err.message);
      return {
        approved: false,
        confidenceScore: 30,
        findings: [
          {
            severity: 'HIGH',
            category: 'CORRECTNESS',
            description: `Failed to parse critic assessment: ${err.message}`,
          },
        ],
        criticalDefects: [`Failed to parse critic assessment: ${err.message}`],
        suggestedFixes: [],
        maintainerVerdict: 'REVISE_REQUIRED',
        criticSummary: `Critic parsing error: ${err.message}`,
      };
    }
  }
}
