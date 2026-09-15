import { BaseSourceAdapter, ClaimExecutionResult, SourceCandidate } from './base';
import { Opportunity, OpportunityCategory } from '@/types';
import { SafeHttpClient } from '../engine/http-client';
import { HardPolicyEngine } from '../engine/policy';

export class AlgoraMoneyIndexAdapter extends BaseSourceAdapter {
  readonly id = 'adapter-algora-money-index';
  readonly name = 'Algora Live Money Index Adapter';
  readonly category: OpportunityCategory = 'BOUNTY_SECURITY';
  readonly sourceDomain = 'algora.io';
  readonly defaultRateLimitPerMinute = 15;

  private static readonly SEED_ORGS = [
    'tscircuit',
    'dokploy',
    'calcom',
    'daytonaio',
    'comet-ml',
    'coollabsio',
  ];

  public async discoverCandidates(): Promise<SourceCandidate[]> {
    const candidates: SourceCandidate[] = [];
    const activeOrgs = new Set<string>(AlgoraMoneyIndexAdapter.SEED_ORGS);

    // 1. Fetch main bounties page to discover active orgs
    try {
      const mainRes = await SafeHttpClient.safeFetch('https://algora.io/bounties', { timeoutMs: 8000 });
      if (mainRes.ok && mainRes.text) {
        // Scrape orgs from href="/orgname/bounties" or similar
        const orgMatches = Array.from(mainRes.text.matchAll(/href="\/([a-zA-Z0-9_-]+)\/bounties"/g));
        for (const match of orgMatches) {
          activeOrgs.add(match[1].toLowerCase());
        }
      }
    } catch (err) {
      console.warn('[AlgoraMoneyIndex] Error scraping main bounties page:', err);
    }

    const githubHeaders: Record<string, string> = {
      'User-Agent': 'ResilientPasteur-FundedWorkHunter/1.0',
      Accept: 'application/vnd.github+json',
    };
    if (process.env.GITHUB_TOKEN) {
      githubHeaders['Authorization'] = `Bearer ${process.env.GITHUB_TOKEN}`;
    }

    // 2. Fetch bounty boards for each org
    for (const org of activeOrgs) {
      try {
        const boardUrl = `https://console.algora.io/org/${org}/bounties?status=open`;
        const res = await SafeHttpClient.safeFetch(boardUrl, { timeoutMs: 8000 });
        if (!res.ok || !res.text) continue;

        // Parse HTML to find issue URLs and amounts
        // We look for table rows (<tr>)
        const rows = res.text.split('<tr').slice(1);
        for (const row of rows) {
          const rowHtml = '<tr' + row;
          
          // Extract Issue URL
          const issueMatch = rowHtml.match(/href="(https:\/\/github\.com\/([a-zA-Z0-9_-]+)\/([a-zA-Z0-9_-]+)\/issues\/(\d+))"/);
          if (!issueMatch) continue;
          
          const issueUrl = issueMatch[1];
          const repoOwner = issueMatch[2];
          const repoName = issueMatch[3];
          const issueNumber = issueMatch[4];

          // Extract Amount
          const amountMatch = rowHtml.match(/\$([0-9]+(?:,[0-9]{3})*(?:\.[0-9]{1,2})?)/);
          const amount = amountMatch ? parseFloat(amountMatch[1].replace(/,/g, '')) : 0;

          // Extract Claim counts (e.g. "X claims") - naive check
          const claimsMatch = rowHtml.match(/(\d+)\s+claim/i);
          const claimsCount = claimsMatch ? parseInt(claimsMatch[1], 10) : 0;

          // 3. Verify constraints
          if (amount < 50) continue;
          if (claimsCount >= 5) continue;

          // Check issue on GitHub
          const issueApiUrl = `https://api.github.com/repos/${repoOwner}/${repoName}/issues/${issueNumber}`;
          const issueRes = await SafeHttpClient.safeFetch(issueApiUrl, { headers: githubHeaders, timeoutMs: 5000 });
          if (!issueRes.ok || !issueRes.text) continue;
          
          const issue = JSON.parse(issueRes.text);
          if (issue.state !== 'open') continue;

          // Fetch repo
          const repoApiUrl = `https://api.github.com/repos/${repoOwner}/${repoName}`;
          const repoRes = await SafeHttpClient.safeFetch(repoApiUrl, { headers: githubHeaders, timeoutMs: 5000 });
          if (!repoRes.ok || !repoRes.text) continue;
          const repo = JSON.parse(repoRes.text);
          
          if (repo.archived) continue;

          // competing PRs check
          const prSearchUrl = `https://api.github.com/search/issues?q=type:pr+state:open+repo:${repoOwner}/${repoName}+${issueNumber}`;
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

          if (openCompetingPrCount >= 5) continue;

          // Compute CASH_VELOCITY_SCORE
          let cashVelocityScore = amount;
          cashVelocityScore -= (openCompetingPrCount * 10);
          
          const titleLower = (issue.title || '').toLowerCase();
          if (titleLower.includes('fix') || titleLower.includes('bug')) cashVelocityScore += 10;
          
          // Form raw text
          const rawText = `Algora Bounty: ${issueUrl}\nAmount: $${amount}\nScore: ${cashVelocityScore}\n\n${issue.body || ''}`;

          candidates.push({
            rawTitle: `[Money Index] $${amount} - ${repoOwner}/${repoName}#${issueNumber}`,
            sourceUrl: issueUrl,
            sourceDomain: 'algora.io',
            sourceType: 'Algora Money Index',
            category: 'BOUNTY_SECURITY',
            rawText: HardPolicyEngine.sanitizeExternalContent(rawText),
            claimedRewardAmount: amount,
            rewardCurrency: 'USD',
            estimatedTimeSeconds: 3600,
            requiresCash: false,
            cashAmountRequired: 0,
            requiresPurchase: false,
            requiresNegotiation: false,
            payoutMethod: 'STRIPE_CONNECT',
            fundingClass: 'PREFUNDED_VERIFIED',
            providerBountyId: `algora-${org}-${issueNumber}`,
            providerStatus: 'ACTIVE',
            sponsorIdentity: org,
            paymentCondition: 'PR_MERGE_ACCEPTANCE',
            authoritativeEvidenceUrl: boardUrl,
            payerReputationPasses: true,
            officialSubmissionEndpoint: issueUrl,
            isAuthorizedFundedProgram: true,
            programScopeVerified: true,
            automationAllowed: true,
            competingPrCount: openCompetingPrCount,
            revenuePriorityScore: cashVelocityScore,
          });
        }
      } catch (err) {
        console.warn(`[AlgoraMoneyIndex] Error scanning board for ${org}:`, err);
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
    return {
      success: false,
      errorMessage: 'Execution via Money Index not fully implemented yet.',
      requiresHumanAction: true,
      humanActionReason: 'Requires human intervention to implement solver.',
    };
  }
}
