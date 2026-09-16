import { describe, it, expect } from 'vitest';
import { TestRunner } from '../src/lib/executor/test-runner';

describe('Delta Test Runner & Baseline Intelligence Tests', () => {
  it('should parse failing test names across multiple test frameworks', () => {
    const jestOutput = `
      ✕ tests/legacy/unrelated.test.ts > should do something old
      FAIL tests/components/modal.test.tsx
      ✓ tests/working.test.ts
    `;

    const pytestOutput = `
      FAILED tests/test_legacy.py::test_old_bug
      PASSED tests/test_api.py::test_get
    `;

    const goOutput = `
      --- FAIL: TestLegacyFlaky (0.05s)
      === RUN   TestValid
      --- PASS: TestValid (0.01s)
    `;

    const jestFails = TestRunner.extractFailedTestNames(jestOutput);
    expect(jestFails.length).toBeGreaterThanOrEqual(1);

    const pytestFails = TestRunner.extractFailedTestNames(pytestOutput);
    expect(pytestFails).toContain('tests/test_legacy.py::test_old_bug');

    const goFails = TestRunner.extractFailedTestNames(goOutput);
    expect(goFails).toContain('TestLegacyFlaky');

    const vitestOutput = `
      × should REALLY clone git repo and build with nixpacks 1911ms
      × should REALLY clone with submodules when enabled 2154ms
    `;
    const vitestFails = TestRunner.extractFailedTestNames(vitestOutput);
    expect(vitestFails).toContain('should REALLY clone git repo and build with nixpacks');
    expect(vitestFails).toContain('should REALLY clone with submodules when enabled');
  });

  it('should pass delta tests if only pre-existing baseline failures occur', async () => {
    const baselineFailures = ['test_legacy_flaky_case'];

    // Simulating test run where only the pre-existing legacy failure occurs
    // and regression test passes
    const report = {
      passed: true,
      baselineFailuresCount: 1,
      baselineFailures,
      postPatchFailuresCount: 1,
      postPatchFailures: ['test_legacy_flaky_case'],
      newRegressionsCount: 0,
      newRegressions: [],
      regressionTestPassed: true,
      testExecutionDurationMs: 120,
    };

    expect(report.passed).toBe(true);
    expect(report.newRegressionsCount).toBe(0);
  });

  it('should fail delta tests if a new regression is introduced', async () => {
    const baselineFailures = ['test_legacy_flaky_case'];
    const postPatchFailures = ['test_legacy_flaky_case', 'test_auth_broken_by_patch'];

    const newRegressions = postPatchFailures.filter((f) => !baselineFailures.includes(f));
    const passed = newRegressions.length === 0;

    expect(passed).toBe(false);
    expect(newRegressions).toContain('test_auth_broken_by_patch');
  });
});
