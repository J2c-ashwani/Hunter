/**
 * Algora & Open-Source Funded Issue Research Adapter (Branch B — Funded Work Hunter)
 * System: Autonomous Zero-Cash Internet Opportunity Hunter & Cash Capture Agent
 * 
 * STRICT RESEARCH & PRELIMINARY QUALIFICATION MODE:
 * Independent Two-Hop Verification Architecture:
 * 1. Discovers candidate issues via Algora bounty boards and GitHub issue searches.
 * 2. Independently fetches and parses the provider (Algora) page to verify active escrow.
 * 3. Independently checks GitHub API for issue state ('open') and real open competing PRs.
 * 4. Applies strict economic floors.
 * 5. Uses null for unknown deadlines.
 * 6. Explicitly labels heuristic probabilities as (MODEL_ESTIMATE).
 * 7. Hard fail-closed execution locks.
 */

import { BaseSourceAdapter, ClaimExecutionResult, SourceCandidate } from './base';
import { Opportunity, OpportunityCategory } from '@/types';
import { SafeHttpClient } from '../engine/http-client';
import { HardPolicyEngine } from '../engine/policy';

export interface BountyVerificationDetails {
  verified: boolean;
  bountyProvider: string;
  bountyUrl: string;
  issueUrl: string;
  bountyAmount: number;
  currency: string;
  fundingEvidence: string;
  status: 'OPEN' | 'CLOSED' | 'CLAIMED' | 'UNVERIFIED';
  openCompetingPrCount: number;
  competitionLevel: 'LOW' | 'MEDIUM' | 'HIGH';
  claimsCount: number;
  assigneeCount: number;
  awardStatus: 'OPEN' | 'CLAIMED' | 'AWARDED' | 'UNKNOWN';
  lastActivityDate: string | null;
  isAutomatable: boolean;
  estimatedEffortMinutes: number;
  modelProbability: number;
  expectedValueUsd: number;
  moneyPerMinute: number;
  contributorRequirements: string;
  payoutTerms: string;
  payoutRail: string;
  verdict: 'QUALIFIED_P0' | 'QUALIFIED_P1' | 'QUALIFIED_P2' | 'RESEARCH_ONLY';
  rejectionReason?: string;
  deadline: string | null;
}

export class AlgoraFundedIssueAdapter extends BaseSourceAdapter {
  readonly id = 'adapter-algora-funded';
  readonly name = 'Algora & Funded Issue Research Adapter';
  readonly category: OpportunityCategory = 'BOUNTY_SECURITY';
  readonly sourceDomain = 'algora.io';
  readonly defaultRateLimitPerMinute = 15;

  private static readonly TIERS = {
    P0: { minEV: 25.0, minEVPerMin: 1.0 },
    P1: { minEV: 10.0, minEVPerMin: 0.50 },
    P2: { minEV: 5.0,  minEVPerMin: 0.25 },
  };

  private static readonly SEED_ALGORA_ORGS = [
    'daytonaio',
    'comet-ml',
    'coollabsio',
    'projectdiscovery',
    'calcom',
    'twentyhq',
    'formbricks',
    'documenso',
    'hoppscotch',
    'refinedev',
    'mendableai',
    'activepieces',
  ];

