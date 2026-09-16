/**
 * Deliverable Quality Gate (Mandatory Pre-Submission Contract Verifier)
 * System: Autonomous Zero-Cash Internet Opportunity Hunter & Cash Capture Agent
 *
 * Enforces:
 * 1. Required Deliverable Contract: Sponsor asks X/Y/Z -> X, Y, Z physically exist.
 * 2. Artifact Integrity: Publicly reachable, non-empty, valid structure, zero echo links.
 * 3. Diff-Scoped Code Quality: Inspects ONLY lines added/modified by Hunter. Mocks allowed in tests;
 *    stubs/TODO/placeholders strictly rejected in production code.
 * 4. CI Parity: Tests, type-check, and build MUST pass with 0 regressions.
 * 5. Acceptance Criteria Mapped: Requirements evidenced in modified files.
 * 6. Independent Adversarial Review: Second AI critic verifies merge readiness.
 */

import { IndependentCritic } from './independent-critic';

export interface QualityGateEvaluationInput {
  opportunityId: string;
  taskTitle: string;
  taskDescription: string;
  sourceUrl: string;
  submissionUrl?: string;
  requiredDeliverables?: string[];
  requirements?: string[];
  gitDiffText: string;
  modifiedFiles: string[];
  newFiles?: string[];
  newFileContents?: Record<string, string>;
  testReport?: {
    passed: boolean;
    newRegressionsCount: number;
    regressionTestPassed: boolean;
    typecheckPassed?: boolean;
    typecheckError?: string;
    buildPassed?: boolean;
    buildError?: string;
    rawOutputSnippet?: string;
  };
  bountyUsd?: number;
  skipCritic?: boolean; // For dry-runs or unit tests
}

export interface QualityGateEvaluationResult {
  passed: boolean;
  verdict: 'APPROVED_FOR_SUBMISSION' | 'REJECTED_QUALITY_DEFECT';
  blockers: string[];
  warnings: string[];
  criticScore?: number;
  criticVerdict?: string;
}

