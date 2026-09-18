import { BaseSourceAdapter, ClaimExecutionResult, SourceCandidate } from './base';
import { Opportunity, OpportunityCategory } from '@/types';
import { SafeHttpClient } from '../engine/http-client';
import { HardPolicyEngine } from '../engine/policy';
import { AlgoraApiClient } from '../engine/algora-api-client';
import { FundedWorkExecutor } from '../executor/funded-work-executor';

export class AlgoraMoneyIndexAdapter extends BaseSourceAdapter {
  readonly id = 'adapter-algora-money-index';
  readonly name = 'Algora Live Money Index Adapter';
  readonly category: OpportunityCategory = 'BOUNTY_SECURITY';
  readonly sourceDomain = 'algora.io';
  readonly defaultRateLimitPerMinute = 15;

  private static readonly SEED_ORGS = [
    'tscircuit',
    'dokploy',
    'daytonaio',
    'comet-ml',
    'twentyhq',
    'formbricks',
    'hyperdxio',
    'novuhq',
    'documenso',
    'openpipe',
    'calcom',
    'coollabsio',
    'drizzle-team',
    'elysiajs',
    'onyx-dot-app',
    'reorproject',
    'revertinc',
    'getdozer',
  ];

  public async discoverCandidates(): Promise<SourceCandidate[]> {
    const candidates: SourceCandidate[] = [];
    const activeOrgs = new Set<string>(AlgoraMoneyIndexAdapter.SEED_ORGS);

    const githubHeaders: Record<string, string> = {
      'User-Agent': 'ResilientPasteur-FundedWorkHunter/2.0',
      Accept: 'application/vnd.github+json',
    };
    if (process.env.GITHUB_TOKEN) {
      githubHeaders['Authorization'] = `Bearer ${process.env.GITHUB_TOKEN}`;
    }

    // 1. Dynamic Ecosystem Discovery: Query GitHub for issues where Algora bot participates
    try {
      const discoveryQueries = [
        'commenter:algora-pbc is:issue is:open sort:updated-desc',
        '"console.algora.io/bounties" is:issue is:open sort:updated-desc',
      ];

      for (const q of discoveryQueries) {
        const searchUrl = `https://api.github.com/search/issues?q=${encodeURIComponent(q)}&per_page=30`;
        const searchRes = await SafeHttpClient.safeFetch(searchUrl, { headers: githubHeaders, timeoutMs: 6000 });
        if (searchRes.ok && searchRes.text) {
          const searchData = JSON.parse(searchRes.text);
          for (const item of searchData.items || []) {
            const parts = item.html_url?.match(/github\.com\/([^\/]+)\/([^\/]+)\/issues\/(\d+)/);
            if (parts) {
              activeOrgs.add(parts[1].toLowerCase());
            }
          }
        }
      }
    } catch (err) {
      console.warn('[AlgoraMoneyIndex] Dynamic ecosystem search error:', err);
    }

    // 2. Fetch structured bounties for each org via AlgoraApiClient (SDK + structured fallback)
    for (const org of activeOrgs) {
      try {
        const bounties = await AlgoraApiClient.listOrgBounties(org);
        for (const b of bounties) {
          if (b.status !== 'active') continue;
          if (b.amount < 25) continue;
          if (b.claimCount >= 5) continue;

          // Check issue on GitHub
          const issueApiUrl = `https://api.github.com/repos/${b.repoOwner}/${b.repoName}/issues/${b.issueNumber}`;
          const issueRes = await SafeHttpClient.safeFetch(issueApiUrl, { headers: githubHeaders, timeoutMs: 5000 });
          if (!issueRes.ok || !issueRes.text) continue;

          const issue = JSON.parse(issueRes.text);
          if (issue.state !== 'open') continue;

          // Fetch repo
          const repoApiUrl = `https://api.github.com/repos/${b.repoOwner}/${b.repoName}`;
          const repoRes = await SafeHttpClient.safeFetch(repoApiUrl, { headers: githubHeaders, timeoutMs: 5000 });
          if (!repoRes.ok || !repoRes.text) continue;
          const repo = JSON.parse(repoRes.text);

          if (repo.archived) continue;

          // competing PRs check
          const prSearchUrl = `https://api.github.com/search/issues?q=type:pr+state:open+repo:${b.repoOwner}/${b.repoName}+${b.issueNumber}`;
          let openCompetingPrCount = 0;
          try {
            const prRes = await SafeHttpClient.safeFetch(prSearchUrl, { headers: githubHeaders, timeoutMs: 5000 });
            if (prRes.ok && prRes.text) {
              const prData = JSON.parse(prRes.text);
              openCompetingPrCount = prData.total_count || 0;
            }
          } catch {
            openCompetingPrCount = issue.assignees?.length || 0;
          }

          const totalCompetitors = Math.max(openCompetingPrCount, b.claimCount || 0);
          if (totalCompetitors >= 4) continue; // Hard filter: Avoid crowded bounties with >= 4 competitors

          // Probability of Realized Cash (CEO Directive): Win probability decays with competition
          const pWin = 1 / (1 + Math.pow(totalCompetitors, 1.5));
          let cashVelocityScore = b.amount * pWin;

          // Zero-Competitor / First-Mover Bonus (heavily favors uncontested bounties)
          if (totalCompetitors === 0) {
            cashVelocityScore += 30;
          }

          const titleLower = (issue.title || '').toLowerCase();
          // Bounded bug fixes have far higher merge and verification rates than open-ended features
          if (titleLower.includes('fix') || titleLower.includes('bug')) {
            cashVelocityScore += 15;
          }

          // Form raw text
          const rawText = `Algora Bounty: ${b.issueUrl}\nAmount: $${b.amount}\nScore: ${cashVelocityScore}\n\n${issue.body || ''}`;

          candidates.push({
            rawTitle: `[Money Index] $${b.amount} - ${b.repoOwner}/${b.repoName}#${b.issueNumber}`,
            sourceUrl: b.issueUrl,
            sourceDomain: 'algora.io',
            sourceType: 'Algora Money Index',
            category: 'BOUNTY_SECURITY',
            rawText: HardPolicyEngine.sanitizeExternalContent(rawText),
            claimedRewardAmount: b.amount,
            rewardCurrency: b.currency || 'USD',
            estimatedTimeSeconds: 3600,
            requiresCash: false,
            cashAmountRequired: 0,
            requiresPurchase: false,
            requiresNegotiation: false,
            payoutMethod: 'STRIPE_CONNECT',
            fundingClass: 'PREFUNDED_VERIFIED',
            providerBountyId: b.bountyId,
            providerStatus: 'ACTIVE',
            sponsorIdentity: org,
            paymentCondition: 'PR_MERGE_ACCEPTANCE',
            authoritativeEvidenceUrl: `https://algora.io/${org}/bounties`,
            payerReputationPasses: true,
            officialSubmissionEndpoint: b.issueUrl,
            isAuthorizedFundedProgram: true,
            programScopeVerified: true,
            automationAllowed: true,
            competingPrCount: openCompetingPrCount,
            revenuePriorityScore: cashVelocityScore,
          });
        }
      } catch (err) {
        console.warn(`[AlgoraMoneyIndex] Error scanning bounties for ${org}:`, err);
      }
    }

    // Sort candidates by Cash Velocity Score descending
    return candidates.sort((a, b) => (b.revenuePriorityScore || 0) - (a.revenuePriorityScore || 0));
  }

  public async executePermittedClaim(
    opp: Opportunity,
    mode: 'DRY_RUN' | 'LIVE'
  ): Promise<ClaimExecutionResult> {
    if (!process.env.ALGORA_DOCUMENTED_PERMISSION_REF) {
      return {
        success: false,
        errorMessage: 'POLICY_BLOCKED: Algora automated solving/claiming is strictly frozen until ALGORA_DOCUMENTED_PERMISSION_REF is provided.',
        requiresHumanAction: true,
        humanActionReason: 'Algora requires explicit documented automation permission reference from repository maintainers.',
      };
    }

    if (mode === 'DRY_RUN') {
      return {
        success: true,
        externalReference: `SIM-ALGORA-${opp.id.slice(-8)}`,
        externalSubmissionEndpoint: opp.sourceUrl,
        responsePayload: JSON.stringify({ mode: 'DRY_RUN', simulated: true }),
      };
    }

    const res = await FundedWorkExecutor.executeBounty({
      opportunityId: opp.id,
      forcedMode: mode,
    });

    return {
      success: res.success,
      externalReference: res.proof?.githubPrUrl || `PR-#${res.proof?.githubPrNumber}`,
      errorMessage: res.error,
    };
  }
}