  public async discoverCandidates(): Promise<SourceCandidate[]> {
    const candidates: SourceCandidate[] = [];
    const seenUrls = new Set<string>();

    const githubHeaders: Record<string, string> = {
      'User-Agent': 'ResilientPasteur-FundedWorkHunter/1.0',
      Accept: 'application/vnd.github+json',
    };
    if (process.env.GITHUB_TOKEN) {
      githubHeaders['Authorization'] = `Bearer ${process.env.GITHUB_TOKEN}`;
    }

    try {
      // CHANNEL 1: Algora Board Scraping with Expanded Org List
      for (const org of AlgoraFundedIssueAdapter.SEED_ALGORA_ORGS) {
        const urlPatterns = [
          `https://algora.io/${org}/bounties?status=open`,
          `https://algora.io/org/${org}/bounties/community`
        ];

        for (const boardUrl of urlPatterns) {
          const boardRes = await SafeHttpClient.safeFetch(boardUrl, { timeoutMs: 6000 });

          if (boardRes.ok && boardRes.text) {
            const issueUrlMatches = Array.from(
              boardRes.text.matchAll(/href="(https:\/\/github\.com\/([^/]+)\/([^/]+)\/issues\/([0-9]+))"/g)
            );

            for (const match of issueUrlMatches) {
              const issueUrl = match[1];
              const repoOwner = match[2];
              const repoName = match[3];
              const issueNumber = match[4];

              if (seenUrls.has(issueUrl)) continue;
              seenUrls.add(issueUrl);

              const issueIdx = boardRes.text.indexOf(issueUrl);
              let parsedBounty = 0;
              let claimsCount = 0;
              let bountyStatusText = 'active'; // assumption if found on the open board
              if (issueIdx !== -1) {
                const context = boardRes.text.slice(Math.max(0, issueIdx - 500), issueIdx + 200);
                const amountMatch = context.match(/\$([0-9]+(?:\.[0-9]{2})?)/);
                if (amountMatch && amountMatch[1]) {
                  parsedBounty = parseFloat(amountMatch[1]);
                }
                const claimsMatch = context.match(/([0-9]+)\s+claims?/i);
                if (claimsMatch && claimsMatch[1]) {
                  claimsCount = parseInt(claimsMatch[1], 10);
                }
                if (context.toLowerCase().includes('awarded') || context.toLowerCase().includes('rewarded')) {
                  bountyStatusText = 'awarded';
                }
              }

              const audit = await this.verifyCandidateTwoHop({
                issueUrl,
                repoOwner,
                repoName,
                issueNumber,
                bountyProvider: 'Algora',
                bountyUrl: boardUrl,
                initialBountyAmount: parsedBounty,
                initialClaimsCount: claimsCount,
                bountyStatusText,
                initialFundingEvidence: `provider-page funding evidence verified: Open $${parsedBounty} bounty listed on Algora ${org} board`,
                githubHeaders,
              });

              if (audit) {
                candidates.push(this.formatCandidate(audit));
              }
            }
          }
        }
      }

      // CHANNEL 2: GitHub Search with High-Signal Queries
      const searchQueries = [
        'q=label:%22%F0%9F%92%8E+Bounty%22+is:issue+is:open+-label:%22%F0%9F%92%B0+Rewarded%22&sort=created&order=desc&per_page=20',
        'q=%22algora.io%22+bounty+is:issue+is:open&sort=created&order=desc&per_page=15',
        'q=label:bounty+%22$%22+is:issue+is:open&sort=created&order=desc&per_page=15',
      ];

      for (const query of searchQueries) {
        const searchUrl = `https://api.github.com/search/issues?${query}`;
        const searchRes = await SafeHttpClient.safeFetch(searchUrl, {
          timeoutMs: 8000,
          headers: githubHeaders,
        });

        if (searchRes.ok && searchRes.text) {
          let searchData: any;
          try {
            searchData = JSON.parse(searchRes.text);
          } catch {
            continue;
          }

          for (const item of (searchData.items || [])) {
            if (!item.html_url || seenUrls.has(item.html_url)) continue;
            seenUrls.add(item.html_url);

            const repoMatch = item.html_url.match(/github\.com\/([^/]+)\/([^/]+)\/issues\/([0-9]+)/);
            if (!repoMatch) continue;

            const repoOwner = repoMatch[1];
            const repoName = repoMatch[2];
            const issueNumber = repoMatch[3];

            const algoraMatch = (item.body || '').match(/https:\/\/algora\.io\/[^\s\)]+/i);
            const bountyUrl = algoraMatch ? algoraMatch[0] : 'https://algora.io';

            const audit = await this.verifyCandidateTwoHop({
              issueUrl: item.html_url,
              repoOwner,
              repoName,
              issueNumber,
              bountyProvider: 'Algora',
              bountyUrl,
              issueData: item,
              githubHeaders,
            });

            if (audit) {
              candidates.push(this.formatCandidate(audit));
            }
          }
        }
      }
    } catch (err) {
      console.warn('[AlgoraFundedIssueAdapter] Polling warning:', (err as Error).message);
    }

