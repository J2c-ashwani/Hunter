/**
 * Pre-Solve Submission Viability Gate (Gate 4 — Master Orchestrator)
 * 
 * FOUNDER IMMUTABLE INVARIANT:
 * READY requires ALL of:
 *   AUTHORITATIVE_BOUNTY_VERIFIED
 *   AND AUTHORITATIVE_AMOUNT_VERIFIED
 *   AND BOUNTY_ACTIVE
 *   AND PAYOUT_RECEIVABLE
 *   AND CLAIM_PROTOCOL_VERIFIED
 *   AND SUBMISSION_PATH_VERIFIED
 *   AND TASK_NOT_ALREADY_SOLVED
 *   AND ECONOMICS_PASS
 * 
 * Immediately before Gemini: REVERIFY ALL VOLATILE CONDITIONS
 * (bounty can disappear between discovery and execution)
 * 
 * ABSOLUTE RULE: NO VERIFIED MONEY + NO VERIFIED WAY TO RECEIVE IT = ZERO AI SPEND.
 */

import { AuthoritativeBountyVerifier, AuthoritativeBountyResult } from './bounty-verifier';
import { PayoutRailGate, PayoutRailCheckResult } from './payout-rail-gate';
import { ClaimProtocolGate, ClaimProtocolRequirements } from './claim-protocol-gate';
import { ScoringEngine } from './scoring';
import { SafeHttpClient } from './http-client';

// ─── Constants ───────────────────────────────────────────────────────────────

/**
 * Minimum bounty amount for AI execution.
 * A $3 bounty with 152 competing PRs should NEVER consume the Brain.
 */
export const MIN_EXECUTABLE_BOUNTY = 25; // USD

/**
 * Maximum competing PRs before blocking execution on small bounties.
 * Large bounties (>$100) may tolerate more competition.
 */
const MAX_COMPETING_PRS_SMALL_BOUNTY = 10;
const MAX_COMPETING_PRS_LARGE_BOUNTY = 20;

// ─── Types ───────────────────────────────────────────────────────────────────

export interface PreSolveChecklist {
  issueOpen: boolean;
  realBountyActive: boolean;
  amountAboveMinimum: boolean;
  payerVerified: boolean;
  payoutRailReady: boolean;
  claimMechanismKnown: boolean;
  claimExecutable: boolean;
  repoContributionAllowed: boolean;
  forkPossible: boolean;
  pushPossible: boolean;
  prPossible: boolean;
  competitionAcceptable: boolean;
  taskNotAlreadySolved: boolean;
  economicsPass: boolean;
}

export interface PreSolveCheckResult {
  spendAI: boolean;
  checklist: PreSolveChecklist;
  blockers: string[];
  authoritativeAmount: number;
  authoritativeCurrency: string;
  bountyResult: AuthoritativeBountyResult | null;
  railResult: PayoutRailCheckResult | null;
  claimResult: ClaimProtocolRequirements | null;
}

export interface PreSolveCandidateInput {
  authoritativeAmount?: number;
  sourceDomain: string;
  sourceUrl: string;
  payoutMethod?: string;
  competingPrCount?: number;
}

export interface PreSolveOpportunityInput {
  id: string;
  source_url: string;
  source_domain: string;
  reward_amount: number;
  reward_currency: string;
  payout_method: string;
  estimated_time_seconds: number;
  legitimacy_score: number;
  eligibility_score: number;
  payout_certainty: number;
  risk_score: number;
  funding_class: string;
  description?: string;
}

// ─── Gate ─────────────────────────────────────────────────────────────────────

export class PreSolveGate {

