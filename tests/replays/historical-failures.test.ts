/**
 * Permanent Historical Replay Test Suite
 * System: Autonomous Zero-Cash Internet Opportunity Hunter & Cash Capture Agent
 *
 * Verifies that all 9 historical failure modes are permanently defended:
 * 1. Roxonn: Placeholder/stub rejected
 * 2. BAWES: Incomplete required deliverables & malformed assets rejected
 * 3. Alchemy: Grant/RFP application packet rejected before solver
 * 4. Personal fork: Fake/unverified bounty rejected by RevenueTruthGate
 * 5. Toy/sandbox: Non-commercial / playground repository rejected
 * 6. tscircuit: Typecheck failure caught before submission
 * 7. Dokploy oversized diff: Split budgets, compaction trigger, hard ceiling
 * 8. Vitest duration noise: Fingerprint normalization prevents false regressions
 * 9. Porcelain nested path: NUL-delimited parsing preserves exact paths without slicing
 */

import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import fs from 'fs';
import path from 'path';
import { RevenueTruthGate } from '../../src/lib/engine/revenue-truth-gate';
import { DeliverableQualityGate } from '../../src/lib/engine/deliverable-quality-gate';
import { DiffSafetyAuditor } from '../../src/lib/executor/diff-safety-auditor';
import { SandboxManager } from '../../src/lib/executor/sandbox-manager';
import { TestRunner } from '../../src/lib/executor/test-runner';

