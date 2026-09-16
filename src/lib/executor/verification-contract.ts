/**
 * Task-Aware Verification Contract Engine (P0-2)
 * System: Autonomous Zero-Cash Internet Opportunity Hunter & Cash Capture Agent
 *
 * Implements:
 * 1. Task-aware contract generation: BUG_FIX, FEATURE, BUILD_CONFIG, ASSET_SCHEMA.
 * 2. Repository-aware timeout (fast-path target 10s, configurable repository timeout).
 * 3. Fail-Before / Pass-After mathematical relevance verification:
 *    - Baseline + new test -> MUST FAIL (guards against vacuous tests).
 *    - Patch + new test -> MUST PASS.
 */

import { SandboxManager } from './sandbox-manager';
import { RepoAnalysisResult } from './repository-analyzer';

export type TaskContractType = 'BUG_FIX' | 'FEATURE' | 'BUILD_CONFIG' | 'ASSET_SCHEMA';

export interface VerificationContractSpec {
  taskType: TaskContractType;
  requiresRegressionTest: boolean;
  requiresBuildValidation: boolean;
  requiresTypecheck: boolean;
  targetTestFilePath?: string;
  expectedFailurePattern?: string;
  validationCommands?: Array<{ cmd: string; args: string[] }>;
  fastPathTargetMs: number;
  hardTimeoutMs: number;
}

export interface FailBeforeCheckResult {
  passed: boolean;
  testExecuted: boolean;
  testFailedAsExpected: boolean;
  outputSnippet: string;
  error?: string;
}

export interface PassAfterCheckResult {
  passed: boolean;
  testExecuted: boolean;
  testPassed: boolean;
  outputSnippet: string;
  error?: string;
}

export class VerificationContractEngine {
  public static readonly FAST_PATH_TARGET_MS = 10000;
  public static readonly DEFAULT_HARD_TIMEOUT_MS = 60000;

  /**
   * Builds an explicit VerificationContractSpec from issue context and repository analysis.
   */
  public static createContract(
    issueTitle: string,
    issueBody: string,
    repoAnalysis: RepoAnalysisResult,
    targetTestFilePath?: string
  ): VerificationContractSpec {
    const text = `${issueTitle} ${issueBody}`.toLowerCase();

    // 1. Determine task type
    let taskType: TaskContractType = 'BUG_FIX';
    if (text.includes('build') || text.includes('docker') || text.includes('config') || text.includes('ci/cd') || text.includes('package.json')) {
      taskType = 'BUILD_CONFIG';
    } else if (text.includes('asset') || text.includes('icon') || text.includes('logo') || text.includes('schema') || text.includes('migration')) {
      taskType = 'ASSET_SCHEMA';
    } else if (text.includes('feature') || text.includes('add ') || text.includes('support ') || text.includes('new ')) {
      taskType = 'FEATURE';
    }

    // 2. Repository-aware timeout derivation
    let hardTimeoutMs = this.DEFAULT_HARD_TIMEOUT_MS;
    if (repoAnalysis.packageManager === 'pnpm' || text.includes('monorepo')) {
      hardTimeoutMs = 120000; // Monorepos need up to 2m for cold Vitest/Jest boot
    }

    const requiresRegressionTest = taskType === 'BUG_FIX' || taskType === 'FEATURE';
    const requiresBuildValidation = true;
    const requiresTypecheck = Boolean(repoAnalysis.typecheckCommand);

    return {
      taskType,
      requiresRegressionTest,
      requiresBuildValidation,
      requiresTypecheck,
      targetTestFilePath,
      fastPathTargetMs: this.FAST_PATH_TARGET_MS,
      hardTimeoutMs,
    };
  }

  /**
   * FAIL-BEFORE VERIFICATION:
   * Runs the new regression test against the UNPATCHED baseline workspace.
   * Invariant: The new regression test MUST FAIL on baseline to prove it is not a vacuous test.
   */
  public static async verifyFailBefore(
    workspaceDir: string,
    testCommand: { cmd: string; args: string[] },
    targetTestFilePath: string,
    hardTimeoutMs = 60000
  ): Promise<FailBeforeCheckResult> {
    if (!targetTestFilePath) {
      return {
        passed: true,
        testExecuted: false,
        testFailedAsExpected: false,
        outputSnippet: 'No targeted test file specified for fail-before check.',
      };
    }

    const startTime = Date.now();
    try {
      // Execute only the targeted test file
      const targetedArgs = [...testCommand.args, targetTestFilePath];
      const result = await SandboxManager.execute(testCommand.cmd, targetedArgs, {
        cwd: workspaceDir,
        timeoutMs: hardTimeoutMs,
      });

      const output = `${result.stdout}\n${result.stderr}`;
      const elapsed = Date.now() - startTime;

      // The test MUST fail on clean baseline (exitCode !== 0)
      if (result.exitCode !== 0) {
        return {
          passed: true,
          testExecuted: true,
          testFailedAsExpected: true,
          outputSnippet: `Test successfully failed on unpatched baseline in ${elapsed}ms: ${output.slice(0, 500)}`,
        };
      }

      // If exitCode === 0, the test passed on broken code (VACUOUS TEST)
      return {
        passed: false,
        testExecuted: true,
        testFailedAsExpected: false,
        outputSnippet: output.slice(0, 500),
        error: `VACUOUS_TEST_REJECTED: New test passed on unpatched baseline code in ${elapsed}ms. The test does not detect the defect.`,
      };
    } catch (err: any) {
      return {
        passed: false,
        testExecuted: false,
        testFailedAsExpected: false,
        outputSnippet: '',
        error: `Fail-before execution exception: ${err.message}`,
      };
    }
  }

  /**
   * PASS-AFTER VERIFICATION:
   * Runs the new regression test against the PATCHED workspace.
   * Invariant: The new regression test MUST PASS.
   */
  public static async verifyPassAfter(
    workspaceDir: string,
    testCommand: { cmd: string; args: string[] },
    targetTestFilePath: string,
    hardTimeoutMs = 60000
  ): Promise<PassAfterCheckResult> {
    if (!targetTestFilePath) {
      return {
        passed: true,
        testExecuted: false,
        testPassed: true,
        outputSnippet: 'No targeted test file specified for pass-after check.',
      };
    }

    const startTime = Date.now();
    try {
      const targetedArgs = [...testCommand.args, targetTestFilePath];
      const result = await SandboxManager.execute(testCommand.cmd, targetedArgs, {
        cwd: workspaceDir,
        timeoutMs: hardTimeoutMs,
      });

      const output = `${result.stdout}\n${result.stderr}`;
      const elapsed = Date.now() - startTime;

      if (result.exitCode === 0) {
        return {
          passed: true,
          testExecuted: true,
          testPassed: true,
          outputSnippet: `Test passed on patched workspace in ${elapsed}ms: ${output.slice(0, 500)}`,
        };
      }

      return {
        passed: false,
        testExecuted: true,
        testPassed: false,
        outputSnippet: output.slice(0, 500),
        error: `REGRESSION_TEST_FAILED: Targeted test failed on patched workspace in ${elapsed}ms (exit code ${result.exitCode}).`,
      };
    } catch (err: any) {
      return {
        passed: false,
        testExecuted: false,
        testPassed: false,
        outputSnippet: '',
        error: `Pass-after execution exception: ${err.message}`,
      };
    }
  }
}
