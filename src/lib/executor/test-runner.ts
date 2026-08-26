/**
 * Delta Test Runner with Baseline Failure Intelligence
 * System: Autonomous Zero-Cash Internet Opportunity Hunter & Cash Capture Agent
 *
 * Requirements:
 * 1. Evaluates baseline failures on unmodified upstream codebase.
 * 2. Allows pre-existing upstream test failures.
 * 3. Enforces ZERO new test regressions post-patch (postPatchFailures <= baselineFailures).
 * 4. Enforces 100% pass rate on newly authored bounty regression tests.
 */

import { SandboxManager, SandboxExecutionResult } from './sandbox-manager';
import { DeltaTestReport } from '@/types';

export class TestRunner {
  /**
   * Extracts failed test names / identifiers from standard test runner output.
   */
  public static extractFailedTestNames(output: string): string[] {
    const failures: string[] = [];
    const lines = output.split('\n');

    for (const line of lines) {
      const trimmed = line.trim();

      // Jest / Vitest / Mocha patterns: ✕ testName or FAIL path/to/file
      const jestFailMatch = trimmed.match(/^[✕×FAIL]+\s+([^\(\n]+)/);
      if (jestFailMatch) {
        failures.push(jestFailMatch[1].trim());
        continue;
      }

      // Pytest patterns: FAILED test_file.py::test_func
      const pytestFailMatch = trimmed.match(/^FAILED\s+([^\s:]+::[^\s]+)/);
      if (pytestFailMatch) {
        failures.push(pytestFailMatch[1].trim());
        continue;
      }

      // Go test patterns: --- FAIL: TestName
      const goFailMatch = trimmed.match(/^--- FAIL:\s+([^\s]+)/);
      if (goFailMatch) {
        failures.push(goFailMatch[1].trim());
        continue;
      }

      // Cargo / Rust patterns: test test_name ... FAILED
      const cargoFailMatch = trimmed.match(/^test\s+([^\s]+)\s+\.\.\.\s+FAILED/);
      if (cargoFailMatch) {
        failures.push(cargoFailMatch[1].trim());
        continue;
      }
    }

    return Array.from(new Set(failures));
  }

  /**
   * Runs the test suite on the unmodified baseline repository to record existing failures.
   */
  public static async runBaseline(
    workspaceDir: string,
    testCommand: { cmd: string; args: string[] }
  ): Promise<{
    rawResult: SandboxExecutionResult;
    baselineFailures: string[];
    exitCode: number;
  }> {
    const rawResult = await SandboxManager.execute(testCommand.cmd, testCommand.args, {
      cwd: workspaceDir,
      timeoutMs: 180000,
    });

    const combinedOutput = `${rawResult.stdout}\n${rawResult.stderr}`;
    const baselineFailures = this.extractFailedTestNames(combinedOutput);

    return {
      rawResult,
      baselineFailures,
      exitCode: rawResult.exitCode,
    };
  }

  /**
   * Runs post-patch test suite and evaluates delta regressions.
   */
  public static async runDeltaTests(
    workspaceDir: string,
    testCommand: { cmd: string; args: string[] },
    baselineFailures: string[],
    regressionTestCommand?: { cmd: string; args: string[] }
  ): Promise<DeltaTestReport> {
    const startTime = Date.now();

    // 1. Run full test suite on modified codebase
    const postPatchResult = await SandboxManager.execute(testCommand.cmd, testCommand.args, {
      cwd: workspaceDir,
      timeoutMs: 180000,
    });

    const combinedOutput = `${postPatchResult.stdout}\n${postPatchResult.stderr}`;
    const postPatchFailures = this.extractFailedTestNames(combinedOutput);
    const baselineSet = new Set(baselineFailures);

    // 2. Identify new regressions (failures that did NOT exist in baseline)
    const newRegressions = postPatchFailures.filter((f) => !baselineSet.has(f));

    // 3. Run bounty-specific regression test if provided
    let regressionTestPassed = true;
    if (regressionTestCommand) {
      const regResult = await SandboxManager.execute(
        regressionTestCommand.cmd,
        regressionTestCommand.args,
        {
          cwd: workspaceDir,
          timeoutMs: 60000,
        }
      );
      regressionTestPassed = regResult.exitCode === 0;
    } else {
      // If full suite had 0 failures and 0 regressions, mark regression test as passed
      regressionTestPassed = newRegressions.length === 0 && postPatchResult.exitCode === 0;
    }

    const durationMs = Date.now() - startTime;
    const passed = newRegressions.length === 0 && regressionTestPassed;

    return {
      passed,
      baselineFailuresCount: baselineFailures.length,
      baselineFailures,
      postPatchFailuresCount: postPatchFailures.length,
      postPatchFailures,
      newRegressionsCount: newRegressions.length,
      newRegressions,
      regressionTestPassed,
      testExecutionDurationMs: durationMs,
      rawOutputSnippet: combinedOutput.slice(0, 2000),
    };
  }
}
