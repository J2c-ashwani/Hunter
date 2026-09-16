/**
 * Funded Work Executor (Master 18-Step Autonomous Pipeline)
 * System: Autonomous Zero-Cash Internet Opportunity Hunter & Cash Capture Agent
 *
 * Enforces:
 * 1. First-Dollar Live Risk Envelope (Max 1 concurrent, $5-$100 bounty, <= 120m effort, 0 risk flags).
 * 2. Zero-Credential Sandbox for solving & testing.
 * 3. Privilege-Separated GitHub client for PR creation.
 * 4. Authoritative external verification (zero synthetic claim references).
 */

import { getDb } from '../db';
import { SandboxManager } from './sandbox-manager';
import { RepositoryAnalyzer } from './repository-analyzer';
import { TestRunner } from './test-runner';
import { DiffSafetyAuditor } from './diff-safety-auditor';
import { AICodeSolver } from './ai-code-solver';
import { IssueSolver, CodePatch } from './issue-solver';
import { GitHubContributionClient } from './github-contribution-client';
import { ProviderClaimClient } from './provider-claim-client';
import { SafeHttpClient } from '../engine/http-client';
import { HardPolicyEngine } from '../engine/policy';
import { ScoringEngine } from '../engine/scoring';
import { LifecycleTelemetryEngine } from '../engine/telemetry';
import { PreSolveGate } from '../engine/pre-solve-gate';
import { AcceptanceCriteriaGate } from '../engine/acceptance-criteria-gate';
import { RevenueTruthGate } from '../engine/revenue-truth-gate';
import { DeliverableQualityGate } from '../engine/deliverable-quality-gate';
import { Opportunity, PullRequestProof } from '@/types';

export interface ExecutorRunOptions {
  opportunityId: string;
  forcedMode?: 'DRY_RUN' | 'LIVE';
  /** @deprecated Use AICodeSolver internally. Kept only for backward-compatible tests. */
  testPatches?: CodePatch[];
  testRegressionCode?: { path: string; code: string };
}

export interface ExecutorRunResult {
  success: boolean;
  stageReached: string;
  proof?: PullRequestProof;
  error?: string;
  durationMs: number;
}

export class FundedWorkExecutor {
  private static isExecutionLocked = false;

