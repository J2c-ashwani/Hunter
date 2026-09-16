import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { DiffSafetyAuditor } from '../src/lib/executor/diff-safety-auditor';
import { SandboxManager } from '../src/lib/executor/sandbox-manager';
import fs from 'fs';
import path from 'path';

describe('Diff Safety & Circuit Breaker Tests', () => {
  let testWorkspace: string;

  beforeEach(async () => {
    testWorkspace = SandboxManager.createWorkspace('diff-test');
    await SandboxManager.execute('git', ['init'], { cwd: testWorkspace });
    await SandboxManager.execute('git', ['config', 'user.name', 'Test'], { cwd: testWorkspace });
    await SandboxManager.execute('git', ['config', 'user.email', 'test@example.com'], { cwd: testWorkspace });
    fs.writeFileSync(path.join(testWorkspace, 'main.ts'), 'console.log("init");\n');
    await SandboxManager.execute('git', ['add', '.'], { cwd: testWorkspace });
    await SandboxManager.execute('git', ['commit', '-m', 'initial'], { cwd: testWorkspace });
  });

  afterEach(() => {
    if (testWorkspace && fs.existsSync(testWorkspace)) {
      SandboxManager.cleanupWorkspace(testWorkspace);
    }
  });

  it('should pass a small, clean code modification', async () => {
    fs.writeFileSync(path.join(testWorkspace, 'main.ts'), 'console.log("fixed bug");\n');
    const report = await DiffSafetyAuditor.auditDiff(testWorkspace);

    expect(report.passed).toBe(true);
    expect(report.circuitBreakerTripped).toBe(false);
    expect(report.filesModifiedCount).toBe(1);
    expect(report.totalLinesChanged).toBeGreaterThan(0);
  });

  it('should reject changes that modify forbidden files like .env or workflows', async () => {
    fs.writeFileSync(path.join(testWorkspace, '.env.production'), 'SECRET=123\n');
    const report = await DiffSafetyAuditor.auditDiff(testWorkspace);

    expect(report.passed).toBe(false);
    expect(report.circuitBreakerTripped).toBe(true);
    expect(report.circuitBreakerReason).toContain('Forbidden files modified');
  });

  it('should reject changes that leak private keys or GitHub tokens in diff', async () => {
    fs.writeFileSync(
      path.join(testWorkspace, 'main.ts'),
      'const token = "ghp_111111111111111111111111111111111111";\n'
    );
    const report = await DiffSafetyAuditor.auditDiff(testWorkspace);

    expect(report.passed).toBe(false);
    expect(report.circuitBreakerTripped).toBe(true);
    expect(report.circuitBreakerReason).toContain('secret leakage');
  });

  it('should trigger compaction at 250 production lines and reject when exceeding 350 line ceiling', async () => {
    // 250 lines: within HIGH_RISK budget (201-350), passes but triggers compaction
    const mediumContent = Array.from({ length: 250 }, (_, i) => `line ${i}`).join('\n');
    fs.writeFileSync(path.join(testWorkspace, 'main.ts'), mediumContent);
    const mediumReport = await DiffSafetyAuditor.auditDiff(testWorkspace);

    expect(mediumReport.passed).toBe(true);
    expect(mediumReport.compactionRequired).toBe(true);
    expect(mediumReport.riskTier).toBe('HIGH_RISK');

    // 400 lines: exceeds hard ceiling of 350 lines, trips circuit breaker
    const excessiveContent = Array.from({ length: 400 }, (_, i) => `line ${i}`).join('\n');
    fs.writeFileSync(path.join(testWorkspace, 'main.ts'), excessiveContent);
    const excessiveReport = await DiffSafetyAuditor.auditDiff(testWorkspace);

    expect(excessiveReport.passed).toBe(false);
    expect(excessiveReport.circuitBreakerTripped).toBe(true);
    expect(excessiveReport.riskTier).toBe('FAIL_CLOSED');
    expect(excessiveReport.circuitBreakerReason).toContain('Diff exceeds maximum production line limit');
  });

  it('should reject changes that contain dummy assertions like expect(true).toBe(true)', async () => {
    // Add dummy assertion test
    fs.writeFileSync(path.join(testWorkspace, 'dummy.test.ts'), 'test("noop", () => { expect(true).toBe(true); });');
    const report = await DiffSafetyAuditor.auditDiff(testWorkspace);

    expect(report.passed).toBe(false);
    expect(report.circuitBreakerTripped).toBe(true);
    expect(report.circuitBreakerReason).toContain('Dummy placeholder assertion detected');
  });
});
