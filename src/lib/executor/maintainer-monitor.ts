/**
 * Authoritative Maintainer Review & PR Status Monitor (Factual Read-Only Observer)
 * System: Autonomous Zero-Cash Internet Opportunity Hunter & Cash Capture Agent
 *
 * Responsibilities:
 * 1. Polls Pull Request state (OPEN, MERGED, CLOSED) and head SHA against GitHub REST API.
 * 2. Normalizes CI check-runs and combined commit status (SUCCESS, FAILURE, PENDING, UNKNOWN).
 * 3. Inspects reviews and issue comments filtering strictly for verified maintainer roles (OWNER, MEMBER, COLLABORATOR).
 * 4. Computes deterministic feedback hashes to guarantee idempotent polling.
 * 5. Strictly READ-ONLY — zero writes, zero AI execution, zero git mutations.
 */

import crypto from 'crypto';
import { SafeHttpClient } from '../engine/http-client';
import { HardPolicyEngine } from '../engine/policy';

export interface CheckRunSummary {
  name: string;
  status: string; // 'queued', 'in_progress', 'completed'
  conclusion: string | null; // 'success', 'failure', 'neutral', 'cancelled', 'timed_out', 'action_required'
  summary?: string;
  detailsUrl?: string;
}

export interface CIStatus {
  overall: 'SUCCESS' | 'FAILURE' | 'PENDING' | 'UNKNOWN';
  headSha: string;
  checks: CheckRunSummary[];
  failureEvidence: string[];
  evidenceCompleteness: 'FULL' | 'PARTIAL' | 'STATUS_ONLY';
  isFinalized: boolean; // True when all checks are completed or terminal
}

export interface MaintainerReview {
  id: number;
  user: string;
  state: 'APPROVED' | 'CHANGES_REQUESTED' | 'COMMENTED' | 'DISMISSED';
  authorAssociation: string; // 'OWNER', 'MEMBER', 'COLLABORATOR', 'CONTRIBUTOR', 'FIRST_TIME_CONTRIBUTOR', 'NONE'
  body: string;
  submittedAt: string;
  isPrivilegedMaintainer: boolean; // True if OWNER, MEMBER, or COLLABORATOR
}

export interface MaintainerComment {
  id: number;
  user: string;
  authorAssociation: string;
  body: string;
  createdAt: string;
  isPrivilegedMaintainer: boolean;
}

export interface PrFactualStatus {
  state: 'OPEN' | 'MERGED' | 'CLOSED';
  merged: boolean;
  mergedAt: string | null;
  currentHeadSha: string;
  ciStatus: CIStatus;
  reviews: MaintainerReview[];
  comments: MaintainerComment[];
  feedbackHash: string;
  hasActionableFeedback: boolean;
  actionableReason?: string;
}

export class MaintainerMonitor {
  private static readonly PRIVILEGED_ASSOCIATIONS = new Set(['OWNER', 'MEMBER', 'COLLABORATOR']);