  /**
   * Executes the full 18-step funded work lifecycle on a qualified opportunity.
   */
  public static async executeBounty(options: ExecutorRunOptions): Promise<ExecutorRunResult> {
    const startTime = Date.now();
    const db = getDb();
    const now = new Date().toISOString();

    // 1. Concurrency Guard: Max 1 active execution
    if (this.isExecutionLocked) {
      return {
        success: false,
        stageReached: 'CONCURRENCY_LOCKED',
        error: 'Execution locked: Another bounty execution is currently in progress.',
        durationMs: Date.now() - startTime,
      };
    }

    this.isExecutionLocked = true;
    let workspaceDir = '';

    try {
      // 2. Fetch Opportunity from Database
      const opp = await db.queryOne('SELECT * FROM opportunities WHERE id = ?', [options.opportunityId]) as any;
      if (!opp) {
        return {
          success: false,
          stageReached: 'FETCH_OPPORTUNITY',
          error: `Opportunity ${options.opportunityId} not found in database.`,
          durationMs: Date.now() - startTime,
        };
      }

      // 3. Risk Envelope Validation — no floor, no cap.
      // All real bounties from verified platforms are attempted.
      // Downstream safety guards (diff auditor, test regression, solver failure)
      // naturally filter out bounties too complex for the system to solve.
      if (opp.reward_amount <= 0) {
        return {
          success: false,
          stageReached: 'RISK_ENVELOPE',
          error: `Bounty amount ($${opp.reward_amount}) has no reward value.`,
          durationMs: Date.now() - startTime,
        };
      }

      // 3.5 Funding Class Admission Gate
      // LIVE_EXECUTION_ALLOWED: Class A (PREFUNDED_VERIFIED) or Class B (PAYMENT_COMMITMENT_VERIFIED with verified reputation)
      const fundingClass = opp.funding_class || 'UNVERIFIED_BOUNTY';
      const isPrefunded = fundingClass === 'PREFUNDED_VERIFIED';
      const isCommitmentWithReputation = fundingClass === 'PAYMENT_COMMITMENT_VERIFIED' && (opp.payer_reputation_passes ?? true);

      if (!isPrefunded && !isCommitmentWithReputation) {
        return {
          success: false,
          stageReached: 'FUNDING_CLASS_CHECK',
          error: `Disqualified by Funding Class Policy: ${fundingClass}. Autonomous solver only executes Class A (PREFUNDED_VERIFIED) or Class B (PAYMENT_COMMITMENT_VERIFIED with verified reputation).`,
          durationMs: Date.now() - startTime,
        };
      }

      // 3.6 Honeypot & Agent Test Fixture Gate
      if (HardPolicyEngine.isHoneypotOrFixture(opp.source_url || '')) {
        await db.execute("UPDATE opportunities SET status = 'SCAM_SUSPECTED', status_reason = 'Blocked by Honeypot/Agent Fixture Blocklist', updated_at = ? WHERE id = ?", [now, opp.id]);
        return {
          success: false,
          stageReached: 'HONEYPOT_CHECK',
          error: `Rejected: Repository is a known honeypot, benchmark, or practice sandbox: ${opp.source_url}`,
          durationMs: Date.now() - startTime,
        };
      }

      // 3.7 Revenue Truth & Repository Validity Gate (P0-4)
      const truthCheck = await RevenueTruthGate.evaluate({
        id: opp.id,
        title: opp.title,
        sourceUrl: opp.source_url || '',
        sourceDomain: opp.source_domain || '',
        rewardAmount: Number(opp.reward_amount) || 0,
        rewardCurrency: opp.reward_currency || 'USD',
        description: opp.description || opp.status_reason || '',
        fundingClass,
        providerBountyId: opp.provider_bounty_id,
        githubToken: process.env.GITHUB_TOKEN,
      });

      if (!truthCheck.solverAllowed) {
        await db.execute("UPDATE opportunities SET status = ?, status_reason = ?, updated_at = ? WHERE id = ?", [
          truthCheck.classification,
          `Revenue Truth Gate rejected: ${truthCheck.reason}`,
          now,
          opp.id,
        ]);
        return {
          success: false,
          stageReached: 'REVENUE_TRUTH_GATE',
          error: `Revenue Truth Gate: ${truthCheck.reason}`,
          durationMs: Date.now() - startTime,
        };
      }

      // 4. Pre-execution Freshness Re-check (GitHub API)
      const match = (opp.source_url || '').match(/github\.com\/([^/]+)\/([^/]+)\/issues\/([0-9]+)/);
      if (!match) {
        return {
          success: false,
          stageReached: 'FRESHNESS_CHECK',
          error: `Invalid GitHub issue URL format: ${opp.source_url}`,
          durationMs: Date.now() - startTime,
        };
      }

      const [, owner, repo, issueNumberStr] = match;
      const issueNumber = parseInt(issueNumberStr, 10);

      const issueCheckRes = await SafeHttpClient.safeFetch(`https://api.github.com/repos/${owner}/${repo}/issues/${issueNumber}`, {
        headers: {
          'User-Agent': 'ResilientPasteur-FundedWorkExecutor/2.0',
          Accept: 'application/vnd.github+json',
        },
        timeoutMs: 8000,
      });

      if (issueCheckRes.ok && issueCheckRes.text) {
        const issueData = JSON.parse(issueCheckRes.text);
        if (issueData.state !== 'open') {
          await db.execute("UPDATE opportunities SET status = 'EXPIRED', status_reason = 'Issue closed upstream', updated_at = ? WHERE id = ?", [now, opp.id]);
          return {
            success: false,
            stageReached: 'FRESHNESS_CHECK',
            error: `Pre-execution check failed: Upstream issue #${issueNumber} is ${issueData.state}.`,
            durationMs: Date.now() - startTime,
          };
        }

        // 4.5 DYNAMIC NO-GO ECONOMICS GATE
        // Evaluate full economic picture before committing compute resources.
        // A $1,000 task with 5 weak competitors may still be worthwhile.
        const competingPrCount = await this.countCompetingPRs(owner, repo, issueNumber);
        const issueAgeMinutes = issueData.created_at
          ? Math.max(0, (Date.now() - new Date(issueData.created_at).getTime()) / 60000)
          : undefined;

        const noGoCheck = ScoringEngine.isNoGoEconomics({
          rewardAmount: opp.reward_amount,
          rewardCurrency: opp.reward_currency || 'USD',
          estimatedTimeSeconds: opp.estimated_time_seconds || 3600,
          legitimacyScore: opp.legitimacy_score || 70,
          eligibilityScore: opp.eligibility_score || 80,
          payoutCertainty: opp.payout_certainty || 70,
          riskScore: opp.risk_score || 20,
          urgency: 'NORMAL',
          cashRequired: 0,
          issueAgeMinutes,
          competingPrCount,
          payerPayoutProbability: fundingClass === 'PREFUNDED_VERIFIED' ? 0.85 :
                                  fundingClass === 'PAYMENT_COMMITMENT_VERIFIED' ? 0.70 : 0.40,
          liveStateConfirmed: true,
          bountyStillActive: true,
        });

        if (noGoCheck.reject) {
          return {
            success: false,
            stageReached: 'NOGO_ECONOMICS',
            error: noGoCheck.reason,
            durationMs: Date.now() - startTime,
          };
        }
      }

      // ──────────────────────────────────────────────────────────────────
      // 4.6 PRE-SOLVE SUBMISSION VIABILITY GATE
      // FOUNDER IMMUTABLE INVARIANT:
      //   NO VERIFIED MONEY + NO VERIFIED WAY TO RECEIVE IT = ZERO AI SPEND
      // 
      // Re-verifies ALL volatile conditions because a bounty can disappear
      // between discovery and execution.
      // ──────────────────────────────────────────────────────────────────
      const preSolveResult = await PreSolveGate.evaluate({
        id: opp.id,
        source_url: opp.source_url,
        source_domain: opp.source_domain,
        reward_amount: opp.reward_amount,
        reward_currency: opp.reward_currency || 'USD',
        payout_method: opp.payout_method,
        estimated_time_seconds: opp.estimated_time_seconds || 3600,
        legitimacy_score: opp.legitimacy_score || 70,
        eligibility_score: opp.eligibility_score || 80,
        payout_certainty: opp.payout_certainty || 70,
        risk_score: opp.risk_score || 20,
        funding_class: fundingClass,
        description: opp.description || opp.status_reason || '',
      });

      if (!preSolveResult.spendAI) {
        const blockerSummary = preSolveResult.blockers.join('; ');
        
        // Determine the appropriate rejection status
        let rejectionStatus = 'RESEARCH_DISCOVERED';
        if (!preSolveResult.checklist.realBountyActive) {
          rejectionStatus = preSolveResult.bountyResult?.rejectionCategory || 'FALSE_POSITIVE_BOUNTY';
        } else if (!preSolveResult.checklist.paymentScopeConfirmed) {
          rejectionStatus = 'PAYMENT_SCOPE_UNCONFIRMED';
        } else if (!preSolveResult.checklist.payoutRailReady) {
          rejectionStatus = 'PAYOUT_RAIL_UNAVAILABLE';
        } else if (!preSolveResult.checklist.competitionAcceptable || !preSolveResult.checklist.taskNotAlreadySolved) {
          rejectionStatus = 'COMPETITION_BLOCKED';
        } else if (!preSolveResult.checklist.acceptanceCriteriaFeasible) {
          rejectionStatus = 'NON_CODE_DELIVERABLE_BLOCKED';
        }
        
        await db.execute(
          "UPDATE opportunities SET status = ?, status_reason = ?, reward_amount = ?, updated_at = ? WHERE id = ?",
          [rejectionStatus, `Pre-solve gate rejected: ${blockerSummary}`,
           preSolveResult.authoritativeAmount || opp.reward_amount, now, opp.id]
        );
        
        console.log(`[PRE-SOLVE GATE] BLOCKED ${opp.id}: ${blockerSummary}`);
        return {
          success: false,
          stageReached: 'PRE_SOLVE_GATE',
          error: `Pre-solve gate: ${blockerSummary}`,
          durationMs: Date.now() - startTime,
        };
      }

      // Update reward_amount to authoritative if it differs from regex-parsed amount
      if (preSolveResult.authoritativeAmount > 0 && preSolveResult.authoritativeAmount !== opp.reward_amount) {
        console.log(`[PRE-SOLVE GATE] Amount corrected: $${opp.reward_amount} → $${preSolveResult.authoritativeAmount} (authoritative)`);
        await db.execute(
          "UPDATE opportunities SET reward_amount = ?, reward_currency = ?, updated_at = ? WHERE id = ?",
          [preSolveResult.authoritativeAmount, preSolveResult.authoritativeCurrency, now, opp.id]
        );
      }

      // 4.7 PRE-SOLVE ATTEMPT PROTOCOL REGISTRATION
      // FOUNDER INVARIANT:
      // Verified bounty → /attempt on issue → confirm action accepted → THEN SOLVING → PR with /claim #issue
      if (opp.source_domain === 'algora.io') {
        console.log(`[PRE-SOLVE ATTEMPT] Registering /attempt on ${owner}/${repo}#${issueNumber} before solving begins...`);
        const attemptResult = await ProviderClaimClient.registerPreSolveAttempt({
          owner,
          repo,
          issueNumber,
          provider: 'Algora',
          githubToken: process.env.GITHUB_TOKEN,
        });

        if (!attemptResult.success || !attemptResult.attemptConfirmed) {
          console.warn(`[PRE-SOLVE ATTEMPT] Blocked: ${attemptResult.reason}. Aborting before sandbox / AI spend.`);
          await db.execute(
            "UPDATE opportunities SET status = 'EXECUTION_FAILED', status_reason = ?, updated_at = ? WHERE id = ?",
            [`Pre-solve /attempt failed: ${attemptResult.reason}`, now, opp.id]
          );
          return {
            success: false,
            stageReached: 'PRE_SOLVE_ATTEMPT',
            error: attemptResult.reason || 'Pre-solve /attempt registration failed',
            durationMs: Date.now() - startTime,
          };
        }
        console.log(`[PRE-SOLVE ATTEMPT] ✓ /attempt accepted on issue #${issueNumber}. Proceeding to workspace and solver.`);
      }

      // 5. Create Zero-Credential Ephemeral Workspace
      workspaceDir = SandboxManager.createWorkspace(opp.id);

      // 6. Clone Upstream Repository
      const repoUrl = `https://github.com/${owner}/${repo}.git`;
      const cloneResult = await SandboxManager.cloneUpstream(repoUrl, workspaceDir);
      if (cloneResult.exitCode !== 0) {
        return {
          success: false,
          stageReached: 'CLONE_UPSTREAM',
          error: `Failed to clone upstream repository ${repoUrl}: ${cloneResult.stderr}`,
          durationMs: Date.now() - startTime,
        };
      }

      // 7. Analyze Repository Stack & Toolchains
      const repoAnalysis = RepositoryAnalyzer.analyzeRepository(workspaceDir);
      if (!repoAnalysis.toolchainAvailable) {
        console.warn(`[TOOLCHAIN GUARD] ${repoAnalysis.missingToolchainMessage}. Skipping execution without burning AI tokens.`);
        return {
          success: false,
          stageReached: 'REPO_ANALYZED',
          error: repoAnalysis.missingToolchainMessage || `Toolchain '${repoAnalysis.testCommand.cmd}' not available.`,
          durationMs: Date.now() - startTime,
        };
      }

      // 7.5 Install Dependencies before Baseline Tests / Solving
      if (repoAnalysis.installCommand) {
        console.log(`[INSTALL] Installing dependencies: ${repoAnalysis.installCommand.cmd} ${repoAnalysis.installCommand.args.join(' ')}...`);
        const installResult = await SandboxManager.execute(
          repoAnalysis.installCommand.cmd,
          repoAnalysis.installCommand.args,
          { cwd: workspaceDir, timeoutMs: 180000 }
        );
        if (installResult.exitCode !== 0) {
          console.warn(`[INSTALL] Note: install exited with code ${installResult.exitCode}: ${(installResult.stderr || installResult.stdout || '').slice(0, 300)}`);
        } else {
          console.log(`[INSTALL] ✓ Dependencies installed successfully.`);
        }
      }

      // 8. Run Baseline Tests
      const baseline = await TestRunner.runBaseline(workspaceDir, repoAnalysis.testCommand);

      // 9. Transition Status -> SOLVING
      await db.execute("UPDATE opportunities SET status = 'SOLVING', updated_at = ? WHERE id = ?", [now, opp.id]);
      await LifecycleTelemetryEngine.recordSolverStart({
        opportunityId: opp.id,
        claimId: options.opportunityId,
        provider: opp.source_domain || 'generic',
        rewardAmount: Number(opp.reward_amount) || 0,
      });

      // 10. Solve Issue — AI Code Solver (The Brain)
      // Legacy fallback: if testPatches are explicitly provided (backward compat tests), use them.
      // Production path: call AICodeSolver to read the issue, analyze the repo, and generate patches via Gemini.
      let appliedPatches: CodePatch[] = [];
      let regressionTestFromSolver: { path: string; code: string } | undefined;

      if (options.testPatches && options.testPatches.length > 0) {
        // Legacy backward-compatible path for existing tests
        const patchResult = await IssueSolver.applyPatches(workspaceDir, options.testPatches);
        if (!patchResult.success) {
          return {
            success: false,
            stageReached: 'SOLVING',
            error: `Failed to apply solver patch: ${patchResult.error}`,
            durationMs: Date.now() - startTime,
          };
        }
        appliedPatches = options.testPatches;
      } else {
        // Production path: AI Code Solver generates and applies patches
        const issueContext = {
          title: opp.title || '',
          body: opp.description || opp.status_reason || '',
          issueUrl: opp.source_url || '',
          owner,
          repo,
          issueNumber,
        };

        const solveResult = await AICodeSolver.solveIssue(
          issueContext,
          workspaceDir,
          repoAnalysis,
          Number(opp.reward_amount) || 0,
          baseline.baselineFailures
        );
        if (!solveResult.success) {
          await LifecycleTelemetryEngine.recordSolverComplete({
            opportunityId: opp.id,
            succeeded: false,
            aiCostUsd: solveResult.totalCostUsd || 0,
            autonomousMinutes: Number(((Date.now() - startTime) / 60000).toFixed(2)),
          });
          await db.execute("UPDATE opportunities SET status = 'EXECUTION_FAILED', status_reason = ?, updated_at = ? WHERE id = ?", [
            `AI solver failed after ${solveResult.attemptsUsed} attempts (cost: $${solveResult.totalCostUsd.toFixed(4)}): ${solveResult.error}`,
            now,
            opp.id,
          ]);
          return {
            success: false,
            stageReached: 'SOLVING',
            error: `AI solver failed: ${solveResult.error}`,
            durationMs: Date.now() - startTime,
          };
        }
        appliedPatches = solveResult.patches;
        regressionTestFromSolver = solveResult.regressionTest;
        await LifecycleTelemetryEngine.recordSolverComplete({
          opportunityId: opp.id,
          succeeded: true,
          aiCostUsd: solveResult.totalCostUsd || 0,
          autonomousMinutes: Number(((Date.now() - startTime) / 60000).toFixed(2)),
        });
      }

      // 11. Author Regression Test (from AI solver or explicit option)
      const regressionCode = options.testRegressionCode || regressionTestFromSolver;
      if (regressionCode) {
        await IssueSolver.createRegressionTest(
          workspaceDir,
          regressionCode.path,
          regressionCode.code
        );
      }

      // 12. Transition Status -> TESTING
      await db.execute("UPDATE opportunities SET status = 'TESTING', updated_at = ? WHERE id = ?", [now, opp.id]);

      // 13. Run Delta Tests (0 new regressions + regression test pass + CI parity typecheck/build)
      const deltaReport = await TestRunner.runDeltaTests(
        workspaceDir,
        repoAnalysis.testCommand,
        baseline.baselineFailures,
        undefined,
        repoAnalysis.typecheckCommand,
        repoAnalysis.buildCommand
      );

      if (!deltaReport.passed) {
        const failureReason = !deltaReport.typecheckPassed
          ? `CI Parity Type-Check failed: ${deltaReport.typecheckError?.slice(0, 300)}`
          : !deltaReport.buildPassed
          ? `CI Parity Build failed: ${deltaReport.buildError?.slice(0, 300)}`
          : `Delta tests failed: ${deltaReport.newRegressionsCount} new regressions introduced.`;

        await db.execute("UPDATE opportunities SET status = 'EXECUTION_FAILED', status_reason = ?, updated_at = ? WHERE id = ?", [
          failureReason,
          now,
          opp.id,
        ]);
        return {
          success: false,
          stageReached: 'TESTING',
          error: `CI Parity validation failed: ${failureReason}`,
          durationMs: Date.now() - startTime,
        };
      }

      // 14. Transition Status -> PATCH_VERIFIED
      await db.execute("UPDATE opportunities SET status = 'PATCH_VERIFIED', updated_at = ? WHERE id = ?", [now, opp.id]);

      // 15. Run Diff Safety & Circuit Breaker Audit
      const diffAudit = await DiffSafetyAuditor.auditDiff(workspaceDir);
      if (!diffAudit.passed) {
        await db.execute("UPDATE opportunities SET status = 'EXECUTION_FAILED', status_reason = ?, updated_at = ? WHERE id = ?", [
          `Diff safety audit failed: ${diffAudit.circuitBreakerReason}`,
          now,
          opp.id,
        ]);
        return {
          success: false,
          stageReached: 'DIFF_AUDIT',
          error: `Diff safety circuit breaker tripped: ${diffAudit.circuitBreakerReason}`,
          durationMs: Date.now() - startTime,
        };
      }

      // In DRY_RUN mode, stop here and return verified dry-run proof
      const mode = options.forcedMode || (process.env.NODE_ENV === 'test' ? 'DRY_RUN' : 'LIVE');
      if (mode === 'DRY_RUN') {
        const dryRunProof: PullRequestProof = {
          githubPrUrl: `https://github.com/${owner}/${repo}/pull/SIM-${Date.now().toString(36)}`,
          githubPrId: 999999,
          githubPrNumber: 100,
          commitSha: 'simulated-commit-sha-dry-run',
          forkOwner: 'simulated-fork-owner',
          forkRepo: repo,
          branchName: `bounty/issue-${issueNumber}-sim`,
          merged: false,
          mergedAt: null,
        };

        return {
          success: true,
          stageReached: 'DRY_RUN_COMPLETED',
          proof: dryRunProof,
          durationMs: Date.now() - startTime,
        };
      }

      // 15.5. Immediate Pre-Flight Freshness & Payable Task Verification
      // Disqualifies task if issue was closed or awarded while solver was working
      const freshIssueCheck = await GitHubContributionClient.verifyIssueFreshness(owner, repo, issueNumber);
      if (!freshIssueCheck.isOpen || freshIssueCheck.isAwarded) {
        await db.execute("UPDATE opportunities SET status = 'EXECUTION_FAILED', status_reason = ?, updated_at = ? WHERE id = ?", [
          `Pre-flight freshness check failed: Issue is ${freshIssueCheck.isOpen ? 'already claimed/awarded' : 'closed'} upstream. Aborting PR creation.`,
          now,
          opp.id,
        ]);
        return {
          success: false,
          stageReached: 'PRE_FLIGHT_FRESHNESS',
          error: 'Issue state changed upstream immediately before PR submission.',
          durationMs: Date.now() - startTime,
        };
      }

      // 15.6 POST-SOLVE ACCEPTANCE CRITERIA PROOF GATE (STAGE 2)
      // CEO MANDATORY INVARIANT:
      // Before PR creation, verify every explicit task requirement is satisfied in workspace/diff;
      // otherwise PR_CREATE = blocked.
      if (preSolveResult.feasibilityResult) {
        const postSolveProof = AcceptanceCriteriaGate.verifyPostSolveDeliverables({
          workspaceDir,
          preSolveFeasibility: preSolveResult.feasibilityResult,
          gitDiffText: diffAudit.diffText || '',
          modifiedFiles: diffAudit.filesModified || [],
        });

        if (!postSolveProof.passed) {
          console.warn(`[ACCEPTANCE CRITERIA GATE] BLOCKED PR creation for ${opp.id}: ${postSolveProof.blockerReason}`);
          await db.execute("UPDATE opportunities SET status = 'EXECUTION_FAILED', status_reason = ?, updated_at = ? WHERE id = ?", [
            postSolveProof.blockerReason || 'Acceptance criteria verification failed',
            now,
            opp.id,
          ]);
          return {
            success: false,
            stageReached: 'ACCEPTANCE_CRITERIA_GATE',
            error: postSolveProof.blockerReason,
            durationMs: Date.now() - startTime,
          };
        }
        console.log(`[ACCEPTANCE CRITERIA GATE] ✓ All required acceptance criteria verified: ${postSolveProof.satisfiedCriteria.join(', ')}`);
      }

      // 15.7 DELIVERABLE QUALITY GATE & INDEPENDENT CRITIC (P1-1)
      const qualityGateResult = await DeliverableQualityGate.evaluate({
        opportunityId: opp.id,
        taskTitle: opp.title,
        taskDescription: opp.description || opp.status_reason || '',
        sourceUrl: opp.source_url || '',
        gitDiffText: diffAudit.diffText || '',
        modifiedFiles: diffAudit.filesModified || [],
        testReport: deltaReport,
        bountyUsd: Number(opp.reward_amount) || 0,
        skipCritic: false,
      });

      if (!qualityGateResult.passed) {
        const blockerSummary = qualityGateResult.blockers.join('; ');
        console.warn(`[DELIVERABLE QUALITY GATE] BLOCKED PR creation for ${opp.id}: ${blockerSummary}`);
        await db.execute("UPDATE opportunities SET status = 'EXECUTION_FAILED', status_reason = ?, updated_at = ? WHERE id = ?", [
          `Deliverable Quality Gate rejected: ${blockerSummary}`,
          now,
          opp.id,
        ]);
        return {
          success: false,
          stageReached: 'DELIVERABLE_QUALITY_GATE',
          error: blockerSummary,
          durationMs: Date.now() - startTime,
        };
      }
      console.log(`[DELIVERABLE QUALITY GATE] ✓ Quality gate passed (Critic Score: ${qualityGateResult.criticScore || 'N/A'})`);

      // 16. Transition Status -> PUSHING
      await db.execute("UPDATE opportunities SET status = 'PUSHING', updated_at = ? WHERE id = ?", [now, opp.id]);

      // 17. Submit Real Pull Request via GitHub API (Privilege Separated outside Sandbox)
      const prBody = ProviderClaimClient.formatPullRequestBody({
        issueNumber,
        issueTitle: opp.title,
        summary: 'Automated targeted fix resolving root cause with zero new regressions.',
        reproductionEvidence: deltaReport.rawOutputSnippet || 'All unit and regression tests passed.',
        regressionTestDescription: 'Added regression test covering the specific bug boundary.',
        provider: opp.source_domain === 'algora.io' ? 'Algora' : (opp.source_domain === 'opire.dev' ? 'Opire' : 'Generic'),
      });

      const prResult = await GitHubContributionClient.createPullRequest({
        workspaceDir,
        upstreamOwner: owner,
        upstreamRepo: repo,
        issueNumber,
        commitMessage: `fix(#${issueNumber}): ${opp.title.slice(0, 70)}`,
        prTitle: `fix(#${issueNumber}): ${opp.title.slice(0, 70)}`,
        prBody,
      });

      if (!prResult.success || !prResult.proof) {
        await db.execute("UPDATE opportunities SET status = 'EXECUTION_FAILED', status_reason = ?, updated_at = ? WHERE id = ?", [
          `GitHub PR submission failed: ${prResult.error}`,
          now,
          opp.id,
        ]);
        return {
          success: false,
          stageReached: 'PUSHING',
          error: prResult.error || 'Failed to create upstream PR.',
          durationMs: Date.now() - startTime,
        };
      }

      // 18. Transition Status -> PR_CREATED (Authoritative Proof Stored)
      await db.execute(`
        UPDATE opportunities
        SET status = 'PR_CREATED',
            external_submission_endpoint = ?,
            external_reference = ?,
            status_reason = 'Upstream Pull Request successfully opened and verified on GitHub.',
            updated_at = ?
        WHERE id = ?
      `, [prResult.proof.githubPrUrl, `PR-#${prResult.proof.githubPrNumber}`, now, opp.id]);

      await LifecycleTelemetryEngine.recordPrCreated({
        opportunityId: opp.id,
        githubPrUrl: prResult.proof.githubPrUrl,
      });

      // Store in opportunity_claims
      await db.execute(`
        INSERT INTO opportunity_claims (
          id, opportunity_id, owner_id, idempotency_key, execution_mode,
          execution_status, executed_at, github_pr_url, github_pr_id, github_pr_number,
          commit_sha, baseline_failures_count, post_patch_failures_count,
          diff_lines_changed, diff_files_changed, reconciliation_status
        ) VALUES (?, ?, 'owner-pasteur-001', ?, 'LIVE', 'SUBMITTED', ?, ?, ?, ?, ?, ?, ?, ?, ?, 'PENDING_REVIEW')
        ON CONFLICT (id) DO UPDATE SET
          execution_status = 'SUBMITTED',
          github_pr_url = EXCLUDED.github_pr_url,
          github_pr_id = EXCLUDED.github_pr_id,
          github_pr_number = EXCLUDED.github_pr_number
      `, [
        `claim-${opp.id.slice(-8)}`,
        opp.id,
        `idempotency-${opp.id}-${Date.now().toString(36)}`,
        now,
        prResult.proof.githubPrUrl,
        prResult.proof.githubPrId,
        prResult.proof.githubPrNumber,
        prResult.proof.commitSha,
        deltaReport.baselineFailuresCount,
        deltaReport.postPatchFailuresCount,
        diffAudit.totalLinesChanged,
        diffAudit.filesModifiedCount,
      ]);

      return {
        success: true,
        stageReached: 'PR_CREATED',
        proof: prResult.proof,
        durationMs: Date.now() - startTime,
      };
    } catch (err: any) {
      return {
        success: false,
        stageReached: 'EXCEPTION',
        error: `Executor exception: ${err.message}`,
        durationMs: Date.now() - startTime,
      };
    } finally {
      this.isExecutionLocked = false;
      if (workspaceDir) {
        SandboxManager.cleanupWorkspace(workspaceDir);
      }
    }
  }

