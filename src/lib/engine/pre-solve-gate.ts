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
import { EpicSubtaskResolver, EpicSubtaskResolution } from './epic-subtask-resolver';
import { AcceptanceCriteriaGate, PreSolveFeasibilityResult } from './acceptance-criteria-gate';

// ─── Constants ───────────────────────────────────────────────────────────────

/**
 * Minimum bounty amount for AI execution.
 * A $3 bounty with 152 competing PRs should NEVER consume the Brain.
 */
export const MIN_EXECUTABLE_BOUNTY = 25; // USD

/**
 * Maximum competing PRs before blocking execution.
 * STRICT POLICY: If more than 2 PRs already exist, merge probability
 * drops below acceptable threshold. Do not waste AI credits.
 */
const MAX_COMPETING_PRS_SMALL_BOUNTY = 2;
const MAX_COMPETING_PRS_LARGE_BOUNTY = 2;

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
  paymentScopeConfirmed: boolean;
  acceptanceCriteriaFeasible: boolean;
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
  epicResolution?: EpicSubtaskResolution;
  feasibilityResult?: PreSolveFeasibilityResult;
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
  title?: string;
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
      paymentScopeConfirmed: false,
      acceptanceCriteriaFeasible: false,
    };

    let authoritativeAmount = 0;
    let authoritativeCurrency = 'USD';
    let bountyResult: AuthoritativeBountyResult | null = null;
    let railResult: PayoutRailCheckResult | null = null;
    let claimResult: ClaimProtocolRequirements | null = null;
    let epicResolution: EpicSubtaskResolution | undefined;
    let feasibilityResult: PreSolveFeasibilityResult | undefined;

    // ── Superteam Earn Listings (non-GitHub URLs) ──
    if (opp.source_domain === 'superteam.fun') {
      return this.evaluateSuperteam(opp);
    }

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

        // ── Check 2: Real bounty active (Authoritative Provider Verification) ──
        bountyResult = await AuthoritativeBountyVerifier.verify(
          opp.source_url,
          opp.source_domain,
          opp.reward_amount,
          issueData.body || opp.description,
        );
        checklist.realBountyActive = bountyResult.verified;
        if (!bountyResult.verified) {
          blockers.push(`Bounty verification failed: ${bountyResult.rejectionReason}`);
        }
        authoritativeAmount = bountyResult.authoritativeAmount > 0 ? bountyResult.authoritativeAmount : (opp.reward_amount || 0);
        authoritativeCurrency = bountyResult.currency;

        // ── Check: Payment Scope Confirmed (CEO MANDATORY HARD GATE) ──
        // Enforces: SINGLE ISSUE != AUTOMATIC PAYMENT_SCOPE_CONFIRMED
        epicResolution = EpicSubtaskResolver.resolve({
          issueNumber,
          issueTitle: issueData.title || '',
          issueBody: issueData.body || '',
          bountyAmount: opp.reward_amount,
          intendedTargetScope: opp.description || '',
          providerBountyVerified: bountyResult.verified,
          providerRepository: bountyResult.record?.exactRepo,
          targetRepository: `${owner}/${repo}`,
          providerIssueNumber: bountyResult.record?.exactIssueNumber,
          authoritativeRewardAmount: authoritativeAmount,
        });
        checklist.paymentScopeConfirmed = epicResolution.paymentScopeConfirmed;
        if (!checklist.paymentScopeConfirmed) {
          blockers.push(epicResolution.blockerReason || 'Payment scope unconfirmed.');
        }

        // ── Check: Acceptance Criteria Feasibility (STAGE 1 PRE-SOLVE) ──
        feasibilityResult = AcceptanceCriteriaGate.extractAndValidateFeasibility({
          title: issueData.title || '',
          body: issueData.body || '',
        });
        checklist.acceptanceCriteriaFeasible = feasibilityResult.feasible;
        if (!feasibilityResult.feasible) {
          blockers.push(feasibilityResult.blockerReason || 'Task acceptance criteria not feasible autonomously.');
        }

        // ── Check 11 & 12: Strengthened Competition & Already-Solved Gate ──
        // Check both parent epic and targeted child subtask
        const targetIssueNumber = epicResolution.targetedSubtask ? epicResolution.targetedSubtask.subtaskNumber : issueNumber;
        const issuesToCheck = [issueNumber];
        if (targetIssueNumber !== issueNumber) {
          issuesToCheck.push(targetIssueNumber);
        }

        let taskAlreadySolved = false;
        let tooManyCompeting = false;

        for (const num of issuesToCheck) {
          // A. Check merged PRs closing this exact issue/subtask
          const mergedRes = await SafeHttpClient.safeFetch(
            `https://api.github.com/search/issues?q=repo:${owner}/${repo}+type:pr+is:merged+%22%23${num}%22`,
            { timeoutMs: 5000, headers: ghHeaders }
          );
          if (mergedRes.ok && mergedRes.text) {
            try {
              const mergedData = JSON.parse(mergedRes.text);
              if (Array.isArray(mergedData.items)) {
                const closingRegex = new RegExp(`(?:^|[.,;:•*\\-]|\\b(?:and|also))\\s*(?:fixes|fixed|closes|closed|resolves|resolved|fix|close|resolve)\\s*#${num}\\b`, 'i');
                const actuallyClosed = mergedData.items.filter((item: any) => {
                  const text = `${item.title} ${item.body || ''}`;
                  return closingRegex.test(text);
                });
                if (actuallyClosed.length > 0) {
                  // Merged PR on a targeted subtask, or on a non-epic bounty, closes the task
                  if (num === targetIssueNumber || !epicResolution.isEpic) {
                    taskAlreadySolved = true;
                    blockers.push(`Issue #${num} already has ${actuallyClosed.length} merged PR(s) closing it (e.g. PR #${actuallyClosed[0].number}).`);
                  }
                }
              }
            } catch {
              // Ignore parse error
            }
          }

          // B. Check open PRs for competing implementations
          const openRes = await SafeHttpClient.safeFetch(
            `https://api.github.com/search/issues?q=repo:${owner}/${repo}+type:pr+is:open+%22%23${num}%22`,
            { timeoutMs: 5000, headers: ghHeaders }
          );
          if (openRes.ok && openRes.text) {
            try {
              const openData = JSON.parse(openRes.text);
              if (Array.isArray(openData.items)) {
                const refRegex = new RegExp(`(?:#${num}\\b|issues/${num}\\b)`, 'i');
                const actuallyCompeting = openData.items.filter((item: any) => {
                  const text = `${item.title} ${item.body || ''}`;
                  return refRegex.test(text);
                });

                // If targeting a child subtask: ANY substantially complete competing PR on that child issue blocks!
                if (num === targetIssueNumber && epicResolution.targetedSubtask) {
                  if (actuallyCompeting.length > 0) {
                    tooManyCompeting = true;
                    blockers.push(`Subtask #${num} already has ${actuallyCompeting.length} open competing implementation(s) (e.g. PR #${actuallyCompeting[0].number} by @${actuallyCompeting[0].user?.login}).`);
                  }
                } else {
                  const maxCompeting = opp.reward_amount >= 100 ? MAX_COMPETING_PRS_LARGE_BOUNTY : MAX_COMPETING_PRS_SMALL_BOUNTY;
                  if (actuallyCompeting.length > maxCompeting) {
                    tooManyCompeting = true;
                    blockers.push(`Too many competing PRs (${actuallyCompeting.length}) for a $${opp.reward_amount} bounty.`);
                  }
                }
              }
            } catch {
              // Ignore parse error
            }
          }
        }

        checklist.taskNotAlreadySolved = !taskAlreadySolved;
        checklist.competitionAcceptable = !tooManyCompeting;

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

    // ── Check 2: Real bounty active (fallback if GitHub API fetch failed earlier) ──
    if (!bountyResult) {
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
      authoritativeAmount = bountyResult.authoritativeAmount > 0 ? bountyResult.authoritativeAmount : (opp.reward_amount || 0);
      authoritativeCurrency = bountyResult.currency;
    }

    // ── Check: Payment Scope Confirmed (Fallback if GitHub API unreachable) ──
    if (!epicResolution) {
      epicResolution = EpicSubtaskResolver.resolve({
        issueNumber,
        issueTitle: opp.title || '',
        issueBody: opp.description || '',
        bountyAmount: opp.reward_amount,
        intendedTargetScope: opp.description || '',
        providerBountyVerified: bountyResult.verified,
        providerRepository: bountyResult.record?.exactRepo,
        targetRepository: `${owner}/${repo}`,
        providerIssueNumber: bountyResult.record?.exactIssueNumber,
        authoritativeRewardAmount: authoritativeAmount,
      });
      checklist.paymentScopeConfirmed = epicResolution.paymentScopeConfirmed;
      if (!checklist.paymentScopeConfirmed) {
        blockers.push(epicResolution.blockerReason || 'Payment scope unconfirmed.');
      }
    }

    // ── Check: Feasibility (Fallback if GitHub API unreachable) ──
    if (!feasibilityResult) {
      feasibilityResult = AcceptanceCriteriaGate.extractAndValidateFeasibility({
        title: opp.title || '',
        body: opp.description || '',
      });
      checklist.acceptanceCriteriaFeasible = feasibilityResult.feasible;
      if (!feasibilityResult.feasible) {
        blockers.push(feasibilityResult.blockerReason || 'Task acceptance criteria not feasible autonomously.');
      }
    }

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
      epicResolution,
      feasibilityResult,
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
      paymentScopeConfirmed: true,
      acceptanceCriteriaFeasible: true,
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

  private static async evaluateSuperteam(opp: PreSolveOpportunityInput): Promise<PreSolveCheckResult> {
    const blockers: string[] = [];
    const checklist: PreSolveChecklist = {
      issueOpen: false,
      realBountyActive: false,
      amountAboveMinimum: false,
      payerVerified: false,
      payoutRailReady: false,
      claimMechanismKnown: true,
      claimExecutable: false,
      repoContributionAllowed: true,
      forkPossible: true,
      pushPossible: true,
      prPossible: true,
      competitionAcceptable: true,
      taskNotAlreadySolved: true,
      economicsPass: false,
      paymentScopeConfirmed: true,
      acceptanceCriteriaFeasible: true,
    };

    const bountyResult = await AuthoritativeBountyVerifier.verify(
      opp.source_url,
      opp.source_domain,
      opp.reward_amount,
      opp.description
    );
    checklist.realBountyActive = bountyResult.verified;
    const authoritativeAmount = bountyResult.authoritativeAmount > 0 ? bountyResult.authoritativeAmount : (opp.reward_amount || 0);
    checklist.amountAboveMinimum = authoritativeAmount >= MIN_EXECUTABLE_BOUNTY;
    checklist.payerVerified = bountyResult.verified;

    try {
      const { SuperteamClient } = await import('../adapters/superteam-client');
      const slug = opp.source_url.split('/listing/')[1] || opp.id;
      const preCheck = await SuperteamClient.verifyListingBeforeSubmission(slug, authoritativeAmount, undefined, opp.id);
      checklist.issueOpen = preCheck.eligible;
      if (!preCheck.eligible) {
        blockers.push(`Superteam pre-check failed: ${preCheck.reason}`);
      }
    } catch (err: any) {
      blockers.push(`Superteam verification error: ${err.message}`);
    }

    const railResult = PayoutRailGate.checkReceivable(opp.source_domain, opp.payout_method);
    checklist.payoutRailReady = railResult.receivable;
    if (!railResult.receivable) blockers.push(`Payout rail blocked: ${railResult.blockerReason}`);

    const claimResult = ClaimProtocolGate.checkClaimProtocol(opp.source_domain, opp.description);
    checklist.claimExecutable = claimResult.claimExecutable;
    if (!claimResult.claimExecutable) blockers.push(`Claim protocol blocked: ${claimResult.blockerReason}`);

    checklist.economicsPass = checklist.realBountyActive && checklist.amountAboveMinimum && checklist.issueOpen;
    const spendAI = Object.values(checklist).every((v) => v === true);

    return {
      spendAI,
      checklist,
      blockers,
      authoritativeAmount,
      authoritativeCurrency: bountyResult.currency || 'USDC',
      bountyResult,
      railResult,
      claimResult,
    };
  }

  private static parseGitHubIssueUrl(url: string): { owner: string; repo: string; issueNumber: number } | null {
    const match = url.match(/github\.com\/([^/]+)\/([^/]+)\/issues\/(\d+)/);
    if (!match) return null;
    return { owner: match[1], repo: match[2], issueNumber: parseInt(match[3], 10) };
  }
}