  /**
   * Authoritatively checks the status, CI checks, reviews, and comments of an upstream PR.
   */
  public static async checkPullRequestStatus(
    owner: string,
    repo: string,
    pullNumber: number,
    githubToken?: string
  ): Promise<PrFactualStatus> {
    const token = githubToken || process.env.GITHUB_TOKEN;
    const headers: Record<string, string> = {
      'User-Agent': 'ResilientPasteur-MaintainerMonitor/2.0',
      Accept: 'application/vnd.github+json',
    };
    if (token) {
      headers['Authorization'] = `Bearer ${token}`;
    }

    // 1. Fetch Pull Request base info
    const prUrl = `https://api.github.com/repos/${owner}/${repo}/pulls/${pullNumber}`;
    const prRes = await SafeHttpClient.safeFetch(prUrl, { headers, timeoutMs: 10000 });

    if (!prRes.ok || !prRes.text) {
      return this.createEmptyStatus();
    }

    const prData = JSON.parse(prRes.text);
    const isMerged = Boolean(prData.merged || prData.merged_at);
    const mergedAt = prData.merged_at || null;
    const rawState = (prData.state || 'open').toLowerCase();
    const currentHeadSha = prData.head?.sha || '';

    let state: PrFactualStatus['state'] = 'OPEN';
    if (isMerged) {
      state = 'MERGED';
    } else if (rawState === 'closed') {
      state = 'CLOSED';
    }

    // 2. Fetch CI status for current head SHA
    const ciStatus = currentHeadSha
      ? await this.fetchCIStatus(owner, repo, currentHeadSha, headers)
      : this.createEmptyCIStatus();

    // 3. Fetch Reviews
    const reviews = await this.fetchReviews(owner, repo, pullNumber, headers);

    // 4. Fetch Issue/PR Comments
    const comments = await this.fetchComments(owner, repo, pullNumber, headers);

    // 5. Determine Actionable Feedback & Compute Feedback Hash
    const actionableItems: string[] = [];

    // CI Failure evidence
    if (ciStatus.overall === 'FAILURE') {
      for (const ev of ciStatus.failureEvidence) {
        actionableItems.push(`CI_FAIL:${ev}`);
      }
    }

    // Review Changes Requested
    for (const r of reviews) {
      if (r.isPrivilegedMaintainer && r.state === 'CHANGES_REQUESTED' && r.body) {
        const sanitized = HardPolicyEngine.sanitizeExternalContent(r.body);
        actionableItems.push(`REVIEW_CHANGES_REQUESTED:${r.id}:${sanitized}`);
      }
    }

    // Maintainer comments requesting action
    for (const c of comments) {
      if (c.isPrivilegedMaintainer && c.body) {
        const lower = c.body.toLowerCase();
        // Ignore generic bot noise or trivial greetings
        if (
          lower.includes('fix') ||
          lower.includes('change') ||
          lower.includes('test') ||
          lower.includes('error') ||
          lower.includes('fail') ||
          lower.includes('please') ||
          lower.includes('update') ||
          lower.includes('rebase')
        ) {
          const sanitized = HardPolicyEngine.sanitizeExternalContent(c.body);
          actionableItems.push(`MAINTAINER_COMMENT:${c.id}:${sanitized}`);
        }
      }
    }

    const feedbackRaw = actionableItems.sort().join('\n');
    const feedbackHash = feedbackRaw
      ? crypto.createHash('sha256').update(feedbackRaw).digest('hex')
      : 'NO_FEEDBACK';

    const hasActionableFeedback = state === 'OPEN' && (ciStatus.overall === 'FAILURE' || actionableItems.length > 0);
    const actionableReason = hasActionableFeedback
      ? `Actionable feedback found: CI=${ciStatus.overall}, Reviews=${reviews.filter((r) => r.state === 'CHANGES_REQUESTED').length}, MaintainerComments=${comments.filter((c) => c.isPrivilegedMaintainer).length}`
      : undefined;

    return {
      state,
      merged: isMerged,
      mergedAt,
      currentHeadSha,
      ciStatus,
      reviews,
      comments,
      feedbackHash,
      hasActionableFeedback,
      actionableReason,
    };
  }

  /**
   * Fetches GitHub Check Runs and Commit Statuses for a given commit SHA.
   */
  private static async fetchCIStatus(
    owner: string,
    repo: string,
    headSha: string,
    headers: Record<string, string>
  ): Promise<CIStatus> {
    const checks: CheckRunSummary[] = [];
    const failureEvidence: string[] = [];
    let evidenceCompleteness: CIStatus['evidenceCompleteness'] = 'STATUS_ONLY';

    try {
      // 1. GitHub Check Runs API
      const checkRunsUrl = `https://api.github.com/repos/${owner}/${repo}/commits/${headSha}/check-runs`;
      const checkRunsRes = await SafeHttpClient.safeFetch(checkRunsUrl, { headers, timeoutMs: 8000 });

      if (checkRunsRes.ok && checkRunsRes.text) {
        const data = JSON.parse(checkRunsRes.text);
        const runs = Array.isArray(data.check_runs) ? data.check_runs : [];

        for (const run of runs) {
          const name = run.name || 'check';
          const status = run.status || 'completed';
          const conclusion = run.conclusion || null;
          const summary = run.output?.summary || run.output?.title || '';
          const detailsUrl = run.html_url || run.details_url;

          checks.push({ name, status, conclusion, summary, detailsUrl });

          if (conclusion === 'failure' || conclusion === 'timed_out' || conclusion === 'action_required') {
            const snippet = summary ? `${name}: ${summary}` : `${name} failed`;
            failureEvidence.push(snippet);
            if (summary.length > 50) evidenceCompleteness = 'PARTIAL';
          }
        }
      }

      // 2. Combined Commit Status API (Legacy/Alternative status)
      const statusUrl = `https://api.github.com/repos/${owner}/${repo}/commits/${headSha}/status`;
      const statusRes = await SafeHttpClient.safeFetch(statusUrl, { headers, timeoutMs: 8000 });

      if (statusRes.ok && statusRes.text) {
        const data = JSON.parse(statusRes.text);
        const statuses = Array.isArray(data.statuses) ? data.statuses : [];

        for (const s of statuses) {
          const name = s.context || 'status';
          const state = s.state; // 'pending', 'success', 'failure', 'error'
          const conclusion = state === 'success' ? 'success' : state === 'pending' ? null : 'failure';

          checks.push({
            name,
            status: state === 'pending' ? 'in_progress' : 'completed',
            conclusion,
            summary: s.description || '',
            detailsUrl: s.target_url,
          });

          if (state === 'failure' || state === 'error') {
            failureEvidence.push(`${name}: ${s.description || 'failed'}`);
          }
        }
      }
    } catch {
      // Fail safely to UNKNOWN if network fails
    }

    if (checks.length === 0) {
      return {
        overall: 'UNKNOWN',
        headSha,
        checks: [],
        failureEvidence: [],
        evidenceCompleteness: 'STATUS_ONLY',
        isFinalized: true,
      };
    }

    const hasFailure = checks.some(
      (c) => c.conclusion === 'failure' || c.conclusion === 'timed_out' || c.conclusion === 'action_required'
    );
    const hasPending = checks.some((c) => c.status !== 'completed');
    const allSuccess = checks.every((c) => c.conclusion === 'success' || c.conclusion === 'neutral' || c.conclusion === 'skipped');

    let overall: CIStatus['overall'] = 'PENDING';
    if (hasFailure) {
      overall = 'FAILURE';
    } else if (allSuccess && !hasPending) {
      overall = 'SUCCESS';
    } else if (hasPending) {
      overall = 'PENDING';
    } else {
      overall = 'UNKNOWN';
    }

    return {
      overall,
      headSha,
      checks,
      failureEvidence,
      evidenceCompleteness,
      isFinalized: !hasPending,
    };
  }

