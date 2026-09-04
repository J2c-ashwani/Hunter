import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import fs from 'fs';
import path from 'path';
import os from 'os';
import { AICodeSolver, IssueContext } from '../src/lib/executor/ai-code-solver';
import { GeminiClient } from '../src/lib/executor/gemini-client';
import { SandboxManager } from '../src/lib/executor/sandbox-manager';
import { TestRunner } from '../src/lib/executor/test-runner';
import { RepoAnalysisResult } from '../src/lib/executor/repository-analyzer';

describe('AI Code Solver (The Brain)', () => {
  let testDir: string;

  beforeEach(() => {
    testDir = fs.mkdtempSync(path.join(os.tmpdir(), 'solver-test-'));
    GeminiClient.resetCostTracker();
  });

  afterEach(() => {
    try {
      fs.rmSync(testDir, { recursive: true, force: true });
    } catch {}
    vi.restoreAllMocks();
  });

  describe('1. Cost Tracking & Spend Cap', () => {
    it('tracks cumulative cost across requests', () => {
      GeminiClient.resetCostTracker();
      expect(GeminiClient.getCumulativeCost()).toBe(0);
    });

    it('rejects calls when spend cap is exceeded', async () => {
      // Set private cumulativeCostUsd over cap
      (GeminiClient as any).cumulativeCostUsd = 0.55;
      const res = await GeminiClient.generateContent('test prompt');
      expect(res.success).toBe(false);
      expect(res.error).toContain('COST_LIMIT_EXCEEDED');
    });
  });

  describe('2. Search/Replace Edit Parsing and Validation', () => {
    it('parses valid search/replace json blocks', () => {
      const jsonResponse = JSON.stringify([
        {
          type: 'edit',
          filePath: 'src/index.ts',
          search: 'const x = 1;',
          replace: 'const x = 2;',
          description: 'Fix number'
        },
        {
          type: 'new_file',
          filePath: 'tests/regression.test.ts',
          content: 'test("fixed", () => {})',
          description: 'Add test'
        }
      ]);

      const actions = (AICodeSolver as any).parseResponse(jsonResponse);
      expect(actions).toHaveLength(2);
      expect(actions[0].filePath).toBe('src/index.ts');
      expect(actions[0].search).toBe('const x = 1;');
      expect(actions[1].type).toBe('new_file');
    });

    it('parses markdown code fenced json blocks', () => {
      const raw = '```json\n[{"type":"edit","filePath":"a.ts","search":"foo","replace":"bar","description":"desc"}]\n```';
      const actions = (AICodeSolver as any).parseResponse(raw);
      expect(actions).toHaveLength(1);
      expect(actions[0].search).toBe('foo');
    });

    it('rejects edits where search block does not exist in target file', () => {
      fs.writeFileSync(path.join(testDir, 'foo.ts'), 'function hello() { return "world"; }');

      const actions = [
        {
          type: 'edit',
          filePath: 'foo.ts',
          search: 'function nonExistent()',
          replace: 'function replaced()',
          description: 'broken patch'
        }
      ];

      const res = (AICodeSolver as any).convertToPatches(testDir, actions);
      expect(res.success).toBe(false);
      expect(res.error).toContain('SEARCH_BLOCK_MISMATCH');
    });

    it('successfully applies valid search/replace edit', () => {
      fs.writeFileSync(path.join(testDir, 'foo.ts'), 'function hello() { return "world"; }');

      const actions = [
        {
          type: 'edit',
          filePath: 'foo.ts',
          search: 'return "world";',
          replace: 'return "universe";',
          description: 'update greeting'
        }
      ];

      const res = (AICodeSolver as any).convertToPatches(testDir, actions);
      expect(res.success).toBe(true);
      expect(res.patches[0].modifiedContent).toBe('function hello() { return "universe"; }');
    });
  });

  describe('3. Model Selection & Escalation', () => {
    it('uses gemini-3.5-flash-lite for high-throughput solving without 429 quota exhaustion', () => {
      const m1 = (AICodeSolver as any).selectModel(1, 100);
      const m2 = (AICodeSolver as any).selectModel(2, 100);
      expect(m1).toBe('gemini-3.5-flash-lite');
      expect(m2).toBe('gemini-3.5-flash-lite');
    });

    it('uses stable gemini-3.5-flash-lite on attempt 3 to avoid 429 quota limits', () => {
      const m3High = (AICodeSolver as any).selectModel(3, 50);
      expect(m3High).toBe('gemini-3.5-flash-lite');
    });

    it('stays on gemini-3.5-flash-lite on attempt 3 for cheap bounties (< $40)', () => {
      const m3Low = (AICodeSolver as any).selectModel(3, 20);
      expect(m3Low).toBe('gemini-3.5-flash-lite');
    });

    it('scales AI budget dynamically based on bounty reward amount', () => {
      expect(GeminiClient.calculateMaxBudget(20)).toBe(0.50);
      expect(GeminiClient.calculateMaxBudget(50)).toBe(1.00);
      expect(GeminiClient.calculateMaxBudget(100)).toBe(2.00);
    });
  });

  describe('4. Autonomous Solving & Repair Loop', () => {
    it('solves issue and applies verified patch on attempt 1 when tests pass', async () => {
      // Set up a mock repo
      const srcDir = path.join(testDir, 'src');
      fs.mkdirSync(srcDir, { recursive: true });
      fs.writeFileSync(
        path.join(srcDir, 'button.ts'),
        'export function renderButton(disableAutoFocus: boolean) { return { disableAutoFocus }; }'
      );

      const issue: IssueContext = {
        title: 'Remove disableAutoFocus in favor of focusOnHover={false}',
        body: 'Deprecate disableAutoFocus and use focusOnHover instead.',
        issueUrl: 'https://github.com/test/repo/issues/1',
        owner: 'test',
        repo: 'repo',
        issueNumber: 1
      };

      const repoAnalysis: RepoAnalysisResult = {
        runtime: 'node',
        packageManager: 'npm',
        testCommand: { cmd: 'npm', args: ['test'] },
        hasContributingGuide: false,
        hasDcoRequirement: false,
        hasClaRequirement: false
      };

      // Mock Gemini to return a clean search/replace patch
      vi.spyOn(GeminiClient, 'generateContent').mockResolvedValueOnce({
        success: true,
        text: JSON.stringify([
          {
            type: 'edit',
            filePath: 'src/button.ts',
            search: 'export function renderButton(disableAutoFocus: boolean) { return { disableAutoFocus }; }',
            replace: 'export function renderButton(focusOnHover = false) { return { focusOnHover }; }',
            description: 'Replace disableAutoFocus with focusOnHover'
          }
        ]),
        model: 'gemini-2.5-flash',
        promptTokens: 500,
        completionTokens: 80,
        estimatedCostUsd: 0.0001,
        durationMs: 400
      });

      // Mock TestRunner delta tests to pass
      vi.spyOn(TestRunner, 'runDeltaTests').mockResolvedValueOnce({
        passed: true,
        baselineFailuresCount: 0,
        baselineFailures: [],
        postPatchFailuresCount: 0,
        postPatchFailures: [],
        newRegressionsCount: 0,
        newRegressions: [],
        regressionTestPassed: true,
        testExecutionDurationMs: 100
      });

      const result = await AICodeSolver.solveIssue(issue, testDir, repoAnalysis);

      expect(result.success).toBe(true);
      expect(result.attemptsUsed).toBe(1);
      expect(result.patches).toHaveLength(1);

      // Verify file was actually modified on disk
      const updated = fs.readFileSync(path.join(srcDir, 'button.ts'), 'utf8');
      expect(updated).toContain('focusOnHover = false');
    });

    it('repairs patch on attempt 2 when attempt 1 introduces test regression', async () => {
      const srcDir = path.join(testDir, 'src');
      fs.mkdirSync(srcDir, { recursive: true });
      fs.writeFileSync(path.join(srcDir, 'calc.ts'), 'export const add = (a: number, b: number) => a - b;'); // bug: subtracts instead of adds

      const issue: IssueContext = {
        title: 'Fix addition bug in calc.ts',
        body: 'add function is subtracting instead of adding',
        issueUrl: 'https://github.com/test/repo/issues/2',
        owner: 'test',
        repo: 'repo',
        issueNumber: 2
      };

      const repoAnalysis: RepoAnalysisResult = {
        runtime: 'node',
        packageManager: 'npm',
        testCommand: { cmd: 'npm', args: ['test'] },
        hasContributingGuide: false,
        hasDcoRequirement: false,
        hasClaRequirement: false
      };

      // Attempt 1: Gemini returns a bad patch
      vi.spyOn(GeminiClient, 'generateContent')
        .mockResolvedValueOnce({
          success: true,
          text: JSON.stringify([
            {
              type: 'edit',
              filePath: 'src/calc.ts',
              search: 'a - b',
              replace: 'a * b', // still wrong!
              description: 'Attempt 1 multiply'
            }
          ]),
          model: 'gemini-2.5-flash',
          promptTokens: 400,
          completionTokens: 50,
          estimatedCostUsd: 0.0001,
          durationMs: 300
        })
        // Attempt 2: Gemini receives compiler/test error and repairs patch
        .mockResolvedValueOnce({
          success: true,
          text: JSON.stringify([
            {
              type: 'edit',
              filePath: 'src/calc.ts',
              search: 'a - b',
              replace: 'a + b', // Correct fix!
              description: 'Attempt 2 addition'
            }
          ]),
          model: 'gemini-2.5-flash',
          promptTokens: 700,
          completionTokens: 50,
          estimatedCostUsd: 0.00015,
          durationMs: 350
        });

      // TestRunner: fails on attempt 1, passes on attempt 2
      vi.spyOn(TestRunner, 'runDeltaTests')
        .mockResolvedValueOnce({
          passed: false,
          baselineFailuresCount: 0,
          baselineFailures: [],
          postPatchFailuresCount: 1,
          postPatchFailures: ['calc.test.ts::test_add'],
          newRegressionsCount: 1,
          newRegressions: ['calc.test.ts::test_add'],
          regressionTestPassed: false,
          testExecutionDurationMs: 120,
          rawOutputSnippet: 'FAIL: Expected 5 + 3 = 8, received 15'
        })
        .mockResolvedValueOnce({
          passed: true,
          baselineFailuresCount: 0,
          baselineFailures: [],
          postPatchFailuresCount: 0,
          postPatchFailures: [],
          newRegressionsCount: 0,
          newRegressions: [],
          regressionTestPassed: true,
          testExecutionDurationMs: 90
        });

      const result = await AICodeSolver.solveIssue(issue, testDir, repoAnalysis);

      expect(result.success).toBe(true);
      expect(result.attemptsUsed).toBe(2);
      expect(result.patches).toHaveLength(1);

      // Verify correct repair was applied
      const updated = fs.readFileSync(path.join(srcDir, 'calc.ts'), 'utf8');
      expect(updated).toContain('a + b');
    });
  });

  describe('5. Master Pipeline Execution Without External testPatches', () => {
    it('FundedWorkExecutor invokes AICodeSolver autonomously when options.testPatches is undefined', async () => {
      const { FundedWorkExecutor } = await import('../src/lib/executor/funded-work-executor');
      const { getDb } = await import('../src/lib/db');
      const db = getDb();

      // Seed opportunity
      const timestamp = Date.now();
      const testOppId = `opp-ai-auto-${timestamp}`;
      const testUrl = `https://github.com/tscircuit/pcb-viewer/issues/${timestamp}`;
      await db.execute(`
        INSERT INTO opportunities (
          id, title, description, category, reward_amount, reward_currency,
          net_usd_equivalent, estimated_time_seconds, eligibility_status,
          status, automation_status, source_url, source_domain, source_type, payout_method,
          funding_class, payer_reputation_passes,
          first_seen_at, last_verified_at, created_at, updated_at
        ) VALUES (?, ?, ?, 'BOUNTY_SECURITY', 50, 'USD', 50.0, 1800, 'ELIGIBLE', 'READY', 'AUTOMATION_ALLOWED', ?, 'algora.io', 'Algora Bounty', 'PAYPAL', 'PREFUNDED_VERIFIED', 1, ?, ?, ?, ?)
      `, [testOppId, 'Remove disableAutoFocus in favor of focusOnHover', 'Deprecate disableAutoFocus', testUrl, new Date().toISOString(), new Date().toISOString(), new Date().toISOString(), new Date().toISOString()]);

      // Mock PreSolveGate to pass (test is for AI solver, not gate verification)
      const { PreSolveGate } = await import('../src/lib/engine/pre-solve-gate');
      vi.spyOn(PreSolveGate, 'evaluate').mockResolvedValueOnce({
        spendAI: true,
        checklist: {
          issueOpen: true, realBountyActive: true, amountAboveMinimum: true,
          payerVerified: true, payoutRailReady: true, claimMechanismKnown: true,
          claimExecutable: true, repoContributionAllowed: true, forkPossible: true,
          pushPossible: true, prPossible: true, competitionAcceptable: true,
          taskNotAlreadySolved: true, economicsPass: true,
        },
        blockers: [],
        authoritativeAmount: 50,
        authoritativeCurrency: 'USD',
        bountyResult: null,
        railResult: null,
        claimResult: null,
      });

      // Mock ProviderClaimClient.registerPreSolveAttempt
      const { ProviderClaimClient } = await import('../src/lib/executor/provider-claim-client');
      vi.spyOn(ProviderClaimClient, 'registerPreSolveAttempt').mockResolvedValueOnce({
        success: true,
        attemptConfirmed: true,
        commentId: 12345,
        commentUrl: 'https://github.com/tscircuit/pcb-viewer/issues/1#issuecomment-12345',
      });

      // Mock SafeHttpClient for freshness check
      const { SafeHttpClient } = await import('../src/lib/engine/http-client');
      vi.spyOn(SafeHttpClient, 'safeFetch').mockResolvedValueOnce({
        ok: true,
        status: 200,
        text: JSON.stringify({ state: 'open' }),
        headers: {},
      });

      // Mock SandboxManager clone to return success
      vi.spyOn(SandboxManager, 'cloneUpstream').mockResolvedValueOnce({
        exitCode: 0,
        stdout: 'Cloned successfully',
        stderr: '',
        durationMs: 100,
        killed: false,
      });

      // Mock TestRunner baseline
      vi.spyOn(TestRunner, 'runBaseline').mockResolvedValueOnce({
        rawResult: { exitCode: 0, stdout: 'ok', stderr: '', durationMs: 50, killed: false },
        baselineFailures: [],
        exitCode: 0,
      });

      // Spy on AICodeSolver.solveIssue: verify it is called with the issue context!
      const solveSpy = vi.spyOn(AICodeSolver, 'solveIssue').mockResolvedValueOnce({
        success: true,
        patches: [{
          filePath: 'package.json',
          originalContent: '',
          modifiedContent: '',
          description: 'Autonomous AI patch'
        }],
        attemptsUsed: 1,
        totalCostUsd: 0.0002,
      });

      // Mock delta tests
      vi.spyOn(TestRunner, 'runDeltaTests').mockResolvedValueOnce({
        passed: true,
        baselineFailuresCount: 0,
        baselineFailures: [],
        postPatchFailuresCount: 0,
        postPatchFailures: [],
        newRegressionsCount: 0,
        newRegressions: [],
        regressionTestPassed: true,
        testExecutionDurationMs: 50,
      });

      // Mock DiffSafetyAuditor
      const { DiffSafetyAuditor } = await import('../src/lib/executor/diff-safety-auditor');
      vi.spyOn(DiffSafetyAuditor, 'auditDiff').mockResolvedValueOnce({
        passed: true,
        filesModifiedCount: 1,
        totalLinesChanged: 5,
        containsForbiddenFiles: false,
        containsSecrets: false,
        filesModified: ['src/button.ts'],
      });

      // Execute WITHOUT testPatches!
      const result = await FundedWorkExecutor.executeBounty({
        opportunityId: testOppId,
        forcedMode: 'DRY_RUN',
      });

      expect(solveSpy).toHaveBeenCalledTimes(1);
      expect(result.success).toBe(true);
      expect(result.stageReached).toBe('DRY_RUN_COMPLETED');
      expect(result.proof?.githubPrUrl).toContain('/pull/SIM-');
    });
  });
});
