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
      const jestFailMatch = trimmed.match(/^[✕×FAIL]+\s+(.+)/);
      if (jestFailMatch) {
        const cleanName = jestFailMatch[1]
          .replace(/\s+\d+(?:\.\d+)?(?:ms|s)$/, '')
          .replace(/\s*\([^\)]*\)$/, '')
          .trim();
        failures.push(cleanName);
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
   * Normalizes error text by stripping timestamps, millisecond timings, and ephemeral paths.
   */
  public static normalizeError(errorText: string): string {
    return errorText
      .replace(/\d{4}-\d{2}-\d{2}[T ]\d{2}:\d{2}:\d{2}(?:\.\d+)?Z?/g, '')
      .replace(/\b\d+(?:\.\d+)?\s*(?:ms|s|m|µs)\b/g, '')
      .replace(/\/(?:tmp|Users|home|var)\/[a-zA-Z0-9_.-]+/g, '<WORKSPACE_ROOT>')
      .replace(/\s+/g, ' ')
      .trim();
  }

  /**
   * Hashes a normalized error string to produce a deterministic error fingerprint.
   */
  public static fingerprintError(errorText: string): string {
    const normalized = this.normalizeError(errorText);
    let hash = 0;
    for (let i = 0; i < normalized.length; i++) {
      hash = (hash << 5) - hash + normalized.charCodeAt(i);
      hash |= 0;
    }
    return `fp_${Math.abs(hash).toString(16)}`;
  }

  /**
   * Runs the test suite on the unmodified baseline repository to record existing failures.
   */
  public static async runBaseline(
    workspaceDir: string,
    testCommand: { cmd: string; args: string[] },
    buildCommand?: { cmd: string; args: string[] }
  ): Promise<{
    rawResult: SandboxExecutionResult;
    baselineFailures: string[];
    exitCode: number;
    baselineBuildPassed?: boolean;
    baselineBuildFingerprint?: string;
  }> {
    const rawResult = await SandboxManager.execute(testCommand.cmd, testCommand.args, {
      cwd: workspaceDir,
      timeoutMs: 180000,
    });

    const combinedOutput = `${rawResult.stdout}\n${rawResult.stderr}`;
    const baselineFailures = this.extractFailedTestNames(combinedOutput);

    let baselineBuildPassed: boolean | undefined;
    let baselineBuildFingerprint: string | undefined;

    if (buildCommand) {
      const bldRes = await SandboxManager.execute(buildCommand.cmd, buildCommand.args, {
        cwd: workspaceDir,
        timeoutMs: 180000,
      });
      baselineBuildPassed = bldRes.exitCode === 0;
      if (!baselineBuildPassed) {
        baselineBuildFingerprint = this.fingerprintError(`${bldRes.stdout}\n${bldRes.stderr}`);
      }
    }

    return {
      rawResult,
      baselineFailures,
      exitCode: rawResult.exitCode,
      baselineBuildPassed,
      baselineBuildFingerprint,
    };
  }

  /**
   * Runs post-patch test suite and evaluates delta regressions against baseline fingerprints.
   */
  public static async runDeltaTests(
    workspaceDir: string,
    testCommand: { cmd: string; args: string[] },
    baselineFailures: string[],
    regressionTestCommand?: { cmd: string; args: string[] },
    typecheckCommand?: { cmd: string; args: string[] },
    buildCommand?: { cmd: string; args: string[] },
    baselineBuildPassed?: boolean,
    baselineBuildFingerprint?: string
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
      regressionTestPassed = newRegressions.length === 0;
    }

    // 4. CI Parity: Execute typecheckCommand if present
    let typecheckPassed = true;
    let typecheckError: string | undefined;
    if (typecheckCommand) {
      const typeResult = await SandboxManager.execute(typecheckCommand.cmd, typecheckCommand.args, {
        cwd: workspaceDir,
        timeoutMs: 120000,
      });
      if (typeResult.exitCode !== 0) {
        typecheckPassed = false;
        typecheckError = `${typeResult.stdout}\n${typeResult.stderr}`.trim();
      }
    }

    // 5. CI Parity: Execute buildCommand if present with error fingerprint comparison
    let buildPassed = true;
    let buildError: string | undefined;
    if (buildCommand) {
      const bldResult = await SandboxManager.execute(buildCommand.cmd, buildCommand.args, {
        cwd: workspaceDir,
        timeoutMs: 180000,
      });
      if (bldResult.exitCode !== 0) {
        const outSnippet = `${bldResult.stdout}\n${bldResult.stderr}`;
        const postPatchFingerprint = this.fingerprintError(outSnippet);

        // Baseline-Delta Fingerprint Invariant:
        // If baseline build failed with identical error fingerprint, treat as pre-existing failure
        if (baselineBuildPassed === false && baselineBuildFingerprint === postPatchFingerprint) {
          console.warn(`[TestRunner] Build failure matches baseline error fingerprint (${postPatchFingerprint}). Allowed as pre-existing upstream issue.`);
          buildPassed = true;
        } else {
          buildPassed = false;
          buildError = outSnippet.trim();
        }
      }
    }

    const durationMs = Date.now() - startTime;
    const passed = newRegressions.length === 0 && regressionTestPassed && typecheckPassed && buildPassed;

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
      typecheckPassed,
      typecheckError,
      buildPassed,
      buildError,
      rawOutputSnippet: combinedOutput.slice(0, 3000),
    };
  }
}
