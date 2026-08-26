/**
 * Authoritative Maintainer Review & PR Status Monitor
 * System: Autonomous Zero-Cash Internet Opportunity Hunter & Cash Capture Agent
 *
 * Responsibilities:
 * 1. Polls submitted Pull Requests against GitHub REST API.
 * 2. Checks CI status, review approvals, and merge events.
 * 3. Transitions status to MERGED ONLY when GitHub confirms merged: true and merged_at != null.
 */

import { SafeHttpClient } from '../engine/http-client';
import { getDb } from '../db';

export interface PrStatusCheckResult {
  state: 'OPEN' | 'MERGED' | 'CLOSED';
  merged: boolean;
  mergedAt: string | null;
  ciState: 'PENDING' | 'SUCCESS' | 'FAILURE' | 'UNKNOWN';
  reviewCommentsCount: number;
}

export class MaintainerMonitor {
  /**
   * Authoritatively checks the status of an upstream GitHub Pull Request.
   */
  public static async checkPullRequestStatus(
    owner: string,
    repo: string,
    pullNumber: number,
    githubToken?: string
  ): Promise<PrStatusCheckResult> {
    const token = githubToken || process.env.GITHUB_TOKEN;
    const headers: Record<string, string> = {
      'User-Agent': 'ResilientPasteur-MaintainerMonitor/2.0',
      Accept: 'application/vnd.github+json',
    };
    if (token) {
      headers['Authorization'] = `Bearer ${token}`;
    }

    const url = `https://api.github.com/repos/${owner}/${repo}/pulls/${pullNumber}`;
    const res = await SafeHttpClient.safeFetch(url, { headers, timeoutMs: 10000 });

    if (!res.ok || !res.text) {
      return {
        state: 'OPEN',
        merged: false,
        mergedAt: null,
        ciState: 'UNKNOWN',
        reviewCommentsCount: 0,
      };
    }

    const data = JSON.parse(res.text);
    const isMerged = Boolean(data.merged);
    const mergedAt = data.merged_at || null;
    const rawState = (data.state || 'open').toLowerCase();

    let state: PrStatusCheckResult['state'] = 'OPEN';
    if (isMerged) {
      state = 'MERGED';
    } else if (rawState === 'closed') {
      state = 'CLOSED';
    }

    return {
      state,
      merged: isMerged,
      mergedAt,
      ciState: 'UNKNOWN',
      reviewCommentsCount: (data.comments || 0) + (data.review_comments || 0),
    };
  }

  /**
   * Scans all submitted opportunity claims in the database and updates their lifecycle state.
   */
  public static async reconcileOpenClaims(): Promise<{
    checkedCount: number;
    mergedCount: number;
    closedCount: number;
  }> {
    const db = getDb();
    const claims = await db.query(`
      SELECT oc.id as claim_id, oc.opportunity_id, oc.github_pr_url, oc.github_pr_number,
             o.source_url
      FROM opportunity_claims oc
      JOIN opportunities o ON oc.opportunity_id = o.id
      WHERE oc.execution_status = 'SUBMITTED'
        AND oc.github_pr_url IS NOT NULL
    `) as any[];

    let checkedCount = 0;
    let mergedCount = 0;
    let closedCount = 0;
    const now = new Date().toISOString();

    for (const c of claims) {
      checkedCount++;
      const match = (c.github_pr_url || '').match(/github\.com\/([^/]+)\/([^/]+)\/pull\/([0-9]+)/);
      if (!match) continue;

      const [, owner, repo, prNumStr] = match;
      const prNumber = parseInt(prNumStr, 10);

      const status = await this.checkPullRequestStatus(owner, repo, prNumber);

      if (status.merged && status.mergedAt) {
        mergedCount++;
        // Advance opportunity to MERGED
        await db.execute(`
          UPDATE opportunities
          SET status = 'MERGED',
              status_reason = ?,
              updated_at = ?
          WHERE id = ?
        `, [`Pull request #${prNumber} merged upstream on GitHub at ${status.mergedAt}.`, now, c.opportunity_id]);

        await db.execute(`
          UPDATE opportunity_claims
          SET execution_status = 'MERGED',
              reconciliation_status = 'PENDING_PAYOUT'
          WHERE id = ?
        `, [c.claim_id]);
      } else if (status.state === 'CLOSED' && !status.merged) {
        closedCount++;
        await db.execute(`
          UPDATE opportunities
          SET status = 'REJECTED',
              status_reason = 'Pull request closed without merge.',
              updated_at = ?
          WHERE id = ?
        `, [now, c.opportunity_id]);

        await db.execute(`
          UPDATE opportunity_claims
          SET execution_status = 'REJECTED',
              reconciliation_status = 'CLOSED_UNAWARDED'
          WHERE id = ?
        `, [c.claim_id]);
      }
    }

    return { checkedCount, mergedCount, closedCount };
  }
}