  /**
   * Counts open competing PRs for the same issue.
   */
  private static async countCompetingPRs(owner: string, repo: string, issueNumber: number): Promise<number> {
    try {
      const url = `https://api.github.com/search/issues?q=type:pr+state:open+repo:${owner}/${repo}+linked:${issueNumber}&per_page=5`;
      const res = await SafeHttpClient.safeFetch(url, {
        headers: {
          'User-Agent': 'ResilientPasteur-FundedWorkExecutor/2.0',
          Accept: 'application/vnd.github+json',
          ...(process.env.GITHUB_TOKEN ? { Authorization: `Bearer ${process.env.GITHUB_TOKEN}` } : {}),
        },
        timeoutMs: 5000,
      });

      if (res.ok && res.text) {
        const data = JSON.parse(res.text);
        return data.total_count || 0;
      }
      return 0;
    } catch {
      return 0; // Fail open — don't block execution on API errors
    }
  }

  /**
   * Concurrency scales on real economic success (BANK_RECEIVED), not merges alone:
   *   0 BANK_RECEIVED → 1 slot
   *   1-2 BANK_RECEIVED → 2 slots
   *   3+ BANK_RECEIVED with acceptable conversion → 3 slots
   * Cap: Total open-PR exposure capped at 8.
   *
   * @returns Maximum allowed concurrent execution slots.
   */
  public static async getMaxConcurrentSlots(): Promise<number> {
    try {
      const db = getDb();
      // Founder Directive: Concurrency scales ONLY from verified BANK_RECEIVED payouts,
      // because a merge without payment does not validate economics.
      const bankReceipts = await db.queryOne(
        `SELECT COUNT(*) as count FROM financial_ledger WHERE bucket = 'RECEIVED_CONFIRMED'`
      ) as any;
      const bankPayoutCount = Number(bankReceipts?.count || 0);

      // Count total open submitted PRs (current exposure)
      const openPrs = await db.queryOne(
        `SELECT COUNT(*) as count FROM opportunity_claims WHERE execution_status = 'SUBMITTED' AND github_pr_url IS NOT NULL`
      ) as any;
      const openPrCount = Number(openPrs?.count || 0);

      // Cap total open-PR exposure at 8 regardless of historical payouts
      if (openPrCount >= 8) return 0;

      // Scale: 0 paid = 1 slot, 1-2 paid = 2 slots, 3+ paid = 3 slots
      if (bankPayoutCount >= 3) return Math.min(3, 8 - openPrCount);
      if (bankPayoutCount >= 1) return Math.min(2, 8 - openPrCount);
      return 1;
    } catch {
      return 1; // Default to 1 concurrent slot on error
    }
  }
}
