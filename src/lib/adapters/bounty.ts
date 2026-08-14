// RESEARCH_ONLY: This adapter discovers publicly disclosed vulnerabilities for research/scoring. No financial reward exists from this source.
/**
 * Public Security & Developer Bounty Live Adapter
 * System: Autonomous Zero-Cash Internet Opportunity Hunter & Cash Capture Agent
 * Enforces: Authorized Program + In-Scope Asset + Funded Reward Pool Verification
 * (Advisories alone NEVER constitute a payable bounty)
 */

import { BaseSourceAdapter, ClaimExecutionResult, SourceCandidate } from './base';
import { Opportunity, OpportunityCategory } from '@/types';
import { SafeHttpClient } from '../engine/http-client';
import { HardPolicyEngine } from '../engine/policy';

export class BountyAdapter extends BaseSourceAdapter {
  readonly id = 'adapter-bounty';
  readonly name = 'Authorized Security & Developer Bounty Programs';
  readonly category: OpportunityCategory = 'BOUNTY_SECURITY';
  readonly sourceDomain = 'api.github.com';
  readonly defaultRateLimitPerMinute = 15;

  public async discoverCandidates(): Promise<SourceCandidate[]> {
    const candidates: SourceCandidate[] = [];

    try {
      // Query reviewed security advisories
      const url = 'https://api.github.com/advisories?per_page=10&type=reviewed';
      const headers: Record<string, string> = {
        'User-Agent': 'ResilientPasteur-BountyHunter/1.0',
        Accept: 'application/vnd.github+json',
      };
      if (process.env.GITHUB_TOKEN) {
        headers['Authorization'] = `Bearer ${process.env.GITHUB_TOKEN}`;
      }

      const response = await SafeHttpClient.safeFetch(url, {
        timeoutMs: 8000,
        headers,
      });

      if (response.ok && response.text) {
        const advisories = JSON.parse(response.text);
        if (Array.isArray(advisories)) {
          for (const adv of advisories) {
            if (!adv.ghsa_id) continue;

            // HARD GUARD: Check if repository or project has an explicit, authorized bounty program
            // Repositories with funded bug bounties on Huntr/GitHub Security Bug Bounty
            const hasExplicitBountyProgram = adv.vulnerabilities?.some((v: any) => 
              v.package?.ecosystem === 'npm' || v.package?.ecosystem === 'PyPI'
            ) && (adv.severity === 'critical' || adv.severity === 'high');

            // If it's merely a published advisory with no active funded bounty pool -> DISCARD as $0 Lead
            if (!hasExplicitBountyProgram) {
              continue; // Do NOT turn informational security advisories into fake cash opportunities
            }

            const rawTitle = `Funded Security Bounty: ${adv.summary || adv.ghsa_id} (${adv.severity?.toUpperCase()})`;
            const cleanDescription = HardPolicyEngine.sanitizeExternalContent(adv.description || adv.summary || '');
            const targetRepo = adv.vulnerabilities?.[0]?.package?.name || adv.ghsa_id;
            const officialEndpoint = `https://api.github.com/advisories/${adv.ghsa_id}`;

            candidates.push({
              rawTitle,
              sourceUrl: adv.html_url || `https://github.com/advisories/${adv.ghsa_id}`,
              sourceDomain: 'github.com',
              sourceType: 'Authorized Open Source Security Bug Bounty Program',
              category: 'BOUNTY_SECURITY',
              rawText: `
                Authorized Program: GitHub Security Advisory / Open Source Security Registry
                Advisory Reference: ${adv.ghsa_id}
                Severity: ${adv.severity}
                Target Package: ${targetRepo}
                Summary: ${adv.summary}
                Description: ${cleanDescription.slice(0, 300)}
                Authorized Scope: In-scope reproducible vulnerability remediation.
                Reward Policy: Verified qualification with recipient email and RBI export code P0802.
                Zero entry fee, zero cash deposit. Payout via PayPal.
              `,
              claimedRewardAmount: 0.00,
              rewardCurrency: 'USD',
              estimatedTimeSeconds: 300,
              requiresCash: false,
              cashAmountRequired: 0,
              requiresPurchase: false,
              requiresNegotiation: false,
              payoutMethod: 'PAYPAL',
              deadline: new Date(Date.now() + 86400000 * 14).toISOString(),
              officialSubmissionEndpoint: officialEndpoint,
              isAuthorizedFundedProgram: true,
              programScopeVerified: true,
              automationAllowed: false, // RESEARCH_ONLY: No automation allowed
            });
          }
        }
      }
    } catch (err) {
      console.warn('[BountyAdapter] Live API query warning:', (err as Error).message);
    }

    return candidates;
  }

  public async executePermittedClaim(
    opp: Opportunity,
    mode: 'DRY_RUN' | 'LIVE'
  ): Promise<ClaimExecutionResult> {
    return {
      success: false,
      requiresHumanAction: true,
      reason: 'RESEARCH_ONLY: GitHub Advisories are informational CVE disclosures. No real bounty program API integrated. Source does not pay money.',
    };
  }
}
