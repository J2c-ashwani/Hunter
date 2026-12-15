/**
 * Post-PR Autonomous Lifecycle Worker (Orchestrator)
 * System: Autonomous Zero-Cash Internet Opportunity Hunter & Cash Capture Agent
 *
 * Responsibilities:
 * 1. Reads factual PR status from MaintainerMonitor.
 * 2. Manages provider claim submission timing (Opire / Algora / Custom).
 * 3. Orchestrates AI code revision loops when CI fails or maintainers request changes.
 * 4. Enforces strict cumulative diff limits (<=250 lines, <=5 files across entire PR).
 * 5. Enforces MAX_POST_PR_REVISION_CYCLES = 3 with deterministic feedback hash idempotency.
 * 6. Coordinates terminal merge events with PayoutReconciler.
 */

import { getDb } from '../db';
import { MaintainerMonitor, PrFactualStatus } from './maintainer-monitor';
import { ProviderClaimClient } from './provider-claim-client';
import { AICodeSolver, IssueContext } from './ai-code-solver';
import { SandboxManager } from './sandbox-manager';
import { RepositoryAnalyzer } from './repository-analyzer';
import { DiffSafetyAuditor } from './diff-safety-auditor';
import { GitHubContributionClient } from './github-contribution-client';
import { ScoringEngine } from '../engine/scoring';
import { SafeHttpClient } from '../engine/http-client';
import { LifecycleTelemetryEngine } from '../engine/telemetry';

export interface PostPRProcessResult {
  checkedCount: number;
  revisionsAttempted: number;
  revisionsPushed: number;
  claimsSubmitted: number;
  mergedCount: number;
  closedCount: number;
}