describe('Historical Replay Defense Suite (Permanent Release Fixtures)', () => {
  let testWorkspace: string;

  beforeEach(async () => {
    testWorkspace = SandboxManager.createWorkspace('replay-test');
    await SandboxManager.execute('git', ['init'], { cwd: testWorkspace });
    await SandboxManager.execute('git', ['config', 'user.name', 'ReplayTest'], { cwd: testWorkspace });
    await SandboxManager.execute('git', ['config', 'user.email', 'replay@hunter.local'], { cwd: testWorkspace });
    fs.writeFileSync(path.join(testWorkspace, 'README.md'), '# Baseline\n');
    await SandboxManager.execute('git', ['add', '.'], { cwd: testWorkspace });
    await SandboxManager.execute('git', ['commit', '-m', 'initial commit'], { cwd: testWorkspace });
  });

  afterEach(() => {
    if (testWorkspace && fs.existsSync(testWorkspace)) {
      SandboxManager.cleanupWorkspace(testWorkspace);
    }
  });

  // 1. Roxonn
  it('[HIST-01 Roxonn] Rejects placeholder code and stubs in production diff', async () => {
    const dummyDiff = `+++ b/src/features/auth.ts
+// TODO: implement real auth logic later
+export function authenticateUser() {
+  return null; // stub
+}
+++ b/tests/auth.test.ts
+// placeholder test
+test('dummy', () => { expect(true).toBe(true); });`;

    const result = await DeliverableQualityGate.evaluate({
      opportunityId: 'opp-roxonn-119',
      taskTitle: 'Fix auth session handling',
      taskDescription: 'Implement secure auth persistence',
      sourceUrl: 'https://github.com/Roxonn-FutureTech/Roxonn-Platform/issues/96',
      submissionUrl: 'https://github.com/J2c-ashwani/Roxonn-Platform/pull/119',
      gitDiffText: dummyDiff,
      modifiedFiles: ['src/features/auth.ts', 'tests/auth.test.ts'],
      skipCritic: true,
    });

    expect(result.passed).toBe(false);
    expect(result.blockers.some((b) => b.includes('PLACEHOLDER_CODE_REJECTED'))).toBe(true);
  });

  // 2. BAWES
  it('[HIST-02 BAWES] Rejects missing required deliverables and malformed JSON assets', async () => {
    const result = await DeliverableQualityGate.evaluate({
      opportunityId: 'opp-bawes-393',
      taskTitle: 'Epic: BAWES Universe Mobile App',
      taskDescription: 'Build hybrid mobile app with full documentation and assets',
      sourceUrl: 'https://github.com/BAWES-Universe/workadventure-universe/issues/1',
      submissionUrl: 'https://github.com/J2c-ashwani/workadventure-universe/pull/393',
      requiredDeliverables: ['Public GitHub Repository', 'README.md Documentation', 'Automated Test Suite'],
      gitDiffText: '+++ b/src/index.ts\n+console.log("incomplete app");',
      modifiedFiles: ['src/index.ts'], // Missing README.md and tests
      newFileContents: {
        'manifest.json': '{ truncated_json: ', // Malformed JSON
      },
      skipCritic: true,
    });

    expect(result.passed).toBe(false);
    expect(result.blockers.some((b) => b.includes('DELIVERABLE_CONTRACT_MISMATCH'))).toBe(true);
    expect(result.blockers.some((b) => b.includes('MALFORMED_JSON_REJECTED'))).toBe(true);
  });

  // 3. Alchemy Grant Packet
  it('[HIST-03 Alchemy] Blocks grant and RFP application packets before solver invocation', async () => {
    const check = await RevenueTruthGate.evaluate({
      id: 'opp-demigod-115',
      title: 'Application packet: Alchemy $20M Solana Fund for Dasha infrastructure evaluation ($20 USD)',
      sourceUrl: 'https://github.com/Uuriko/demigod-ops/issues/108',
      sourceDomain: 'github.com',
      rewardAmount: 20,
      description: 'Submission packet for the $20M ecosystem fund grant program evaluation.',
    });

    expect(check.solverAllowed).toBe(false);
    expect(check.classification).toBe('GRANT_PACKET_NOT_BOUNTY');
  });

  // 4. Personal Fork Fake Bounty
  it('[HIST-04 Personal Fork] Blocks personal forks with unescrowed/unverified reward labels', async () => {
    const check = await RevenueTruthGate.evaluate({
      id: 'opp-kafka-7',
      title: 'Prevent Writer.WriteMessages from returning context timeout ($10 USD)',
      sourceUrl: 'https://github.com/BernhardPierno25/kafka-go/issues/2',
      sourceDomain: 'github.com',
      rewardAmount: 10,
      fundingClass: 'UNVERIFIED_BOUNTY',
    });

    expect(check.solverAllowed).toBe(false);
    expect(
      check.classification === 'FORK_UNVERIFIED_REWARD' || check.classification === 'UPSTREAM_INACTIVE_OR_CLOSED'
    ).toBe(true);
  });

  // 5. Toy / Sandbox Meme Repository
  it('[HIST-05 Toy Repo] Blocks toy, meme, and playground repositories from AI spend', async () => {
    const check = await RevenueTruthGate.evaluate({
      id: 'opp-playground-9379',
      title: 'Calculate the exact value of PI ($1000 USD)',
      sourceUrl: 'https://github.com/xevrion-v2/agent-playground/issues/17',
      sourceDomain: 'github.com',
      rewardAmount: 1000,
      fundingClass: 'UNVERIFIED_BOUNTY',
    });

    expect(check.solverAllowed).toBe(false);
    expect(check.classification).toBe('TOY_SPAM_PLAYGROUND');
  });

  // 6. tscircuit Typecheck CI Parity
  it('[HIST-06 tscircuit] Blocks submission when TypeScript compiler fails despite passing tests', async () => {
    const result = await DeliverableQualityGate.evaluate({
      opportunityId: 'opp-tscircuit-977',
      taskTitle: '[Algora/tscircuit] Funded Issue ($25 USD)',
      taskDescription: 'Fix PCB viewer canvas rendering coordinate types',
      sourceUrl: 'https://github.com/tscircuit/pcb-viewer/issues/163',
      submissionUrl: 'https://github.com/J2c-ashwani/pcb-viewer/pull/977',
      gitDiffText: '+++ b/src/canvas.ts\n+const x: number = "string-type-mismatch";',
      modifiedFiles: ['src/canvas.ts'],
      testReport: {
        passed: false,
        newRegressionsCount: 0,
        regressionTestPassed: true,
        typecheckPassed: false,
        typecheckError: "src/canvas.ts(1,7): error TS2322: Type 'string' is not assignable to type 'number'.",
        buildPassed: true,
      },
      skipCritic: true,
    });

    expect(result.passed).toBe(false);
    expect(result.blockers.some((b) => b.includes('TYPECHECK_FAILED'))).toBe(true);
  });

  // 7. Dokploy Oversized Diff Compaction / Review Path
  it('[HIST-07 Dokploy Diff Budget] Enforces compaction trigger at 250 production lines and hard circuit breaker at > 350 lines', async () => {
    // A: 250 lines -> High risk compaction required, passes for review
    const mediumLines = Array.from({ length: 250 }, (_, i) => `const val_${i} = ${i};`).join('\n');
    fs.writeFileSync(path.join(testWorkspace, 'service.ts'), mediumLines);
    const reportMedium = await DiffSafetyAuditor.auditDiff(testWorkspace);

    expect(reportMedium.passed).toBe(true);
    expect(reportMedium.compactionRequired).toBe(true);
    expect(reportMedium.riskTier).toBe('HIGH_RISK');

    // B: 400 lines -> Exceeds 350 line ceiling, trips circuit breaker
    const excessiveLines = Array.from({ length: 400 }, (_, i) => `const val_${i} = ${i};`).join('\n');
    fs.writeFileSync(path.join(testWorkspace, 'service.ts'), excessiveLines);
    const reportExcessive = await DiffSafetyAuditor.auditDiff(testWorkspace);

    expect(reportExcessive.passed).toBe(false);
    expect(reportExcessive.circuitBreakerTripped).toBe(true);
    expect(reportExcessive.riskTier).toBe('FAIL_CLOSED');
    expect(reportExcessive.circuitBreakerReason).toContain('Diff exceeds maximum production line limit');
  });

  // 8. Vitest Duration Noise & Normalized Fingerprinting
  it('[HIST-08 Duration Noise] Normalizes timing and environment noise so baseline comparison does not trigger false regression', () => {
    const rawOutputBaseline = 'Test Suites: 1 passed, 1 total\nTime: 245 ms\nRan all test suites in 0.245s';
    const rawOutputPatch = 'Test Suites: 1 passed, 1 total\nTime: 310 ms\nRan all test suites in 0.310s';

    // Verify error normalization strips timing and memory variance
    const fp1 = TestRunner.fingerprintError(rawOutputBaseline);
    const fp2 = TestRunner.fingerprintError(rawOutputPatch);

    // Both pass with timing variance stripped
    expect(fp1).toBe(fp2);
  });

  // 9. Porcelain -z Nested Path Preservation
  it('[HIST-09 Porcelain Path] Correctly preserves nested directory paths without character slicing', async () => {
    const nestedDir = path.join(testWorkspace, 'apps', 'web', 'src', 'components');
    fs.mkdirSync(nestedDir, { recursive: true });
    const nestedFile = path.join(nestedDir, 'Button.tsx');
    fs.writeFileSync(nestedFile, 'export const Button = () => <button>Click</button>;\n');

    const report = await DiffSafetyAuditor.auditDiff(testWorkspace);
    expect(report.filesModified.some((f) => f.includes('apps/web/src/components/Button.tsx'))).toBe(true);
    // Ensure no sliced path like "pps/web/src/components/Button.tsx"
    expect(report.filesModified.some((f) => f.startsWith('pps'))).toBe(false);
  });
});
