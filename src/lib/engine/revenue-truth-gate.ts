/**
 * Revenue Truth & Repository Validity Gate (P0-4)
 * System: Autonomous Zero-Cash Internet Opportunity Hunter & Cash Capture Agent
 *
 * Strict pre-solver gate ensuring NO AI tokens or compute are spent on:
 * 1. Grant / RFP / Evaluation packets misclassified as bounties (e.g. Alchemy $20M).
 * 2. Personal forks with fake/phantom bounty labels (e.g. BernhardPierno25/kafka-go).
 * 3. Toy, test, or meme repositories (e.g. agent-playground, SlopStation13).
 * 4. Stale, closed, archived, or disabled repositories.
 * 5. Non-revenue feeds (FTC restitution, free tiers, common voice, generic CVEs).
 */

export interface RevenueTruthEvaluationParams {
  id: string;
  title: string;
  sourceUrl: string;
  sourceDomain: string;
  rewardAmount: number;
  rewardCurrency?: string;
  description?: string;
  fundingClass?: string;
  providerBountyId?: string;
  githubToken?: string;
}

export interface RevenueTruthResult {
  solverAllowed: boolean;
  classification:
    | 'PAYABLE_VERIFIED_BOUNTY'
    | 'GRANT_PACKET_NOT_BOUNTY'
    | 'FORK_UNVERIFIED_REWARD'
    | 'TOY_SPAM_PLAYGROUND'
    | 'UPSTREAM_INACTIVE_OR_CLOSED'
    | 'NON_REVENUE_FEED'
    | 'INFORMATION_ONLY'
    | 'COST_SAVINGS';
  reason: string;
}

export class RevenueTruthGate {
  // Known toy, meme, or test playground repo patterns
  private static readonly PLAYGROUND_REPOS = new Set([
    'xevrion-v2/agent-playground',
    'theselfish/slopstation13',
    's6pa1rta3n-lab/universal_bounty_fleet',
    'condoraltidoi32/cli',
    'ravshanitoviah/go-github',
  ]);

  // Grant / RFP evaluation keyword signals
  private static readonly GRANT_KEYWORDS = [
    'application packet',
    'solana fund for',
    'grant evaluation',
    'grant application',
    'rfp application',
    'accelerator program',
    'fellowship application',
    'ecosystem fund evaluation',
  ];

  // Non-revenue intelligence sources
  private static readonly NON_REVENUE_DOMAINS: Record<string, { classification: RevenueTruthResult['classification']; reason: string }> = {
    'ftc.gov': {
      classification: 'INFORMATION_ONLY',
      reason: 'FTC restitution is public legal restitution requiring sworn natural-person identity.',
    },
    'free-for-dev': {
      classification: 'COST_SAVINGS',
      reason: 'Free developer tiers provide operational savings, not liquid cash revenue.',
    },
    'commonvoice.mozilla.org': {
      classification: 'NON_REVENUE_FEED',
      reason: 'Volunteer open-source voice contributions without cash compensation.',
    },
  };