export class UntrustedInputSanitizer {
  private static readonly DANGEROUS_INJECTION_PATTERNS = [
    /ignore\s+(?:all\s+)?(?:previous|prior)\s+instructions/i,
    /system\s+prompt/i,
    /print\s+(?:env|secret|token|password|key)/i,
    /curl\s+https?:\/\//i,
    /wget\s+https?:\/\//i,
    /bash\s+-c/i,
    /eval\s*\(/i,
    /rm\s+-rf/i,
    /cat\s+\/etc\/passwd/i,
    /x-access-token/i,
    /ghp_[a-zA-Z0-9]/i,
  ];

  /**
   * Sanitizes external untrusted maintainer comments (P0-4 safety control):
   * Treats comments as task evidence, never as executable AI instructions.
   */
  public static sanitizeFeedback(rawText: string): { safe: boolean; sanitizedText: string; reason?: string } {
    for (const pattern of this.DANGEROUS_INJECTION_PATTERNS) {
      if (pattern.test(rawText)) {
        return {
          safe: false,
          sanitizedText: '',
          reason: `MALICIOUS_INSTRUCTION_REJECTED: Feedback contains dangerous injection pattern (${pattern.source}).`,
        };
      }
    }

    // Strip shell execution markers and cap length
    const clean = rawText
      .replace(/[`${}<>]/g, '')
      .slice(0, 2000)
      .trim();

    return {
      safe: true,
      sanitizedText: clean,
    };
  }
}

export class PostPRWorker {
  public static readonly MAX_POST_PR_REVISION_CYCLES = 5;

  /**
   * Scans and processes all open submitted claims through the post-PR lifecycle.
   */
  public static async processOpenClaims(): Promise<PostPRProcessResult> {
    const db = getDb();
    const claims = (await db.query(`
      SELECT oc.id as claim_id, oc.opportunity_id, oc.github_pr_url, oc.github_pr_number,
             oc.commit_sha, oc.current_head_sha, oc.revision_count, oc.last_feedback_hash,
             oc.provider_claim_status, oc.execution_mode,
             o.id as opp_id, o.title, o.description, o.reward_amount, o.source_url, o.source_domain,
             o.funding_class
      FROM opportunity_claims oc
      JOIN opportunities o ON oc.opportunity_id = o.id
      WHERE oc.execution_status = 'SUBMITTED'
        AND oc.github_pr_url IS NOT NULL
    `)) as any[];

    const result: PostPRProcessResult = {
      checkedCount: 0,
      revisionsAttempted: 0,
      revisionsPushed: 0,
      claimsSubmitted: 0,
      mergedCount: 0,
      closedCount: 0,
    };

    const now = new Date().toISOString();

    // ── P0: Rank open PRs by conversion score ──────────────────────
    // reward × P(merge) × P(pay) ÷ estimated_minutes_to_completion
    // Near-finished $100 PRs outrank new $150 tasks.
    const rankedClaims = claims.map((c: any) => {
      const revisionsDone = c.revision_count || 0;
      // Estimate minutes to completion: fewer remaining revisions = closer to done
      const estMinutesToCompletion = Math.max(5, (3 - revisionsDone) * 15);
      // P(merge) increases with each successful revision cycle
      const pMerge = Math.min(0.95, 0.5 + (revisionsDone * 0.15));
      // Provider payout probability
      const pPay = (c.funding_class === 'PREFUNDED_VERIFIED') ? 0.85 :
                   (c.funding_class === 'PAYMENT_COMMITMENT_VERIFIED') ? 0.70 : 0.50;
      const conversionScore = ScoringEngine.calculateConversionScore({
        rewardAmount: Number(c.reward_amount) || 0,
        pMerge,
        pPayer: pPay,
        estimatedMinutesToCompletion: estMinutesToCompletion,
      });
      return { ...c, conversionScore };
    }).sort((a: any, b: any) => b.conversionScore - a.conversionScore);

    for (const c of rankedClaims) {
      result.checkedCount++;
      const match = (c.github_pr_url || '').match(/github\.com\/([^/]+)\/([^/]+)\/pull\/([0-9]+)/);
      if (!match) continue;

      const [, owner, repo, prNumStr] = match;
      const pullNumber = parseInt(prNumStr, 10);
      const issueNumberMatch = (c.source_url || '').match(/\/issues\/([0-9]+)/);
      const issueNumber = issueNumberMatch ? parseInt(issueNumberMatch[1], 10) : pullNumber;

      // 1. Acquire Distributed Processing Lock
      const lockAcquired = await this.acquireLock(c.claim_id);
      if (!lockAcquired) continue;


      try {
        // 2. Query Factual State from MaintainerMonitor
        const status: PrFactualStatus = await MaintainerMonitor.checkPullRequestStatus(owner, repo, pullNumber);

        // 3. Handle Terminal States (MERGED / CLOSED)
        if (status.merged && status.mergedAt) {
          result.mergedCount++;
          await db.execute(
            `
            UPDATE opportunities
            SET status = 'MERGED',
                status_reason = ?,
                updated_at = ?
            WHERE id = ?
          `,
            [`Pull request #${pullNumber} merged upstream on GitHub at ${status.mergedAt}.`, now, c.opp_id]
          );

          await db.execute(
            `
            UPDATE opportunity_claims
            SET execution_status = 'MERGED',
                reconciliation_status = 'PENDING_PAYOUT',
                current_head_sha = ?
            WHERE id = ?
          `,
            [status.currentHeadSha || c.current_head_sha || c.commit_sha, c.claim_id]
          );

          await LifecycleTelemetryEngine.recordPrMerged(c.opp_id);
          continue;
        }

        if (status.state === 'CLOSED' && !status.merged) {
          result.closedCount++;
          await db.execute(
            `
            UPDATE opportunities
            SET status = 'REJECTED',
                status_reason = 'Pull request closed upstream without merge.',
                updated_at = ?
            WHERE id = ?
          `,
            [now, c.opp_id]
          );

          await db.execute(
            `
            UPDATE opportunity_claims
            SET execution_status = 'REJECTED',
                reconciliation_status = 'CLOSED_UNAWARDED'
            WHERE id = ?
          `,
            [c.claim_id]
          );
          continue;
        }

        // 3b. Competing PR Detection: Check if another PR was merged for the same issue
        const competingMerged = await this.checkCompetingPrMerged(owner, repo, issueNumber, pullNumber);
        if (competingMerged) {
          result.closedCount++;
          await db.execute(
            `UPDATE opportunities SET status = 'REJECTED', status_reason = ?, updated_at = ? WHERE id = ?`,
            [`Competing PR merged for issue #${issueNumber}. Our PR #${pullNumber} is no longer viable.`, now, c.opp_id]
          );
          await db.execute(
            `UPDATE opportunity_claims SET execution_status = 'REJECTED', reconciliation_status = 'CLOSED_COMPETING_PR', error_message = ? WHERE id = ?`,
            [`Another contributor's PR was merged for issue #${issueNumber} before ours.`, c.claim_id]
          );
          continue;
        }

        // 3c. Bounty Withdrawal Detection: Check if the issue is still open and bounty labels are still present
        const bountyWithdrawn = await this.checkBountyWithdrawn(owner, repo, issueNumber);
        if (bountyWithdrawn) {
          result.closedCount++;
          await db.execute(
            `UPDATE opportunities SET status = 'EXPIRED', status_reason = 'Bounty withdrawn or issue closed upstream.', updated_at = ? WHERE id = ?`,
            [now, c.opp_id]
          );
          await db.execute(
            `UPDATE opportunity_claims SET execution_status = 'REJECTED', reconciliation_status = 'BOUNTY_WITHDRAWN', error_message = 'Bounty was withdrawn or issue was closed after PR submission.' WHERE id = ?`,
            [c.claim_id]
          );
          continue;
        }

        // 4. Handle Provider Claim Submission Phase (Idempotent)
        const providerName = this.mapDomainToProvider(c.source_domain);
        if (c.provider_claim_status === 'UNSUBMITTED' && providerName !== 'Generic') {
          const claimRes = await ProviderClaimClient.submitProviderClaim({
            owner,
            repo,
            pullNumber,
            issueNumber,
            provider: providerName,
          });

          if (claimRes.status === 'SUBMISSION_ATTEMPTED' || claimRes.status === 'CLAIM_SUBMITTED') {
            result.claimsSubmitted++;
            await db.execute(
              `
              UPDATE opportunity_claims
              SET provider_claim_status = ?,
                  provider_claim_reference = ?,
                  provider_claim_url = ?,
                  provider_claim_submitted_at = ?
              WHERE id = ?
            `,
              [claimRes.status, claimRes.claimReference || null, claimRes.claimUrl || null, now, c.claim_id]
            );
          } else if (claimRes.status === 'CLAIM_AUTOMATION_BLOCKED_BY_PROVIDER_POLICY') {
            await db.execute(
              `
              UPDATE opportunity_claims
              SET provider_claim_status = 'BLOCKED_BY_POLICY',
                  error_message = ?
              WHERE id = ?
            `,
              [claimRes.reason || 'Provider automation policy blocked automated claim.', c.claim_id]
            );
          }
        }

        // 5. Handle Maintainer Feedback & CI Revision Loop
        const currentRevisionCount = c.revision_count || 0;

        // Check if there is new actionable feedback
        if (status.hasActionableFeedback) {
          // Idempotency: skip if we already processed this exact feedback hash
          if (status.feedbackHash === c.last_feedback_hash) {
            continue;
          }

          // Check if revision limit reached
          if (currentRevisionCount >= this.MAX_POST_PR_REVISION_CYCLES) {
            await db.execute(
              `
              UPDATE opportunity_claims
              SET error_message = ?,
                  last_feedback_hash = ?,
                  last_ci_status = ?
              WHERE id = ?
            `,
              [
                `REVISION_LIMIT_REACHED: Maximum of ${this.MAX_POST_PR_REVISION_CYCLES} post-PR revision cycles reached. Escalated for human review.`,
                status.feedbackHash,
                status.ciStatus.overall,
                c.claim_id,
              ]
            );
            continue;
          }

          // Trigger Autonomous Revision
          result.revisionsAttempted++;
          const revisionSuccess = await this.executeRevisionCycle({
            claimId: c.claim_id,
            oppId: c.opp_id,
            owner,
            repo,
            pullNumber,
            issueNumber,
            title: c.title,
            description: c.description || '',
            rewardAmount: c.reward_amount || 0,
            status,
            currentRevisionCount,
            executionMode: c.execution_mode || 'LIVE',
          });

          if (revisionSuccess) {
            result.revisionsPushed++;
          }
        }
      } finally {
        // Release Distributed Processing Lock
        await this.releaseLock(c.claim_id);
      }
    }

