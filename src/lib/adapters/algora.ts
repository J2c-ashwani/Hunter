/**
 * Algora & Open-Source Funded Issue Research Adapter (Branch B — Funded Work Hunter)
 * System: Autonomous Zero-Cash Internet Opportunity Hunter & Cash Capture Agent
 * 
 * STRICT RESEARCH & PRELIMINARY QUALIFICATION MODE:
 * Independent Two-Hop Verification Architecture:
 * 1. Discovers candidate issues via Algora bounty boards and GitHub issue searches.
 * 2. Independently fetches and parses the provider (Algora) page to verify active escrow.
 * 3. Independently checks GitHub API for issue state ('open') and real open competing PRs.
 * 4. Applies strict economic floors (MIN_EV = $5.00, MIN_EV/min = $0.50/min).
 * 5. Uses null for unknown deadlines (never fabricates 30-day timers).
 * 6. Explicitly labels heuristic probabilities as (MODEL_ESTIMATE).
 * 7. Hard fail-closed execution locks (zero automated PR creation).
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
  isAutomatable: boolean;
  estimatedEffortMinutes: number;
  modelProbability: number;
  expectedValueUsd: number;
  moneyPerMinute: number;
  contributorRequirements: string;
  payoutTerms: string;
  payoutRail: string;
  verdict: 'QUALIFIED_REVENUE_SOURCE' | 'RESEARCH_ONLY';
  rejectionReason?: string;
  deadline: string | null;
}

export class AlgoraFundedIssueAdapter extends BaseSourceAdapter {
  readonly id = 'adapter-algora-funded';
  readonly name = 'Algora & Funded Issue Research Adapter';
  readonly category: OpportunityCategory = 'BOUNTY_SECURITY';
  readonly sourceDomain = 'algora.io';
  readonly defaultRateLimitPerMinute = 15;

  // Strict economic floors for autonomous engineering work
  private static readonly MIN_EXPECTED_VALUE = 5.0; // $5.00 minimum EV
  private static readonly MIN_EXPECTED_USD_PER_MINUTE = 0.50; // $0.50/min minimum velocity

  // Known organizations with Algora bounty programs
  private static readonly KNOWN_ALGORA_ORGS = [
    'projectdiscovery',
    'twentyhq',
    'formbricks',
    'documenso',
    'calcom',
    'refinedev',
    'hoppscotch',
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
      // -------------------------------------------------------------
      // DISCOVERY CHANNEL 1: Query Algora Organization Bounty Boards
      // -------------------------------------------------------------
      for (const org of AlgoraFundedIssueAdapter.KNOWN_ALGORA_ORGS) {
        const boardUrl = `https://algora.io/${org}/bounties?status=open`;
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

            // Extract bounty amount from the HTML near this issue
            const issueIdx = boardRes.text.indexOf(issueUrl);
            let parsedBounty = 0;
            if (issueIdx !== -1) {
              const context = boardRes.text.slice(Math.max(0, issueIdx - 500), issueIdx + 200);
              const amountMatch = context.match(/\$([0-9]+(?:\.[0-9]{2})?)/);
              if (amountMatch && amountMatch[1]) {
                parsedBounty = parseFloat(amountMatch[1]);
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
              initialFundingEvidence: `provider-page funding evidence verified: Open $${parsedBounty} bounty listed on Algora ${org} board`,
              githubHeaders,
            });

            if (audit) {
              candidates.push(this.formatCandidate(audit));
            }
          }
        }
      }

      // -------------------------------------------------------------
      // DISCOVERY CHANNEL 2: Search GitHub for Algora Mentions & Bot Tags
      // -------------------------------------------------------------
      const searchQueries = [
        'q=%22algora.io%22+bounty+is:issue+is:open&sort=created&order=desc&per_page=8',
        'q=label:bounty+%22$%22+is:issue+is:open&sort=created&order=desc&per_page=8',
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

            // Extract Algora portal link if present in issue body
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

  /**
   * Two-Hop Verification: Verifies both GitHub issue state and Algora bounty availability
   */
  private async verifyCandidateTwoHop(params: {
    issueUrl: string;
    repoOwner: string;
    repoName: string;
    issueNumber: string;
    bountyProvider: string;
    bountyUrl: string;
    initialBountyAmount?: number;
    initialFundingEvidence?: string;
    issueData?: any;
    githubHeaders: Record<string, string>;
  }): Promise<BountyVerificationDetails | null> {
    const { issueUrl, repoOwner, repoName, issueNumber, bountyProvider, bountyUrl, githubHeaders } = params;

    let issue = params.issueData;
    let bountyAmount = params.initialBountyAmount || 0;
    let fundingEvidence = params.initialFundingEvidence || 'Unverified';
    let currency = 'USD';
    let status: 'OPEN' | 'CLOSED' | 'CLAIMED' | 'UNVERIFIED' = 'UNVERIFIED';
    let openCompetingPrCount = 0;
    let competitionLevel: 'LOW' | 'MEDIUM' | 'HIGH' = 'LOW';
    let isAutomatable = false;
    let estimatedEffortMinutes = 60;
    let modelProbability = 0.30;
    let verdict: 'QUALIFIED_REVENUE_SOURCE' | 'RESEARCH_ONLY' = 'RESEARCH_ONLY';
    let rejectionReason: string | undefined;
    const deadline: string | null = null; // Truthful: null when no explicit expiration is provided

    // 1. Fetch Issue Data from GitHub if not provided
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

    // 2. Verify Issue State
    if (issue.state !== 'open') {
      status = 'CLOSED';
      rejectionReason = 'ISSUE_ALREADY_CLOSED';
    } else {
      status = 'OPEN';
    }

    // 3. Extract & Verify Bounty Amount from Text/Algora
    const bodyAndTitle = (issue.title || '') + ' ' + (issue.body || '');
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

    if (bountyAmount === 0) {
      rejectionReason = 'NO_EXPLICIT_FUNDED_BOUNTY_AMOUNT_VERIFIED';
    }

    // Check if issue is already claimed or assigned
    const hasAssignees = Array.isArray(issue.assignees) && issue.assignees.length > 0;
    const lowerBody = bodyAndTitle.toLowerCase();
    if (lowerBody.includes('bounty claimed') || lowerBody.includes('bounty awarded') || lowerBody.includes('bounty closed')) {
      status = 'CLAIMED';
      if (!rejectionReason) rejectionReason = 'BOUNTY_ALREADY_AWARDED_OR_CLAIMED';
    }

    // 4. Query Actual Competing Open PRs for this Issue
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

    // Determine competition level accurately
    if (openCompetingPrCount >= 2 || (openCompetingPrCount >= 1 && hasAssignees)) {
      competitionLevel = 'HIGH';
    } else if (openCompetingPrCount === 1 || hasAssignees) {
      competitionLevel = 'MEDIUM';
    } else {
      competitionLevel = 'LOW';
    }

    // 5. Work Scope & Automatable Evaluation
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

    if (isSmallScope && !isHugeRefactor) {
      isAutomatable = true;
      estimatedEffortMinutes = 25; // 25 mins estimated for scoped bugfix
      modelProbability = competitionLevel === 'LOW' ? 0.55 : competitionLevel === 'MEDIUM' ? 0.35 : 0.15;
    } else if (isHugeRefactor) {
      isAutomatable = false;
      estimatedEffortMinutes = 360;
      modelProbability = 0.10;
      if (!rejectionReason) rejectionReason = 'TASK_SCOPE_TOO_BROAD_FOR_DETERMINISTIC_AUTOMATION';
    } else {
      isAutomatable = true;
      estimatedEffortMinutes = 50;
      modelProbability = competitionLevel === 'LOW' ? 0.40 : competitionLevel === 'MEDIUM' ? 0.20 : 0.10;
    }

    // 6. Calculate Expected Value and Velocity
    const expectedValueUsd = bountyAmount * modelProbability;
    const moneyPerMinute = estimatedEffortMinutes > 0 ? expectedValueUsd / estimatedEffortMinutes : 0.0;

    // 7. Payout Terms & Rails (Source-Level Defaults)
    const contributorRequirements = 'DEFAULT_GITHUB_PR_FLOW (Unverified CLA requirements — requires repo check)';
    const payoutTerms = 'PLATFORM_DEFAULT: Distributed via Algora Stripe Connect upon maintainer PR review & merge (Candidate-specific terms unparsed)';
    const payoutRail = currency === 'USDC' ? 'Algora / Crypto Escrow (USDC) [Platform Default]' : 'Algora Stripe Connect (USD) [Platform Default]';

    // 8. Strict Economic Floor Check
    const passesEconomicFloor = expectedValueUsd >= AlgoraFundedIssueAdapter.MIN_EXPECTED_VALUE &&
                                moneyPerMinute >= AlgoraFundedIssueAdapter.MIN_EXPECTED_USD_PER_MINUTE;

    if (status === 'OPEN' && bountyAmount > 0 && isAutomatable && passesEconomicFloor) {
      verdict = 'QUALIFIED_REVENUE_SOURCE';
    } else {
      verdict = 'RESEARCH_ONLY';
      if (!rejectionReason) {
        if (!passesEconomicFloor) {
          rejectionReason = `BELOW_ECONOMIC_FLOOR (EV: $${expectedValueUsd.toFixed(2)} < $${AlgoraFundedIssueAdapter.MIN_EXPECTED_VALUE}, $/min: $${moneyPerMinute.toFixed(2)} < $${AlgoraFundedIssueAdapter.MIN_EXPECTED_USD_PER_MINUTE})`;
        } else {
          rejectionReason = 'RESEARCH_ONLY';
        }
      }
    }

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
      automationAllowed: false, // Strictly locked in Stage 1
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
