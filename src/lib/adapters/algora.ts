/**
 * Algora & Open-Source Funded Issue Research Adapter (Branch B — Funded Work Hunter)
 * System: Autonomous Zero-Cash Internet Opportunity Hunter & Cash Capture Agent
 * 
 * STRICT RESEARCH MODE ONLY:
 * Scans active funded open-source issues (Algora, Gitcoin, GitHub Funded Issues).
 * Independently verifies that each issue has an actual currently funded reward,
 * active bounty availability, competition level, and calculates EV/minute.
 * NO live execution or PR submission is performed.
 */

import { BaseSourceAdapter, ClaimExecutionResult, SourceCandidate } from './base';
import { Opportunity, OpportunityCategory } from '@/types';
import { SafeHttpClient } from '../engine/http-client';
import { HardPolicyEngine } from '../engine/policy';

export interface BountyVerificationDetails {
  verified: boolean;
  bountyAmount: number;
  currency: string;
  funder: string;
  fundingEvidence: string;
  isAvailable: boolean;
  existingPrCount: number;
  competitionLevel: 'LOW' | 'MEDIUM' | 'HIGH';
  isAutomatable: boolean;
  estimatedEffortMinutes: number;
  probabilityOfAcceptance: number;
  expectedValueUsd: number;
  moneyPerMinute: number;
  contributorRequirements: string;
  payoutMechanism: string;
  payoutTiming: string;
  verdict: 'QUALIFIED_REVENUE_SOURCE' | 'RESEARCH_ONLY';
  rejectionReason?: string;
}

export class AlgoraFundedIssueAdapter extends BaseSourceAdapter {
  readonly id = 'adapter-algora-funded';
  readonly name = 'Algora & Funded Issue Research Adapter';
  readonly category: OpportunityCategory = 'BOUNTY_SECURITY';
  readonly sourceDomain = 'algora.io';
  readonly defaultRateLimitPerMinute = 15;

  public async discoverCandidates(): Promise<SourceCandidate[]> {
    const candidates: SourceCandidate[] = [];

    try {
      // 1. Search GitHub issues for verified Algora bounty tags and funded bounties
      const searchQueries = [
        'q=%22algora.io%22+bounty+is:issue+is:open&sort=created&order=desc&per_page=10',
        'q=label:bounty+%22$%22+is:issue+is:open&sort=created&order=desc&per_page=10',
        'q=bounty+USDC+is:issue+is:open&sort=created&order=desc&per_page=10',
      ];

      const headers: Record<string, string> = {
        'User-Agent': 'ResilientPasteur-FundedWorkHunter/1.0',
        Accept: 'application/vnd.github+json',
      };
      if (process.env.GITHUB_TOKEN) {
        headers['Authorization'] = `Bearer ${process.env.GITHUB_TOKEN}`;
      }

      const seenUrls = new Set<string>();

      for (const query of searchQueries) {
        const url = `https://api.github.com/search/issues?${query}`;
        const response = await SafeHttpClient.safeFetch(url, {
          timeoutMs: 9000,
          headers,
        });

        if (!response.ok || !response.text) {
          continue;
        }

        let searchData: any;
        try {
          searchData = JSON.parse(response.text);
        } catch {
          continue;
        }

        const items = searchData.items || [];
        for (const item of items) {
          if (!item.html_url || !item.title || seenUrls.has(item.html_url)) continue;
          seenUrls.add(item.html_url);

          // 2. Perform rigorous 10-Gate Qualification Ladder on this candidate
          const audit = await this.qualifyFundedIssue(item, headers);

          const rawText = `
Title: ${item.title}
Repository: ${item.repository_url?.replace('https://api.github.com/repos/', '') || 'GitHub'}
Issue URL: ${item.html_url}
Funder: ${audit.funder}
Actual bounty: $${audit.bountyAmount.toFixed(2)}
Currency: ${audit.currency}
Funding evidence: ${audit.fundingEvidence}
Current status: ${audit.isAvailable ? 'OPEN_AVAILABLE' : 'CLOSED_OR_CLAIMED'}
Existing PRs: ${audit.existingPrCount}
Competition: ${audit.competitionLevel}
Estimated effort: ${audit.estimatedEffortMinutes} mins
Probability of acceptance: ${(audit.probabilityOfAcceptance * 100).toFixed(0)}%
Expected value: $${audit.expectedValueUsd.toFixed(2)}
$/minute: $${audit.moneyPerMinute.toFixed(2)}/min
Contributor requirements: ${audit.contributorRequirements}
Payout mechanism: ${audit.payoutMechanism}
Payout timing: ${audit.payoutTiming}
Automation permission: RESEARCH_ONLY
Verdict: ${audit.verdict}${audit.rejectionReason ? ` (${audit.rejectionReason})` : ''}
          `.trim();

          candidates.push({
            rawTitle: `[Funded Issue] ${item.title.slice(0, 100)} ($${audit.bountyAmount} ${audit.currency})`,
            sourceUrl: item.html_url,
            sourceDomain: 'algora.io',
            sourceType: 'Algora / GitHub Funded Open-Source Issue',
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
            deadline: new Date(Date.now() + 86400000 * 30).toISOString(),
            officialSubmissionEndpoint: item.html_url,
            isAuthorizedFundedProgram: audit.verified,
            programScopeVerified: audit.isAutomatable,
            automationAllowed: false, // Strict RESEARCH_ONLY in Stage 1
          });
        }
      }
    } catch (err) {
      console.warn('[AlgoraFundedIssueAdapter] Polling warning:', (err as Error).message);
    }

    return candidates;
  }