  /**
   * Authoritative admission check before ANY solver token spend.
   */
  public static async evaluate(params: RevenueTruthEvaluationParams): Promise<RevenueTruthResult> {
    const url = params.sourceUrl.toLowerCase();
    const title = params.title.toLowerCase();
    const desc = (params.description || '').toLowerCase();
    const fullText = `${title} ${desc}`;

    // 1. Non-Revenue Feeds Routing
    for (const [domain, meta] of Object.entries(this.NON_REVENUE_DOMAINS)) {
      if (params.sourceDomain.includes(domain) || url.includes(domain)) {
        return {
          solverAllowed: false,
          classification: meta.classification,
          reason: meta.reason,
        };
      }
    }

    // Generic CVE Advisories check
    if (url.includes('github.com/advisories') && !params.fundingClass?.includes('VERIFIED')) {
      return {
        solverAllowed: false,
        classification: 'NON_REVENUE_FEED',
        reason: 'Generic CVE advisories are security intelligence signals, not funded payable bounties.',
      };
    }

    // 2. Grant / RFP Application Packet Gate
    for (const kw of this.GRANT_KEYWORDS) {
      if (fullText.includes(kw)) {
        return {
          solverAllowed: false,
          classification: 'GRANT_PACKET_NOT_BOUNTY',
          reason: `Rejected: Opportunity is a grant/RFP application packet ('${kw}'), not a funded work task.`,
        };
      }
    }

    // 3. Reward Amount Validation
    if (params.rewardAmount <= 0) {
      return {
        solverAllowed: false,
        classification: 'NON_REVENUE_FEED',
        reason: 'Zero payable reward value ($0.00). Prohibited from solver pipeline.',
      };
    }

    // 4. GitHub Issue & Repository Validity
    const githubMatch = params.sourceUrl.match(/github\.com\/([^/]+)\/([^/]+)\/issues\/([0-9]+)/i);
    if (githubMatch) {
      const [, owner, repo, issueNumberStr] = githubMatch;
      const ownerRepo = `${owner.toLowerCase()}/${repo.toLowerCase()}`;

      // 4a. Toy / Spam / Benchmark Playground Check
      if (this.PLAYGROUND_REPOS.has(ownerRepo) || repo.toLowerCase().includes('agent-playground') || repo.toLowerCase().includes('slopstation')) {
        return {
          solverAllowed: false,
          classification: 'TOY_SPAM_PLAYGROUND',
          reason: `Rejected: Repository '${ownerRepo}' is classified as a toy, test sandbox, or non-commercial meme repository.`,
        };
      }

      // 4b. Provider Escrow Verification for GitHub Opportunities
      // Every GitHub-hosted task MUST have verified provider-native escrow (Algora/Opire/Gitcoin).
      // Unconfirmed text labels or repos lacking provider escrow are strictly prohibited from AI spend.
      const hasVerifiedEscrow =
        params.fundingClass === 'PREFUNDED_VERIFIED' ||
        Boolean(params.providerBountyId && !params.providerBountyId.startsWith('SIM-'));

      if (!hasVerifiedEscrow) {
        return {
          solverAllowed: false,
          classification: 'FORK_UNVERIFIED_REWARD',
          reason: `Opportunity on ${ownerRepo} lacks verified provider-native reward ID or escrow binding. Unconfirmed text labels are prohibited from AI spend.`,
        };
      }

      // 4c. Live GitHub API Repository & Issue Verification
      try {
        const token = params.githubToken || process.env.GITHUB_TOKEN;
        const headers: Record<string, string> = {
          'User-Agent': 'Hunter-RevenueTruth/2.0',
          Accept: 'application/vnd.github.v3+json',
        };
        if (token) headers['Authorization'] = `token ${token}`;

        // Inspect repository metadata
        const repoRes = await fetch(`https://api.github.com/repos/${owner}/${repo}`, { headers });
        if (repoRes.ok) {
          const repoData = await repoRes.json();

          // Reject archived or disabled repos
          if (repoData.archived || repoData.disabled) {
            return {
              solverAllowed: false,
              classification: 'UPSTREAM_INACTIVE_OR_CLOSED',
              reason: `Repository ${ownerRepo} is archived or disabled upstream.`,
            };
          }

          // Even with escrow, reject archived, disabled, or low-activity personal forks
          const starCount = repoData.stargazers_count || 0;
          if (repoData.fork && starCount < 10) {
            return {
              solverAllowed: false,
              classification: 'FORK_UNVERIFIED_REWARD',
              reason: `Repository ${ownerRepo} is a low-activity personal fork without community standing.`,
            };
          }
        }

        // Inspect issue state
        const issueRes = await fetch(`https://api.github.com/repos/${owner}/${repo}/issues/${issueNumberStr}`, { headers });
        if (issueRes.ok) {
          const issueData = await issueRes.json();
          if (issueData.state !== 'open') {
            return {
              solverAllowed: false,
              classification: 'UPSTREAM_INACTIVE_OR_CLOSED',
              reason: `Upstream issue #${issueNumberStr} is already closed on GitHub.`,
            };
          }
          if (issueData.locked) {
            return {
              solverAllowed: false,
              classification: 'UPSTREAM_INACTIVE_OR_CLOSED',
              reason: `Upstream issue #${issueNumberStr} is locked by maintainers.`,
            };
          }
        }
      } catch (err: any) {
        console.warn(`[RevenueTruthGate] Warning verifying GitHub API: ${err.message}`);
      }
    }

    // 5. Superteam Listing Validation
    if (params.sourceDomain === 'superteam.fun' || url.includes('superteam.fun')) {
      // Must not be expired or zero reward
      if (params.rewardAmount < 5) {
        return {
          solverAllowed: false,
          classification: 'NON_REVENUE_FEED',
          reason: 'Superteam reward below minimum viable threshold ($5.00).',
        };
      }
    }

    return {
      solverAllowed: true,
      classification: 'PAYABLE_VERIFIED_BOUNTY',
      reason: 'Verified payable bounty scope with active repository and valid reward binding.',
    };
  }
}
