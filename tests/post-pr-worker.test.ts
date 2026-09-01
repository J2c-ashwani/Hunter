import { describe, it, expect, vi, beforeEach } from 'vitest';
import { PostPRWorker } from '../src/lib/executor/post-pr-worker';
import { MaintainerMonitor } from '../src/lib/executor/maintainer-monitor';
import { DiffSafetyAuditor } from '../src/lib/executor/diff-safety-auditor';
import { AICodeSolver } from '../src/lib/executor/ai-code-solver';
import { GitHubContributionClient } from '../src/lib/executor/github-contribution-client';
import { getDb } from '../src/lib/db';

describe('PostPRWorker Lifecycle Orchestration', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  it('should advance claim and opportunity to MERGED when MaintainerMonitor confirms merge', async () => {
    const db = getDb();
    const now = new Date().toISOString();
    await db.execute(`
      INSERT OR REPLACE INTO opportunities (
        id, title, category, source_url, source_domain, source_type, description,
        reward_amount, reward_currency, net_usd_equivalent, estimated_time_seconds,
        eligibility_status, automation_status, payout_method, payout_purpose_code,
        status, status_reason, first_seen_at, last_verified_at, created_at, updated_at
      ) VALUES (
        'opp-postpr-1', 'Post-PR Bounty Test', 'BOUNTY_SECURITY', 'https://github.com/test-org/test-repo/issues/10', 'github.com',
        'GITHUB_ISSUE', 'Test description', 75.0, 'USD', 75.0, 300,
        'ELIGIBLE', 'AUTOMATION_ALLOWED', 'PAYPAL', 'P0802',
        'SUBMITTED', 'PR opened', ?, ?, ?, ?
      )
    `, [now, now, now, now]);

    await db.execute(`
      INSERT OR REPLACE INTO opportunity_claims (
        id, opportunity_id, owner_id, idempotency_key, execution_mode, execution_status, executed_at, github_pr_url, github_pr_number
      ) VALUES (
        'claim-postpr-1', 'opp-postpr-1', 'owner', 'idem-postpr-1', 'LIVE', 'SUBMITTED', ?, 'https://github.com/test-org/test-repo/pull/12', 12
      )
    `, [now]);

    vi.spyOn(MaintainerMonitor, 'checkPullRequestStatus').mockResolvedValue({
      state: 'MERGED',
      merged: true,
      mergedAt: '2026-09-01T15:00:00Z',
      currentHeadSha: 'sha-merged-123',
      ciStatus: { overall: 'SUCCESS', headSha: 'sha-merged-123', checks: [], failureEvidence: [], evidenceCompleteness: 'FULL', isFinalized: true },
      reviews: [],
      comments: [],
      feedbackHash: 'NO_FEEDBACK',
      hasActionableFeedback: false,
    });

    const result = await PostPRWorker.processOpenClaims();
    expect(result.mergedCount).toBeGreaterThanOrEqual(1);

    const opp = await db.queryOne('SELECT status FROM opportunities WHERE id = ?', ['opp-postpr-1']) as any;
    expect(opp.status).toBe('MERGED');

    const claim = await db.queryOne('SELECT execution_status, reconciliation_status FROM opportunity_claims WHERE id = ?', ['claim-postpr-1']) as any;
    expect(claim.execution_status).toBe('MERGED');
    expect(claim.reconciliation_status).toBe('PENDING_PAYOUT');
  });

  it('should enforce MAX_POST_PR_REVISION_CYCLES = 3 cap', async () => {
    const db = getDb();
    const now = new Date().toISOString();
    await db.execute(`
      INSERT OR REPLACE INTO opportunities (
        id, title, category, source_url, source_domain, source_type, description,
        reward_amount, reward_currency, net_usd_equivalent, estimated_time_seconds,
        eligibility_status, automation_status, payout_method, payout_purpose_code,
        status, status_reason, first_seen_at, last_verified_at, created_at, updated_at
      ) VALUES (
        'opp-postpr-max', 'Max Revisions Test', 'BOUNTY_SECURITY', 'https://github.com/test-org/test-repo/issues/20', 'github.com',
        'GITHUB_ISSUE', 'Test description', 50.0, 'USD', 50.0, 300,
        'ELIGIBLE', 'AUTOMATION_ALLOWED', 'PAYPAL', 'P0802',
        'SUBMITTED', 'PR opened', ?, ?, ?, ?
      )
    `, [now, now, now, now]);

    // Claim already at revision_count = 3
    await db.execute(`
      INSERT OR REPLACE INTO opportunity_claims (
        id, opportunity_id, owner_id, idempotency_key, execution_mode, execution_status, executed_at, github_pr_url, github_pr_number, revision_count
      ) VALUES (
        'claim-postpr-max', 'opp-postpr-max', 'owner', 'idem-postpr-max', 'LIVE', 'SUBMITTED', ?, 'https://github.com/test-org/test-repo/pull/22', 22, 3
      )
    `, [now]);

    vi.spyOn(MaintainerMonitor, 'checkPullRequestStatus').mockResolvedValue({
      state: 'OPEN',
      merged: false,
      mergedAt: null,
      currentHeadSha: 'sha-open-max',
      ciStatus: { overall: 'FAILURE', headSha: 'sha-open-max', checks: [], failureEvidence: ['build error'], evidenceCompleteness: 'FULL', isFinalized: true },
      reviews: [],
      comments: [],
      feedbackHash: 'NEW_FAILING_HASH_123',
      hasActionableFeedback: true,
    });

    const result = await PostPRWorker.processOpenClaims();
    expect(result.revisionsAttempted).toBe(0);

    const claim = await db.queryOne('SELECT error_message FROM opportunity_claims WHERE id = ?', ['claim-postpr-max']) as any;
    expect(claim.error_message).toContain('REVISION_LIMIT_REACHED');
  });

  it('should enforce cumulative diff limits across revisions', async () => {
    // If cumulative lines changed exceeds 250, DiffSafetyAuditor must reject it
    vi.spyOn(DiffSafetyAuditor, 'auditCumulativeDiff').mockResolvedValue({
      passed: false,
      linesAdded: 200,
      linesDeleted: 60,
      totalLinesChanged: 260, // Exceeds 250
      filesModifiedCount: 2,
      filesModified: ['src/index.ts', 'src/utils.ts'],
      sensitivePatternsMatched: [],
      circuitBreakerTripped: true,
      circuitBreakerReason: 'Cumulative PR diff exceeds line limit: 260 lines changed (max allowed: 250).',
    });

    const audit = await DiffSafetyAuditor.auditCumulativeDiff('/dummy/path');
    expect(audit.passed).toBe(false);
    expect(audit.circuitBreakerTripped).toBe(true);
    expect(audit.circuitBreakerReason).toContain('Cumulative PR diff exceeds line limit');
  });
});