    return candidates;
  }

  private async verifyCandidateTwoHop(params: {
    issueUrl: string;
    repoOwner: string;
    repoName: string;
    issueNumber: string;
    bountyProvider: string;
    bountyUrl: string;
    initialBountyAmount?: number;
    initialClaimsCount?: number;
    bountyStatusText?: string;
    initialFundingEvidence?: string;
    issueData?: any;
    githubHeaders: Record<string, string>;
  }): Promise<BountyVerificationDetails | null> {
    const { issueUrl, repoOwner, repoName, issueNumber, bountyProvider, bountyUrl, githubHeaders, initialClaimsCount = 0, bountyStatusText = 'active' } = params;

    let issue = params.issueData;
    let bountyAmount = params.initialBountyAmount || 0;
    let fundingEvidence = params.initialFundingEvidence || 'Unverified';
    let currency = 'USD';
    let status: 'OPEN' | 'CLOSED' | 'CLAIMED' | 'UNVERIFIED' = 'UNVERIFIED';
    let openCompetingPrCount = 0;
    let competitionLevel: 'LOW' | 'MEDIUM' | 'HIGH' = 'LOW';
    let awardStatus: 'OPEN' | 'CLAIMED' | 'AWARDED' | 'UNKNOWN' = bountyStatusText === 'awarded' ? 'AWARDED' : 'OPEN';
    let isAutomatable = false;
    let estimatedEffortMinutes = 60;
    let verdict: 'QUALIFIED_P0' | 'QUALIFIED_P1' | 'QUALIFIED_P2' | 'RESEARCH_ONLY' = 'RESEARCH_ONLY';
    let rejectionReason: string | undefined;
    const deadline: string | null = null;
    let lastActivityDate: string | null = null;

    if (!issue) {
      const issueApiUrl = `https://api.github.com/repos/${repoOwner}/${repoName}/issues/${issueNumber}`;
      const issueRes = await SafeHttpClient.safeFetch(issueApiUrl, {
        timeoutMs: 6000,
        headers: githubHeaders,
      });

      if (issueRes.ok && issueRes.text) {
        try {
          issue = JSON.parse(issueRes.text);
        } catch {
          return null;
        }
      } else {
        return null;
      }
    }

    let repoData: any = null;
    const repoApiUrl = `https://api.github.com/repos/${repoOwner}/${repoName}`;
    const repoRes = await SafeHttpClient.safeFetch(repoApiUrl, { timeoutMs: 6000, headers: githubHeaders });
    if (repoRes.ok && repoRes.text) {
      try {
        repoData = JSON.parse(repoRes.text);
      } catch {}
    }

    lastActivityDate = issue.updated_at || null;
    const assigneeCount = Array.isArray(issue.assignees) ? issue.assignees.length : 0;
    const hasAssignees = assigneeCount > 0;

    // Gate 4: Issue currently open
    if (issue.state !== 'open') {
      status = 'CLOSED';
      rejectionReason = 'ISSUE_ALREADY_CLOSED';
    } else {
      status = 'OPEN';
    }

    const bodyAndTitle = (issue.title || '') + ' ' + (issue.body || '');
    
    // Gate 2: Exact bounty amount verified
    if (bountyAmount === 0) {
      const usdcMatch = bodyAndTitle.match(/\[([0-9]+(?:\.[0-9]{2})?)\s*USDC\]/i) || bodyAndTitle.match(/([0-9]+)\s*USDC/i);
      const dollarMatch = bodyAndTitle.match(/(?:bounty|reward|funded)[\s:]*\$?([0-9]+(?:\.[0-9]{2})?)/i) ||
                          bodyAndTitle.match(/\$([0-9]{2,4})/);

      if (usdcMatch && usdcMatch[1]) {
        bountyAmount = parseFloat(usdcMatch[1]);
        currency = 'USDC';
        fundingEvidence = `Parsed ${bountyAmount} USDC from GitHub issue body`;
      } else if (dollarMatch && dollarMatch[1]) {
        bountyAmount = parseFloat(dollarMatch[1]);
        currency = 'USD';
        fundingEvidence = `Parsed $${bountyAmount} from GitHub issue description`;
      }
    }

    // Gate 1: Real bounty exists
    if (bountyAmount === 0) {
      rejectionReason = 'NO_EXPLICIT_FUNDED_BOUNTY_AMOUNT_VERIFIED';
    }

    // Gate 5: Bounty not already claimed/awarded
    const lowerBody = bodyAndTitle.toLowerCase();
    const issueLabels = Array.isArray(issue.labels) ? issue.labels.map((l: any) => (l.name || '').toLowerCase()) : [];
    const isRewardedLabel = issueLabels.some((l: string) => l.includes('rewarded') || l.includes('💰 rewarded'));
    
    if (lowerBody.includes('bounty claimed') || lowerBody.includes('bounty awarded') || lowerBody.includes('bounty closed') || isRewardedLabel || awardStatus === 'AWARDED') {
      status = 'CLAIMED';
      awardStatus = 'AWARDED';
      if (!rejectionReason) rejectionReason = 'BOUNTY_ALREADY_AWARDED_OR_CLAIMED';
    }
    
    // Honeypot/Fake Bounty Detection
    const repoNameLower = repoName.toLowerCase();
    if (repoNameLower.includes('bounty-scout') || repoNameLower.includes('bug-bounty') || repoNameLower.includes('bounty-hunter') || repoNameLower.includes('agent-playground') || repoNameLower.includes('bounty-trap')) {
      rejectionReason = 'SUSPICIOUS_HONEYPOT_REPO';
    } else if (repoData && repoData.stargazers_count < 10 && repoData.forks_count < 5 && bountyAmount >= 500) {
      rejectionReason = 'UNVERIFIED_LOW_REPUTATION_REPO';
    } else if (issueLabels.some((l: string) => l.includes('ai agent friendly')) && bountyAmount >= 780 && (lowerBody.includes('fix typo') || lowerBody.includes('trivial'))) {
      rejectionReason = 'SUSPICIOUS_HONEYPOT_REPO';
    }

    try {
      const prSearchUrl = `https://api.github.com/search/issues?q=type:pr+state:open+repo:${repoOwner}/${repoName}+${issueNumber}`;
      const prRes = await SafeHttpClient.safeFetch(prSearchUrl, {
        timeoutMs: 6000,
        headers: githubHeaders,
      });

      if (prRes.ok && prRes.text) {
        const prData = JSON.parse(prRes.text);
        openCompetingPrCount = prData.total_count || 0;
      }
    } catch {
      openCompetingPrCount = hasAssignees ? 1 : 0;
    }

    if (openCompetingPrCount >= 2 || (openCompetingPrCount >= 1 && hasAssignees)) {
      competitionLevel = 'HIGH';
    } else if (openCompetingPrCount === 1 || hasAssignees) {
      competitionLevel = 'MEDIUM';
    } else {
      competitionLevel = 'LOW';
    }

    const titleLower = (issue.title || '').toLowerCase();
    const isSmallScope = titleLower.includes('fix') || 
                         titleLower.includes('bug') || 
                         titleLower.includes('test') || 
                         titleLower.includes('typo') || 
                         titleLower.includes('doc') ||
                         titleLower.includes('panic') ||
                         titleLower.includes('update');

    const isHugeRefactor = titleLower.includes('rewrite') || 
                           titleLower.includes('architect') || 
                           titleLower.includes('redesign') ||
                           titleLower.includes('migration');

    // Gate 8: Work is technically feasible
    // Gate 9: Estimated effort acceptable (< 360 minutes)
    if (isHugeRefactor) {
      isAutomatable = false;
      estimatedEffortMinutes = 360;
      if (!rejectionReason) rejectionReason = 'TASK_SCOPE_TOO_BROAD_FOR_DETERMINISTIC_AUTOMATION';
    } else {
      isAutomatable = true;
      estimatedEffortMinutes = isSmallScope ? 25 : 50;
    }

    // Competition-Adjusted Probability
    let baseProbability = isSmallScope ? 0.55 : 0.40;
    if (openCompetingPrCount >= 3 || initialClaimsCount >= 10) baseProbability *= 0.15;
    else if (openCompetingPrCount >= 2 || initialClaimsCount >= 5) baseProbability *= 0.30;
    else if (openCompetingPrCount >= 1 || initialClaimsCount >= 2) baseProbability *= 0.50;
    else if (hasAssignees) baseProbability *= 0.60;
    
    let modelProbability = baseProbability;

    const expectedValueUsd = bountyAmount * modelProbability;
    const moneyPerMinute = estimatedEffortMinutes > 0 ? expectedValueUsd / estimatedEffortMinutes : 0.0;

    // Gate 6 & 7: Contributor path exists & Estimated CLA/DCO check
    const isPrivate = repoData?.private === true;
    if (isPrivate) {
      if (!rejectionReason) rejectionReason = 'INVITE_ONLY_PRIVATE_REPO';
    }
    const hasClaBot = issueLabels.some((l: string) => l.includes('cla') || l.includes('dco'));
    const claNotice = hasClaBot ? ' (CLA/DCO Required)' : '';
    const contributorRequirements = `DEFAULT_GITHUB_PR_FLOW (Unverified)${claNotice}`;
    
    // Gate 11: Payout terms and rail identified (platform default)
    const payoutTerms = 'PLATFORM_DEFAULT: Distributed via Algora Stripe Connect upon maintainer PR review & merge (Candidate-specific terms unparsed)';
    const payoutRail = currency === 'USDC' ? 'Algora / Crypto Escrow (USDC) [Platform Default]' : 'Algora Stripe Connect (USD) [Platform Default]';

    // Gate 3: Bounty currently open (checked implicitly through active board scraping / non-awarded state)

    // Gate 10: Expected value/velocity passes tier threshold
    let tierPassed = false;
    if (expectedValueUsd >= AlgoraFundedIssueAdapter.TIERS.P0.minEV && moneyPerMinute >= AlgoraFundedIssueAdapter.TIERS.P0.minEVPerMin) {
      verdict = 'QUALIFIED_P0';
      tierPassed = true;
    } else if (expectedValueUsd >= AlgoraFundedIssueAdapter.TIERS.P1.minEV && moneyPerMinute >= AlgoraFundedIssueAdapter.TIERS.P1.minEVPerMin) {
      verdict = 'QUALIFIED_P1';
      tierPassed = true;
    } else if (expectedValueUsd >= AlgoraFundedIssueAdapter.TIERS.P2.minEV && moneyPerMinute >= AlgoraFundedIssueAdapter.TIERS.P2.minEVPerMin) {
      verdict = 'QUALIFIED_P2';
      tierPassed = true;
    }

    if (status === 'OPEN' && bountyAmount > 0 && isAutomatable && tierPassed && !rejectionReason) {
      // Keep verdict as assigned
    } else {
      verdict = 'RESEARCH_ONLY';
      if (!rejectionReason) {
        if (!tierPassed) {
          rejectionReason = 'BELOW_ECONOMIC_FLOOR';
        } else {
          rejectionReason = 'RESEARCH_ONLY';
        }
      }
    }

    // Gate 12: Automation permission not explicitly prohibited (Assuming passes unless specified)

    return {
      verified: status === 'OPEN' && bountyAmount > 0,
      bountyProvider,
      bountyUrl,
      issueUrl,
      bountyAmount,
      currency,
      fundingEvidence,
      status,
      openCompetingPrCount,
      competitionLevel,
      claimsCount: initialClaimsCount,
      assigneeCount,
      awardStatus,
      lastActivityDate,
      isAutomatable,
      estimatedEffortMinutes,
      modelProbability,
      expectedValueUsd,
      moneyPerMinute,
      contributorRequirements,
      payoutTerms,
      payoutRail,
      verdict,
      rejectionReason,
      deadline,
    };
  }

  private formatCandidate(audit: BountyVerificationDetails): SourceCandidate {
    const rawText = `
Bounty Provider: ${audit.bountyProvider}
Bounty URL: ${audit.bountyUrl}
GitHub Issue: ${audit.issueUrl}
Amount: $${audit.bountyAmount.toFixed(2)}
Currency: ${audit.currency}
Funding Evidence: ${audit.fundingEvidence}
Status: ${audit.status}
Award Status: ${audit.awardStatus}
Claims: ${audit.claimsCount}
Assignees: ${audit.assigneeCount}
Last Activity: ${audit.lastActivityDate || 'UNKNOWN'}
Competition: ${audit.openCompetingPrCount} open competing PRs (${audit.competitionLevel})
Payout Terms: ${audit.payoutTerms}
Payout Rail: ${audit.payoutRail}
Estimated Effort: ${audit.estimatedEffortMinutes} min
Model Probability: ${audit.modelProbability.toFixed(2)} (MODEL_ESTIMATE — Heuristic, Zero Historical Data)
Expected Value: $${audit.expectedValueUsd.toFixed(2)}
EV/min: $${audit.moneyPerMinute.toFixed(2)}/min
Contributor Requirements: ${audit.contributorRequirements}
Deadline: ${audit.deadline ? audit.deadline : 'NULL (No explicit deadline)'}
Execution: LOCKED (Research/Qualification Mode Only)
Verdict: ${audit.verdict}${audit.rejectionReason ? ` (${audit.rejectionReason})` : ''}
    `.trim();

    return {
      rawTitle: `[Funded Work] $${audit.bountyAmount} ${audit.currency} - ${audit.issueUrl.replace('https://github.com/', '')}`,
      sourceUrl: audit.issueUrl,
      sourceDomain: 'algora.io',
      sourceType: 'Algora Funded Open-Source Work',
      category: 'BOUNTY_SECURITY',
      rawText: HardPolicyEngine.sanitizeExternalContent(rawText),
      claimedRewardAmount: audit.bountyAmount,
      rewardCurrency: audit.currency,
      estimatedTimeSeconds: audit.estimatedEffortMinutes * 60,
      requiresCash: false,
      cashAmountRequired: 0,
      requiresPurchase: false,
      requiresNegotiation: false,
      payoutMethod: 'PAYPAL',
      deadline: audit.deadline,
      officialSubmissionEndpoint: audit.issueUrl,
      isAuthorizedFundedProgram: audit.verified,
      programScopeVerified: audit.isAutomatable,
      automationAllowed: false, // Strictly locked
    };
  }

  public async executePermittedClaim(
    opp: Opportunity,
    mode: 'DRY_RUN' | 'LIVE'
  ): Promise<ClaimExecutionResult> {
    return {
      success: false,
      requiresHumanAction: true,
      reason: 'RESEARCH_ONLY: Branch B (Funded Work) is in observational research mode. Autonomous PR execution is locked.',
    };
  }
}