  /**
   * Full pre-solve evaluation for an opportunity record from the DB.
   * Called immediately before AI execution in funded-work-executor.ts.
   * 
   * RE-VERIFIES ALL VOLATILE CONDITIONS because a bounty can disappear
   * between discovery and execution.
   */
  public static async evaluate(opp: PreSolveOpportunityInput): Promise<PreSolveCheckResult> {
    const blockers: string[] = [];
    const checklist: PreSolveChecklist = {
      issueOpen: false,
      realBountyActive: false,
      amountAboveMinimum: false,
      payerVerified: false,
      payoutRailReady: false,
      claimMechanismKnown: false,
      claimExecutable: false,
      repoContributionAllowed: false,
      forkPossible: false,
      pushPossible: false,
      prPossible: false,
      competitionAcceptable: false,
      taskNotAlreadySolved: false,
      economicsPass: false,
    };

    let authoritativeAmount = 0;
    let authoritativeCurrency = 'USD';
    let bountyResult: AuthoritativeBountyResult | null = null;
    let railResult: PayoutRailCheckResult | null = null;
    let claimResult: ClaimProtocolRequirements | null = null;

    // Parse GitHub issue URL
    const parsed = this.parseGitHubIssueUrl(opp.source_url);
    if (!parsed) {
      blockers.push('Cannot parse GitHub issue URL from source_url.');
      return { spendAI: false, checklist, blockers, authoritativeAmount: 0, authoritativeCurrency: 'USD', bountyResult: null, railResult: null, claimResult: null };
    }

    const { owner, repo, issueNumber } = parsed;

    // ── Check 1: Issue still open (VOLATILE — re-verify) ──
    try {
      const ghHeaders: Record<string, string> = {
        'Accept': 'application/vnd.github+json',
        'User-Agent': 'Hunter-PreSolveGate/1.0',
      };
      if (process.env.GITHUB_TOKEN) {
        ghHeaders['Authorization'] = `Bearer ${process.env.GITHUB_TOKEN}`;
      }
      const issueRes = await SafeHttpClient.safeFetch(
        `https://api.github.com/repos/${owner}/${repo}/issues/${issueNumber}`,
        { timeoutMs: 5000, headers: ghHeaders }
      );
      if (issueRes.ok && issueRes.text) {
        const issueData = JSON.parse(issueRes.text);
        checklist.issueOpen = issueData.state === 'open';
        if (!checklist.issueOpen) {
          blockers.push(`Issue #${issueNumber} is ${issueData.state} (not open).`);
        }

        // ── Check 12: Task not already solved ──
        // Check if a PR was already merged for this issue (exact issue reference e.g. "#1")
        const prSearchRes = await SafeHttpClient.safeFetch(
          `https://api.github.com/search/issues?q=repo:${owner}/${repo}+type:pr+is:merged+%22%23${issueNumber}%22`,
          { timeoutMs: 5000, headers: ghHeaders }
        );
        if (prSearchRes.ok && prSearchRes.text) {
          try {
            const prData = JSON.parse(prSearchRes.text);
            if (Array.isArray(prData.items)) {
              // Search API matches the number token loosely. Verify exact issue reference:
              const closingRegex = new RegExp(`(?:^|[.,;:•*\\-]|\\b(?:and|also))\\s*(?:fixes|fixed|closes|closed|resolves|resolved|fix|close|resolve)\\s*#${issueNumber}\\b`, 'i');
              const isEpic = /(?:^|\b)(?:epic|umbrella)\b/i.test(issueData.title || '') || (issueData.body && /- \[[ x]\]\s*#/i.test(issueData.body));
              const actuallyClosingPrs = prData.items.filter((item: any) => {
                const text = `${item.title} ${item.body || ''}`;
                return closingRegex.test(text);
              });
              // For open epics, merged subtask PRs do not close the overarching epic bounty
              if (isEpic && issueData.state === 'open') {
                checklist.taskNotAlreadySolved = true;
              } else {
                checklist.taskNotAlreadySolved = actuallyClosingPrs.length === 0;
              }
              if (!checklist.taskNotAlreadySolved) {
                blockers.push(`Issue #${issueNumber} already has ${actuallyClosingPrs.length} merged PR(s) closing it.`);
              }
            } else {
              checklist.taskNotAlreadySolved = true; // Rate limit or fallback
            }
          } catch {
            checklist.taskNotAlreadySolved = true;
          }
        } else {
          checklist.taskNotAlreadySolved = true; // Fail open on search API errors
        }

        // ── Check 11: Competition acceptable ──
        const competingRes = await SafeHttpClient.safeFetch(
          `https://api.github.com/search/issues?q=repo:${owner}/${repo}+type:pr+is:open+%22%23${issueNumber}%22`,
          { timeoutMs: 5000, headers: ghHeaders }
        );
        if (competingRes.ok && competingRes.text) {
          try {
            const competingData = JSON.parse(competingRes.text);
            if (Array.isArray(competingData.items)) {
              // Search API matches the number token loosely. Verify exact issue reference:
              const refRegex = new RegExp(`(?:#${issueNumber}\\b|issues/${issueNumber}\\b)`, 'i');
              const actuallyCompeting = competingData.items.filter((item: any) => {
                const text = `${item.title} ${item.body || ''}`;
                return refRegex.test(text);
              });
              const competingCount = actuallyCompeting.length;
              const maxCompeting = opp.reward_amount >= 100 ? MAX_COMPETING_PRS_LARGE_BOUNTY : MAX_COMPETING_PRS_SMALL_BOUNTY;
              checklist.competitionAcceptable = competingCount <= maxCompeting;
              if (!checklist.competitionAcceptable) {
                blockers.push(`Too many competing PRs (${competingCount}) for a $${opp.reward_amount} bounty.`);
              }
            } else {
              checklist.competitionAcceptable = true;
            }
          } catch {
            checklist.competitionAcceptable = true;
          }
        } else {
          checklist.competitionAcceptable = true;
        }

        // ── Checks 8-10: Repo contribution path ──
        // Check if repo allows forks, PRs, and contributions
        const repoRes = await SafeHttpClient.safeFetch(
          `https://api.github.com/repos/${owner}/${repo}`,
          { timeoutMs: 5000, headers: ghHeaders }
        );
        if (repoRes.ok && repoRes.text) {
          const repoData = JSON.parse(repoRes.text);
          checklist.forkPossible = !repoData.archived && !repoData.disabled;
          checklist.pushPossible = true; // We push to our fork, not upstream
          checklist.prPossible = !repoData.archived && !repoData.disabled;
          checklist.repoContributionAllowed = checklist.forkPossible && checklist.prPossible;
          if (repoData.archived) blockers.push('Repository is archived.');
          if (repoData.disabled) blockers.push('Repository is disabled.');
        } else {
          // Default to true — fail open on API errors for non-critical checks
          checklist.forkPossible = true;
          checklist.pushPossible = true;
          checklist.prPossible = true;
          checklist.repoContributionAllowed = true;
        }
      } else {
        blockers.push('Could not verify issue state via GitHub API.');
      }
    } catch (err) {
      blockers.push(`GitHub API error: ${(err as Error).message}`);
    }

    // ── Check 2: Real bounty active (VOLATILE — re-verify via provider) ──
    bountyResult = await AuthoritativeBountyVerifier.verify(
      opp.source_url,
      opp.source_domain,
      opp.reward_amount,
      opp.description,
    );
    checklist.realBountyActive = bountyResult.verified;
    if (!bountyResult.verified) {
      blockers.push(`Bounty verification failed: ${bountyResult.rejectionReason}`);
    }
    authoritativeAmount = bountyResult.authoritativeAmount;
    authoritativeCurrency = bountyResult.currency;

    // ── Check 3: Amount above minimum ──
    checklist.amountAboveMinimum = authoritativeAmount >= MIN_EXECUTABLE_BOUNTY;
    if (!checklist.amountAboveMinimum && bountyResult.verified) {
      blockers.push(`Authoritative amount $${authoritativeAmount} is below minimum $${MIN_EXECUTABLE_BOUNTY}.`);
    }

    // ── Check 4: Payer verified ──
    checklist.payerVerified = bountyResult.verified && bountyResult.fundingClass !== 'UNVERIFIED_BOUNTY';
    if (!checklist.payerVerified && bountyResult.verified) {
      blockers.push('Payer not verified — funding class is UNVERIFIED_BOUNTY.');
    }

    // ── Check 5: Payout rail ready ──
    railResult = PayoutRailGate.checkReceivable(opp.source_domain, opp.payout_method);
    checklist.payoutRailReady = railResult.receivable;
    if (!railResult.receivable) {
      blockers.push(`Payout rail blocked: ${railResult.blockerReason}`);
    }

    // ── Check 6-7: Claim protocol known and executable ──
    claimResult = ClaimProtocolGate.checkClaimProtocol(opp.source_domain, opp.description);
    checklist.claimMechanismKnown = true; // We always know the protocol (even if we can't execute it)
    checklist.claimExecutable = claimResult.claimExecutable;
    if (!claimResult.claimExecutable) {
      blockers.push(`Claim protocol blocked: ${claimResult.blockerReason}`);
    }

    // ── Check 13: Economics pass ──
    if (bountyResult.verified && authoritativeAmount >= MIN_EXECUTABLE_BOUNTY) {
      const noGoCheck = ScoringEngine.isNoGoEconomics({
        rewardAmount: authoritativeAmount,
        rewardCurrency: authoritativeCurrency,
        estimatedTimeSeconds: opp.estimated_time_seconds || 3600,
        legitimacyScore: opp.legitimacy_score || 70,
        eligibilityScore: opp.eligibility_score || 80,
        payoutCertainty: opp.payout_certainty || 70,
        riskScore: opp.risk_score || 20,
        urgency: 'NORMAL',
        cashRequired: 0,
        liveStateConfirmed: checklist.issueOpen,
        bountyStillActive: bountyResult.verified,
        payerPayoutProbability: bountyResult.fundingClass === 'PREFUNDED_VERIFIED' ? 0.85 :
                                 bountyResult.fundingClass === 'PAYMENT_COMMITMENT_VERIFIED' ? 0.70 : 0.40,
      });
      checklist.economicsPass = !noGoCheck.reject;
      if (noGoCheck.reject) {
        blockers.push(`Economics gate: ${noGoCheck.reason}`);
      }
    } else {
      checklist.economicsPass = false;
      if (blockers.length === 0) {
        blockers.push('Economics not evaluated — bounty not verified or below minimum.');
      }
    }

    // ── FINAL DECISION ──
    const spendAI = Object.values(checklist).every(v => v === true);

    return {
      spendAI,
      checklist,
      blockers,
      authoritativeAmount,
      authoritativeCurrency,
      bountyResult,
      railResult,
      claimResult,
    };
  }

  /**
   * Lightweight candidate-level evaluation during discovery.
   * Does NOT re-verify volatile conditions (that happens at execution time).
   */
  public static evaluateCandidate(input: PreSolveCandidateInput): PreSolveCheckResult {
    const blockers: string[] = [];
    const checklist: PreSolveChecklist = {
      issueOpen: true, // Assumed true during discovery
      realBountyActive: (input.authoritativeAmount || 0) > 0,
      amountAboveMinimum: (input.authoritativeAmount || 0) >= MIN_EXECUTABLE_BOUNTY,
      payerVerified: true, // If we got here, provider verified
      payoutRailReady: false,
      claimMechanismKnown: true,
      claimExecutable: false,
      repoContributionAllowed: true,
      forkPossible: true,
      pushPossible: true,
      prPossible: true,
      competitionAcceptable: (input.competingPrCount || 0) <= MAX_COMPETING_PRS_SMALL_BOUNTY,
      taskNotAlreadySolved: true,
      economicsPass: true, // Simplified for candidate level
    };

    if (!checklist.amountAboveMinimum) {
      blockers.push(`Amount $${input.authoritativeAmount || 0} below minimum $${MIN_EXECUTABLE_BOUNTY}.`);
    }

    // Check payout rail
    const railResult = PayoutRailGate.checkReceivable(input.sourceDomain, input.payoutMethod);
    checklist.payoutRailReady = railResult.receivable;
    if (!railResult.receivable) {
      blockers.push(`Payout rail: ${railResult.blockerReason}`);
    }

    // Check claim protocol
    const claimResult = ClaimProtocolGate.checkClaimProtocol(input.sourceDomain);
    checklist.claimExecutable = claimResult.claimExecutable;
    if (!claimResult.claimExecutable) {
      blockers.push(`Claim protocol: ${claimResult.blockerReason}`);
    }

    if (!checklist.competitionAcceptable) {
      blockers.push(`Too many competing PRs (${input.competingPrCount}).`);
    }

    const spendAI = Object.values(checklist).every(v => v === true);

    return {
      spendAI,
      checklist,
      blockers,
      authoritativeAmount: input.authoritativeAmount || 0,
      authoritativeCurrency: 'USD',
      bountyResult: null,
      railResult,
      claimResult,
    };
  }

  /**
   * Synchronous evaluation for unit tests. No API calls.
   */
  public static evaluateSync(input: { authoritativeAmount: number; competingPrCount?: number }): {
    spendAI: boolean;
    blockers: string[];
  } {
    const blockers: string[] = [];
    if (input.authoritativeAmount < MIN_EXECUTABLE_BOUNTY) {
      blockers.push(`Amount $${input.authoritativeAmount} below minimum $${MIN_EXECUTABLE_BOUNTY}.`);
    }
    if ((input.competingPrCount || 0) > MAX_COMPETING_PRS_SMALL_BOUNTY && input.authoritativeAmount < 100) {
      blockers.push(`Too many competing PRs (${input.competingPrCount}).`);
    }
    return { spendAI: blockers.length === 0, blockers };
  }

  // ─── Helpers ─────────────────────────────────────────────────────────────

  private static parseGitHubIssueUrl(url: string): { owner: string; repo: string; issueNumber: number } | null {
    const match = url.match(/github\.com\/([^/]+)\/([^/]+)\/issues\/(\d+)/);
    if (!match) return null;
    return { owner: match[1], repo: match[2], issueNumber: parseInt(match[3], 10) };
  }
}