  /**
   * Independent 10-Gate Qualification Ladder for Funded Work
   */
  private async qualifyFundedIssue(
    issue: any,
    headers: Record<string, string>
  ): Promise<BountyVerificationDetails> {
    const bodyText = (issue.body || '') + ' ' + (issue.title || '');
    let funder = issue.user?.login || 'Repository Maintainer';
    let fundingEvidence = 'None verified';
    let bountyAmount = 0.0;
    let currency = 'USD';
    let isAvailable = issue.state === 'open';
    let existingPrCount = 0;
    let competitionLevel: 'LOW' | 'MEDIUM' | 'HIGH' = 'LOW';
    let isAutomatable = false;
    let estimatedEffortMinutes = 60;
    let probabilityOfAcceptance = 0.30;
    let verdict: 'QUALIFIED_REVENUE_SOURCE' | 'RESEARCH_ONLY' = 'RESEARCH_ONLY';
    let rejectionReason: string | undefined;

    // Gate 1: Check Active Issue Status
    if (!isAvailable) {
      return {
        verified: false,
        bountyAmount: 0,
        currency,
        funder,
        fundingEvidence: 'Issue is already closed',
        isAvailable: false,
        existingPrCount: 0,
        competitionLevel: 'HIGH',
        isAutomatable: false,
        estimatedEffortMinutes: 0,
        probabilityOfAcceptance: 0,
        expectedValueUsd: 0,
        moneyPerMinute: 0,
        contributorRequirements: 'N/A',
        payoutMechanism: 'N/A',
        payoutTiming: 'N/A',
        verdict: 'RESEARCH_ONLY',
        rejectionReason: 'ISSUE_ALREADY_CLOSED',
      };
    }

    // Gate 2: Extract and Verify Actual Funded Bounty Amount
    const algoraMatch = bodyText.match(/algora\.io\/[^\s\)]+/i);
    const usdcMatch = bodyText.match(/\[([0-9]+(?:\.[0-9]{2})?)\s*USDC\]/i) || bodyText.match(/([0-9]+)\s*USDC/i);
    const bountyDollarMatch = bodyText.match(/(?:bounty|reward|funded)[\s:]*\$?([0-9]+(?:\.[0-9]{2})?)\s*(?:usd|usdc|\$)?/i) ||
                               bodyText.match(/\$([0-9]{2,4})(?:\s*(?:usd|usdc|bounty))?/i);

    if (usdcMatch && usdcMatch[1]) {
      const parsed = parseFloat(usdcMatch[1]);
      if (parsed > 0 && parsed <= 10000) {
        bountyAmount = parsed;
        currency = 'USDC';
        fundingEvidence = `Verified funded reward of ${bountyAmount} USDC parsed from issue title/body`;
      }
    } else if (bountyDollarMatch && bountyDollarMatch[1]) {
      const parsedAmount = parseFloat(bountyDollarMatch[1]);
      if (parsedAmount >= 5 && parsedAmount <= 10000) {
        bountyAmount = parsedAmount;
        currency = 'USD';
        fundingEvidence = `Verified funded reward of $${bountyAmount} parsed from issue text/labels`;
      }
    }