  /**
   * Fetches PR Reviews from GitHub REST API.
   */
  private static async fetchReviews(
    owner: string,
    repo: string,
    pullNumber: number,
    headers: Record<string, string>
  ): Promise<MaintainerReview[]> {
    const reviews: MaintainerReview[] = [];
    try {
      const url = `https://api.github.com/repos/${owner}/${repo}/pulls/${pullNumber}/reviews`;
      const res = await SafeHttpClient.safeFetch(url, { headers, timeoutMs: 8000 });
      if (!res.ok || !res.text) return reviews;

      const data = JSON.parse(res.text);
      if (!Array.isArray(data)) return reviews;

      for (const r of data) {
        const user = r.user?.login || 'unknown';
        const state = (r.state || 'COMMENTED').toUpperCase() as MaintainerReview['state'];
        const authorAssociation = (r.author_association || 'NONE').toUpperCase();
        const isPrivilegedMaintainer = this.PRIVILEGED_ASSOCIATIONS.has(authorAssociation);
        const body = r.body || '';

        reviews.push({
          id: r.id || 0,
          user,
          state,
          authorAssociation,
          body,
          submittedAt: r.submitted_at || '',
          isPrivilegedMaintainer,
        });
      }
    } catch {
      // Safe fallback
    }
    return reviews;
  }

  /**
   * Fetches PR issue comments from GitHub REST API.
   */
  private static async fetchComments(
    owner: string,
    repo: string,
    pullNumber: number,
    headers: Record<string, string>
  ): Promise<MaintainerComment[]> {
    const comments: MaintainerComment[] = [];
    try {
      const url = `https://api.github.com/repos/${owner}/${repo}/issues/${pullNumber}/comments`;
      const res = await SafeHttpClient.safeFetch(url, { headers, timeoutMs: 8000 });
      if (!res.ok || !res.text) return comments;

      const data = JSON.parse(res.text);
      if (!Array.isArray(data)) return comments;

      for (const c of data) {
        const user = c.user?.login || 'unknown';
        const authorAssociation = (c.author_association || 'NONE').toUpperCase();
        const isPrivilegedMaintainer = this.PRIVILEGED_ASSOCIATIONS.has(authorAssociation);
        const body = c.body || '';

        comments.push({
          id: c.id || 0,
          user,
          authorAssociation,
          body,
          createdAt: c.created_at || '',
          isPrivilegedMaintainer,
        });
      }
    } catch {
      // Safe fallback
    }
    return comments;
  }

  private static createEmptyStatus(): PrFactualStatus {
    return {
      state: 'OPEN',
      merged: false,
      mergedAt: null,
      currentHeadSha: '',
      ciStatus: this.createEmptyCIStatus(),
      reviews: [],
      comments: [],
      feedbackHash: 'NO_FEEDBACK',
      hasActionableFeedback: false,
    };
  }

  private static createEmptyCIStatus(): CIStatus {
    return {
      overall: 'UNKNOWN',
      headSha: '',
      checks: [],
      failureEvidence: [],
      evidenceCompleteness: 'STATUS_ONLY',
      isFinalized: true,
    };
  }
}