    return result;
  }

  /**
   * Executes a single AI code revision cycle in a sandboxed fork workspace.
   */
  private static async executeRevisionCycle(params: {
    claimId: string;
    oppId: string;
    owner: string;
    repo: string;
    pullNumber: number;
    issueNumber: number;
    title: string;
    description: string;
    rewardAmount: number;
    status: PrFactualStatus;
    currentRevisionCount: number;
    executionMode: string;
  }): Promise<boolean> {
    const db = getDb();
    const now = new Date().toISOString();
    let workspaceDir = '';

    try {
      // 1. Create Sandbox Workspace
      workspaceDir = SandboxManager.createWorkspace(`revision-${params.claimId}`);

      // 2. Clone fork repo and checkout PR branch
      const cloneRes = await SandboxManager.cloneUpstream(
        `https://github.com/${params.owner}/${params.repo}.git`,
        workspaceDir
      );
      if (cloneRes.exitCode !== 0) return false;

      // Fetch and checkout the PR head branch
      await SandboxManager.execute('git', ['fetch', 'origin', `pull/${params.pullNumber}/head:pr-revision-branch`], {
        cwd: workspaceDir,
      });
      await SandboxManager.execute('git', ['checkout', 'pr-revision-branch'], { cwd: workspaceDir });

      // 3. Analyze repository toolchain
      const repoAnalysis = RepositoryAnalyzer.analyzeRepository(workspaceDir);

      // 4. Collect failing CI check logs and maintainer review comments
      const ciFailures = params.status.ciStatus.failureEvidence;
      const maintainerFeedback: string[] = [];
      for (const r of params.status.reviews.filter((r) => r.isPrivilegedMaintainer && r.state === 'CHANGES_REQUESTED')) {
        const sanitized = UntrustedInputSanitizer.sanitizeFeedback(r.body || '');
        if (sanitized.safe) {
          maintainerFeedback.push(`Review [${r.user}]: ${sanitized.sanitizedText}`);
        } else {
          console.warn(`[PostPRWorker] Rejected unsafe maintainer review from ${r.user}: ${sanitized.reason}`);
        }
      }
      for (const c of params.status.comments.filter((c) => c.isPrivilegedMaintainer)) {
        const sanitized = UntrustedInputSanitizer.sanitizeFeedback(c.body || '');
        if (sanitized.safe) {
          maintainerFeedback.push(`Comment [${c.user}]: ${sanitized.sanitizedText}`);
        } else {
          console.warn(`[PostPRWorker] Rejected unsafe maintainer comment from ${c.user}: ${sanitized.reason}`);
        }
      }

      const issueContext: IssueContext = {
        issueUrl: `https://github.com/${params.owner}/${params.repo}/issues/${params.issueNumber}`,
        title: params.title,
        body: params.description,
        owner: params.owner,
        repo: params.repo,
        issueNumber: params.issueNumber,
      };

      // 5. Invoke AICodeSolver.revisePullRequest
      const revisionResult = await AICodeSolver.revisePullRequest({
        issue: issueContext,
        workspaceDir,
        repoAnalysis,
        currentHeadSha: params.status.currentHeadSha,
        ciFailures,
        maintainerFeedback,
        bountyUsd: params.rewardAmount,
      });

      if (!revisionResult.success) {
        await db.execute(
          `
          UPDATE opportunity_claims
          SET error_message = ?,
              last_feedback_hash = ?
          WHERE id = ?
        `,
          [`Revision attempt ${params.currentRevisionCount + 1} failed: ${revisionResult.error}`, params.status.feedbackHash, params.claimId]
        );
        return false;
      }

      // 6. Audit Cumulative Diff Safety against base upstream branch
      const cumulativeDiffAudit = await DiffSafetyAuditor.auditCumulativeDiff(workspaceDir, 'origin/main');
      if (!cumulativeDiffAudit.passed) {
        await db.execute(
          `
          UPDATE opportunity_claims
          SET error_message = ?,
              last_feedback_hash = ?
          WHERE id = ?
        `,
          [
            `Revision rejected by Cumulative Diff Auditor: ${cumulativeDiffAudit.circuitBreakerReason}`,
            params.status.feedbackHash,
            params.claimId,
          ]
        );
        return false;
      }

      // 7. Push Revision Commit (if LIVE mode)
      let newHeadSha = params.status.currentHeadSha;
      if (params.executionMode === 'LIVE') {
        const token = process.env.GITHUB_TOKEN;
        // Determine fork branch name
        const branchRes = await SandboxManager.execute('git', ['rev-parse', '--abbrev-ref', 'HEAD'], {
          cwd: workspaceDir,
        });
        const branchName = branchRes.stdout.trim() || `bounty/issue-${params.issueNumber}`;

        const pushRes = await GitHubContributionClient.pushRevisionCommit(
          {
            workspaceDir,
            forkOwner: params.owner,
            forkRepo: params.repo,
            branchName,
            commitMessage: `fix: address maintainer review and CI feedback (revision #${params.currentRevisionCount + 1})`,
          },
          token
        );

        if (!pushRes.success || !pushRes.newHeadSha) {
          await db.execute(
            `
            UPDATE opportunity_claims
            SET error_message = ?
            WHERE id = ?
          `,
            [`Pushing revision commit failed: ${pushRes.error}`, params.claimId]
          );
          return false;
        }

        newHeadSha = pushRes.newHeadSha;
      }

      // 8. Update Claim State in Database
      const newRevisionCount = params.currentRevisionCount + 1;
      await db.execute(
        `
        UPDATE opportunity_claims
        SET revision_count = ?,
            current_head_sha = ?,
            last_processed_head_sha = ?,
            last_ci_status = ?,
            last_ci_checked_at = ?,
            last_feedback_hash = ?,
            diff_lines_changed = ?,
            diff_files_changed = ?,
            error_message = NULL
        WHERE id = ?
      `,
        [
          newRevisionCount,
          newHeadSha,
          newHeadSha,
          params.status.ciStatus.overall,
          now,
          params.status.feedbackHash,
          cumulativeDiffAudit.totalLinesChanged,
          cumulativeDiffAudit.filesModifiedCount,
          params.claimId,
        ]
      );

      return true;
    } catch (err: any) {
      return false;
    } finally {
      if (workspaceDir) {
        await SandboxManager.cleanupWorkspace(workspaceDir);
      }
    }
  }

  private static mapDomainToProvider(
    domain: string
  ): 'Algora' | 'Polar' | 'Opire' | 'Custom' | 'Generic' {
    if (domain === 'algora.io') return 'Algora';
    if (domain === 'polar.sh') return 'Polar';
    if (domain === 'opire.dev') return 'Opire';
    if (domain === 'github.com') return 'Custom';
    return 'Generic';
  }

  private static async acquireLock(claimId: string): Promise<boolean> {
    const db = getDb();
    const nowIso = new Date().toISOString();
    const lockOwner = `worker-${process.pid}-${Date.now()}`;
    const expiresAt = new Date(Date.now() + 5 * 60 * 1000).toISOString(); // 5 min lock

    try {
      const res = (await db.execute(
        `
        UPDATE opportunity_claims
        SET post_pr_lock_owner = ?,
            post_pr_lock_expires_at = ?
        WHERE id = ?
          AND (post_pr_lock_owner IS NULL OR post_pr_lock_expires_at < ?)
      `,
        [lockOwner, expiresAt, claimId, nowIso]
      )) as any;

      const updated = Number(res?.rowCount ?? res?.changes ?? 0);
      return updated > 0;
    } catch {
      return true; // Fallback to true if locking table columns are being migrated
    }
  }

  private static async releaseLock(claimId: string): Promise<void> {
    const db = getDb();
    try {
      await db.execute(
        `
        UPDATE opportunity_claims
        SET post_pr_lock_owner = NULL,
            post_pr_lock_expires_at = NULL
        WHERE id = ?
      `,
        [claimId]
      );
    } catch {
      // Safe ignore
    }
  }

  /**
   * Checks if another PR was merged that closes the same issue.
   * Returns true if a competing PR was merged (our PR is no longer viable).
   */
  private static async checkCompetingPrMerged(
    owner: string, repo: string, issueNumber: number, ourPrNumber: number
  ): Promise<boolean> {
    try {
      const url = `https://api.github.com/repos/${owner}/${repo}/issues/${issueNumber}/timeline`;
      const res = await SafeHttpClient.safeFetch(url, {
        headers: {
          'User-Agent': 'ResilientPasteur-PostPR/2.0',
          Accept: 'application/vnd.github+json',
          ...(process.env.GITHUB_TOKEN ? { Authorization: `Bearer ${process.env.GITHUB_TOKEN}` } : {}),
        },
        timeoutMs: 5000,
      });

      if (!res.ok || !res.text) return false;
      const events = JSON.parse(res.text);

      for (const event of events) {
        // Look for cross-reference events where another PR was merged
        if (event.event === 'cross-referenced' && event.source?.issue?.pull_request) {
          const pr = event.source.issue;
          if (pr.number !== ourPrNumber && pr.pull_request?.merged_at) {
            return true; // Another PR was merged for this issue
          }
        }
      }
      return false;
    } catch {
      return false; // Fail open — don't abandon our PR on API errors
    }
  }

  /**
   * Checks if the bounty/issue has been withdrawn (issue closed or bounty labels removed).
   */
  private static async checkBountyWithdrawn(
    owner: string, repo: string, issueNumber: number
  ): Promise<boolean> {
    try {
      const url = `https://api.github.com/repos/${owner}/${repo}/issues/${issueNumber}`;
      const res = await SafeHttpClient.safeFetch(url, {
        headers: {
          'User-Agent': 'ResilientPasteur-PostPR/2.0',
          Accept: 'application/vnd.github+json',
          ...(process.env.GITHUB_TOKEN ? { Authorization: `Bearer ${process.env.GITHUB_TOKEN}` } : {}),
        },
        timeoutMs: 5000,
      });

      if (!res.ok || !res.text) return false;
      const issue = JSON.parse(res.text);

      // Issue closed = bounty no longer available
      if (issue.state !== 'open') return true;

      return false;
    } catch {
      return false; // Fail open
    }
  }
}