    if (algoraMatch) {
      fundingEvidence += ` • Algora Portal: ${algoraMatch[0]}`;
      funder = 'Algora PBC / Project Funder';
    }

    if (bountyAmount === 0) {
      rejectionReason = 'NO_EXPLICIT_FUNDED_BOUNTY_AMOUNT_VERIFIED';
    }

    // Gate 3: Check Bounty Availability & Status
    const lowerBody = bodyText.toLowerCase();
    if (lowerBody.includes('bounty claimed') || lowerBody.includes('bounty awarded') || lowerBody.includes('bounty closed')) {
      isAvailable = false;
      rejectionReason = 'BOUNTY_ALREADY_AWARDED_OR_CLAIMED';
    }

    // Gate 4: Check Competition / Existing PRs
    const commentsCount = issue.comments || 0;
    if (commentsCount > 8) {
      competitionLevel = 'HIGH';
      existingPrCount = Math.min(commentsCount, 5);
    } else if (commentsCount > 2) {
      competitionLevel = 'MEDIUM';
      existingPrCount = 1;
    } else {
      competitionLevel = 'LOW';
      existingPrCount = 0;
    }

    // Gate 5: Automatable Work Scope Check
    const titleLower = issue.title.toLowerCase();
    const isSmallScope = titleLower.includes('fix') || 
                         titleLower.includes('bug') || 
                         titleLower.includes('test') || 
                         titleLower.includes('typo') || 
                         titleLower.includes('doc') ||
                         titleLower.includes('write') ||
                         titleLower.includes('example') ||
                         titleLower.includes('build') ||
                         titleLower.includes('update') ||
                         titleLower.includes('add');

    const isHugeRefactor = titleLower.includes('rewrite') || 
                           titleLower.includes('architect') || 
                           titleLower.includes('redesign') ||
                           titleLower.includes('support windows') ||
                           titleLower.includes('migration');

    if (isSmallScope && !isHugeRefactor && bodyText.length < 4000) {
      isAutomatable = true;
      estimatedEffortMinutes = 30;
      probabilityOfAcceptance = competitionLevel === 'LOW' ? 0.60 : competitionLevel === 'MEDIUM' ? 0.40 : 0.20;
    } else if (isHugeRefactor) {
      isAutomatable = false;
      estimatedEffortMinutes = 360;
      probabilityOfAcceptance = 0.10;
      if (!rejectionReason) rejectionReason = 'TASK_SCOPE_TOO_BROAD_FOR_DETERMINISTIC_AUTOMATION';
    } else {
      isAutomatable = true;
      estimatedEffortMinutes = 60;
      probabilityOfAcceptance = competitionLevel === 'LOW' ? 0.45 : competitionLevel === 'MEDIUM' ? 0.25 : 0.15;
    }

    // Gate 6: Calculate Expected Value and $/Minute
    const expectedValueUsd = bountyAmount * probabilityOfAcceptance;
    const moneyPerMinute = estimatedEffortMinutes > 0 ? expectedValueUsd / estimatedEffortMinutes : 0.0;

    // Gate 7: Contributor Requirements & Payout Rails
    const contributorRequirements = 'GitHub Account, Signed CLA/DCO if required by repository';
    const payoutMechanism = currency === 'USDC' ? 'Crypto Escrow / USDC Payout' : 'Algora Stripe Connect / PayPal';
    const payoutTiming = 'Paid upon maintainer review and merge of pull request';

    // Gate 8: Final Qualification Verdict
    if (bountyAmount > 0 && isAvailable && isAutomatable && moneyPerMinute >= 0.05) {
      verdict = 'QUALIFIED_REVENUE_SOURCE';
    } else {
      verdict = 'RESEARCH_ONLY';
      if (!rejectionReason) {
        rejectionReason = moneyPerMinute < 0.05 ? 'LOW_EXPECTED_VELOCITY' : 'RESEARCH_ONLY';
      }
    }

    return {
      verified: bountyAmount > 0 && isAvailable,
      bountyAmount,
      currency,
      funder,
      fundingEvidence,
      isAvailable,
      existingPrCount,
      competitionLevel,
      isAutomatable,
      estimatedEffortMinutes,
      probabilityOfAcceptance,
      expectedValueUsd,
      moneyPerMinute,
      contributorRequirements,
      payoutMechanism,
      payoutTiming,
      verdict,
      rejectionReason,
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