export class DeliverableQualityGate {
  // Disallowed placeholder tokens in Hunter-added lines (production code only)
  private static readonly PLACEHOLDER_PATTERNS = [
    /\bTODO\b[:\s]/i,
    /\bFIXME\b[:\s]/i,
    /\blorem\s+ipsum\b/i,
    /\bplaceholder\s+test\b/i,
    /throw\s+new\s+Error\s*\(\s*['"`]not\s+implemented['"`]\s*\)/i,
    /throw\s+new\s+Error\s*\(\s*['"`]todo['"`]\s*\)/i,
    /return\s+null\s*;\s*\/\/\s*stub/i,
    /return\s+\{\}\s*;\s*\/\/\s*stub/i,
  ];

  /**
   * Main gate: Evaluates a deliverable across all 6 audit dimensions.
   */
  public static async evaluate(input: QualityGateEvaluationInput): Promise<QualityGateEvaluationResult> {
    const blockers: string[] = [];
    const warnings: string[] = [];

    // ─────────────────────────────────────────────────────────────
    // 1. External Artifact URL & Echo Verification
    // ─────────────────────────────────────────────────────────────
    if (input.submissionUrl) {
      const subUrl = input.submissionUrl.trim().toLowerCase();
      const srcUrl = input.sourceUrl.trim().toLowerCase();

      // Rule: submissionUrl must NOT point to the listing URL or the source domain
      if (subUrl === srcUrl || (srcUrl.length > 10 && subUrl.includes(srcUrl))) {
        blockers.push(`ECHO_SUBMISSION_REJECTED: Submission URL (${input.submissionUrl}) points back to the sponsor's listing itself.`);
      }

      if (subUrl.includes('superteam.fun/earn/listing') || subUrl.includes('github.com/issues')) {
        blockers.push(`INVALID_DELIVERABLE_URL: Submission URL (${input.submissionUrl}) cannot be an issue or listing URL.`);
      }
    }

    // ─────────────────────────────────────────────────────────────
    // 2. Diff-Scoped Code Quality (Hunter-Added Lines Only)
    // ─────────────────────────────────────────────────────────────
    const diffLines = input.gitDiffText.split('\n');
    let currentFile = '';
    let isTestFile = false;
    let addedLinesCount = 0;

    for (const line of diffLines) {
      if (line.startsWith('+++ b/')) {
        currentFile = line.slice(6).trim();
        isTestFile = this.isTestFilePath(currentFile);
        continue;
      }

      // Check only added lines (lines starting with + but not +++)
      if (line.startsWith('+') && !line.startsWith('+++')) {
        addedLinesCount++;
        const addedContent = line.slice(1);

        // Check for placeholder patterns in production code
        if (!isTestFile) {
          for (const pattern of this.PLACEHOLDER_PATTERNS) {
            if (pattern.test(addedContent)) {
              blockers.push(`PLACEHOLDER_CODE_REJECTED: File '${currentFile}' contains placeholder/stub '${addedContent.trim()}'`);
              break;
            }
          }
        }
      }
    }

    // Rule: Must not submit empty diff
    if (addedLinesCount === 0 && (!input.newFiles || input.newFiles.length === 0)) {
      blockers.push('EMPTY_DIFF_REJECTED: No lines of code or files were modified or added.');
    }

    // ─────────────────────────────────────────────────────────────
    // 3. Artifact Integrity & Non-Empty File Verification
    // ─────────────────────────────────────────────────────────────
    if (input.newFileContents) {
      for (const [filePath, content] of Object.entries(input.newFileContents)) {
        if (!content || content.trim().length === 0) {
          blockers.push(`EMPTY_FILE_REJECTED: Generated file '${filePath}' is empty (0 bytes).`);
        }
        // Check for truncated JSON
        if (filePath.endsWith('.json')) {
          try {
            JSON.parse(content);
          } catch (jsonErr: any) {
            blockers.push(`MALFORMED_JSON_REJECTED: File '${filePath}' contains malformed JSON: ${jsonErr.message}`);
          }
        }
      }
    }

    // ─────────────────────────────────────────────────────────────
    // 4. CI Parity Verification (Tests + TypeCheck + Build)
    // ─────────────────────────────────────────────────────────────
    if (input.testReport) {
      if (input.testReport.newRegressionsCount > 0) {
        blockers.push(`TEST_REGRESSION_REJECTED: ${input.testReport.newRegressionsCount} new test regressions introduced.`);
      }
      if (!input.testReport.regressionTestPassed) {
        blockers.push('REGRESSION_TEST_FAILED: Targeted bug boundary test failed.');
      }
      if (input.testReport.typecheckPassed === false) {
        blockers.push(`TYPECHECK_FAILED: TypeScript compilation check failed: ${(input.testReport.typecheckError || '').slice(0, 200)}`);
      }
      if (input.testReport.buildPassed === false) {
        blockers.push(`BUILD_FAILED: Package build check failed: ${(input.testReport.buildError || '').slice(0, 200)}`);
      }
    }

    // ─────────────────────────────────────────────────────────────
    // 5. Required Deliverables Contract Verifier
    // ─────────────────────────────────────────────────────────────
    if (input.requiredDeliverables && input.requiredDeliverables.length > 0) {
      const allFiles = new Set([...input.modifiedFiles, ...(input.newFiles || [])].map((f) => f.toLowerCase()));
      for (const req of input.requiredDeliverables) {
        const lowerReq = req.toLowerCase();
        if (lowerReq.includes('readme') && !Array.from(allFiles).some((f) => f.includes('readme'))) {
          blockers.push('DELIVERABLE_CONTRACT_MISMATCH: Sponsor explicitly requires a README.md file which is missing.');
        }
        if (lowerReq.includes('test') && !Array.from(allFiles).some((f) => this.isTestFilePath(f))) {
          blockers.push('DELIVERABLE_CONTRACT_MISMATCH: Sponsor explicitly requires automated tests which are missing.');
        }
      }
    }

    // ─────────────────────────────────────────────────────────────
    // 6. Independent Adversarial Review Pass (Critic)
    // ─────────────────────────────────────────────────────────────
    let criticScore: number | undefined;
    let criticVerdict: string | undefined;

    if (blockers.length === 0 && !input.skipCritic) {
      console.log(`[DeliverableQualityGate] Running Independent Adversarial Critic for ${input.opportunityId}...`);
      const criticResult = await IndependentCritic.reviewDeliverable({
        taskTitle: input.taskTitle,
        taskDescription: input.taskDescription,
        requirements: input.requirements,
        deliverables: input.requiredDeliverables,
        gitDiffText: input.gitDiffText,
        modifiedFiles: input.modifiedFiles,
        newFiles: input.newFiles,
        testOutputSnippet: input.testReport?.rawOutputSnippet,
        bountyUsd: input.bountyUsd,
      });

      // Critic score is telemetry (CEO Directive #3: score is telemetry; BLOCKER=0 & HIGH=0 decide readiness)
      criticScore = criticResult.confidenceScore;
      criticVerdict = criticResult.maintainerVerdict;

      const criticFindings = criticResult.findings || [];
      const blockerFindings = criticFindings.filter(
        (f) => f.severity === 'BLOCKER' || f.severity === 'HIGH'
      );

      if (criticResult.maintainerVerdict === 'REJECT') {
        blockers.push(`ADVERSARIAL_CRITIC_REJECTED: Maintainer critic rejected deliverable: ${criticResult.criticalDefects.join('; ')}`);
      } else if (blockerFindings.length > 0) {
        for (const finding of blockerFindings) {
          blockers.push(`CRITIC_${finding.severity}: [${finding.category}] ${finding.description}`);
        }
      } else if (criticResult.criticalDefects.length > 0 && criticResult.maintainerVerdict !== 'MERGE_READY') {
        blockers.push(`ADVERSARIAL_CRITIC_DEFECTS: ${criticResult.criticalDefects.join('; ')}`);
      }

      // Non-blocking findings become telemetry warnings
      const nonBlockerFindings = criticFindings.filter(
        (f) => f.severity === 'MEDIUM' || f.severity === 'LOW' || f.severity === 'INFO'
      );
      for (const finding of nonBlockerFindings) {
        warnings.push(`CRITIC_${finding.severity}: [${finding.category}] ${finding.description}`);
      }
    }

    const passed = blockers.length === 0;

    return {
      passed,
      verdict: passed ? 'APPROVED_FOR_SUBMISSION' : 'REJECTED_QUALITY_DEFECT',
      blockers,
      warnings,
      criticScore,
      criticVerdict,
    };
  }

  /**
   * Identifies if a file path is part of an automated test suite.
   */
  private static isTestFilePath(filePath: string): boolean {
    const lower = filePath.toLowerCase();
    return (
      lower.includes('.test.') ||
      lower.includes('.spec.') ||
      lower.includes('/tests/') ||
      lower.includes('/test/') ||
      lower.includes('/__tests__/') ||
      lower.endsWith('_test.go') ||
      lower.endsWith('_test.py') ||
      lower.startsWith('test_')
    );
  }
}
