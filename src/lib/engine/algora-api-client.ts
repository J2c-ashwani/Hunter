/**
 * Official Algora API Client & Structured Financial Verifier
 * System: Autonomous Zero-Cash Internet Opportunity Hunter & Cash Capture Agent
 *
 * Implements P0-1:
 * PRIMARY: Official Algora API / SDK structured bounty query
 * SECONDARY: Structured Board Sensor (DISCOVERY_SIGNAL_ONLY)
 */

import { algora } from '@algora/sdk';
import { SafeHttpClient } from './http-client';

export interface StructuredBountyRecord {
  bountyId: string;
  repoOwner: string;
  repoName: string;
  issueNumber: number;
  issueUrl: string;
  title: string;
  amount: number;
  currency: string;
  status: 'active' | 'inactive' | 'awarded';
  claimCount: number;
  source: 'OFFICIAL_API' | 'STRUCTURED_BOARD_FALLBACK';
}

export class AlgoraApiClient {
  /**
   * Primary structured query: Queries official Algora SDK for an organization's bounties.
   */
  public static async listOrgBounties(
    org: string,
    limit = 50
  ): Promise<StructuredBountyRecord[]> {
    const results: StructuredBountyRecord[] = [];

    // 1. Primary path: Official Algora SDK
    try {
      const response = await algora.bounty.list.query({
        org,
        limit,
        status: 'active',
      });

      if (response && Array.isArray(response.items) && response.items.length > 0) {
        for (const item of response.items) {
          if (!item.task || !item.reward) continue;
          results.push({
            bountyId: item.id,
            repoOwner: item.task.repo_owner,
            repoName: item.task.repo_name,
            issueNumber: item.task.number,
            issueUrl: item.task.url || `https://github.com/${item.task.repo_owner}/${item.task.repo_name}/issues/${item.task.number}`,
            title: item.task.title || '',
            amount: item.reward.amount,
            currency: item.reward.currency || 'USD',
            status: item.status === 'active' ? 'active' : 'inactive',
            claimCount: Array.isArray(item.bids) ? item.bids.length : 0,
            source: 'OFFICIAL_API',
          });
        }
        if (results.length > 0) {
          return results;
        }
      }
    } catch (err: any) {
      // SDK call failed or returned empty; proceed to structured board resolution
    }

    // 2. Secondary fallback path: Structured board data resolution
    return this.scrapeStructuredBoard(org);
  }

  /**
   * Resolves authoritative structured bounty data for a specific GitHub issue.
   */
  public static async resolveBountyForIssue(
    owner: string,
    repo: string,
    issueNumber: number
  ): Promise<StructuredBountyRecord | null> {
    // 1. Try querying org list via primary SDK / board
    const orgBounties = await this.listOrgBounties(owner);
    const match = orgBounties.find(
      (b) =>
        b.repoOwner.toLowerCase() === owner.toLowerCase() &&
        b.repoName.toLowerCase() === repo.toLowerCase() &&
        b.issueNumber === issueNumber
    );
    if (match) return match;

    // 2. If repo name differs from org name (e.g. Dokploy/dokploy vs dokploy), check repo
    if (owner.toLowerCase() !== repo.toLowerCase()) {
      const repoBounties = await this.listOrgBounties(repo);
      const repoMatch = repoBounties.find(
        (b) =>
          b.repoOwner.toLowerCase() === owner.toLowerCase() &&
          b.repoName.toLowerCase() === repo.toLowerCase() &&
          b.issueNumber === issueNumber
      );
      if (repoMatch) return repoMatch;
    }

    return null;
  }

  /**
   * Convenience helper to resolve structured bounty data directly from a full GitHub issue URL.
   */
  public static async resolveBountyByIssueUrl(issueUrl: string): Promise<StructuredBountyRecord | null> {
    const match = issueUrl.match(/github\.com\/([^/]+)\/([^/]+)\/issues\/(\d+)/i);
    if (!match) return null;
    const [, owner, repo, issueNumberStr] = match;
    return this.resolveBountyForIssue(owner, repo, parseInt(issueNumberStr, 10));
  }

  /**
   * Scrapes structured board records without relying on CSS classes like text-emerald-300.
   * Extracts phx-value-id, canonical issue links, and structured monetary tokens.
   */
  private static async scrapeStructuredBoard(org: string): Promise<StructuredBountyRecord[]> {
    const endpoints = [
      `https://algora.io/${org.toLowerCase()}/bounties`,
      `https://algora.io/${org}/bounties`,
    ];

    for (const endpoint of endpoints) {
      try {
        const res = await SafeHttpClient.safeFetch(endpoint, { timeoutMs: 8000 });
        if (!res.ok || !res.text) continue;

        const html = res.text;
        const records: StructuredBountyRecord[] = [];

        // Match all canonical GitHub issue links on Algora's board
        const issueMatches = Array.from(
          html.matchAll(/href="(https:\/\/github\.com\/([a-zA-Z0-9_-]+)\/([a-zA-Z0-9_-]+)\/issues\/(\d+))"/g)
        );

        for (const m of issueMatches) {
          const issueUrl = m[1];
          const repoOwner = m[2];
          const repoName = m[3];
          const issueNumber = parseInt(m[4], 10);
          const idx = m.index || 0;

          // Context window around the issue anchor (500 characters)
          const window = html.slice(Math.max(0, idx - 500), Math.min(html.length, idx + 500));

          // 1. Structured Provider ID from Phoenix LiveView attribute
          const idMatch = window.match(/phx-value-id="([a-zA-Z0-9_-]+)"/);
          const bountyId = idMatch ? idMatch[1] : `algora-${repoOwner}-${repoName}-${issueNumber}`;

          // 2. Monetary amount (pattern: $XX or $X,XXX)
          const amountMatch = window.match(/\$([0-9]+(?:,[0-9]{3})*(?:\.[0-9]{1,2})?)/);
          if (!amountMatch) continue;

          const amount = parseFloat(amountMatch[1].replace(/,/g, ''));
          if (isNaN(amount) || amount <= 0) continue;

          // 3. Status determination: check if awarded / withdrawn
          const lowerWindow = window.toLowerCase();
          let status: 'active' | 'inactive' | 'awarded' = 'active';
          if (lowerWindow.includes('awarded') || lowerWindow.includes('completed')) {
            status = 'awarded';
          } else if (lowerWindow.includes('withdrawn') || lowerWindow.includes('cancelled')) {
            status = 'inactive';
          }

          // 4. Claims count
          const claimsMatch = window.match(/(\d+)\s+claim/i);
          const claimCount = claimsMatch ? parseInt(claimsMatch[1], 10) : 0;

          records.push({
            bountyId,
            repoOwner,
            repoName,
            issueNumber,
            issueUrl,
            title: `${repoName} #${issueNumber}`,
            amount,
            currency: 'USD',
            status,
            claimCount,
            source: 'STRUCTURED_BOARD_FALLBACK',
          });
        }

        if (records.length > 0) {
          return records;
        }
      } catch {
        continue;
      }
    }

    return [];
  }
}
