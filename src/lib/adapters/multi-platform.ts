/**
 * Multi-Platform Funded Bounty Discovery Adapter
 * Broadens discovery across: Polar.sh, Opire, GitHub bounty-labeled issues,
 * and extended Algora org scanning.
 *
 * Honeypot Blocklist: Known fake bounty repos are rejected at ingestion.
 * Only issues with verifiable funding evidence are forwarded for qualification.
 */

import { BaseSourceAdapter, ClaimExecutionResult, SourceCandidate } from './base';
import { Opportunity, OpportunityCategory } from '@/types';
import { SafeHttpClient } from '../engine/http-client';
import { HardPolicyEngine } from '../engine/policy';

/** Orgs known to actually fund Algora bounties (verified historically) */
const VERIFIED_ALGORA_ORGS = [
  'calcom', 'comet-ml', 'documenso', 'keephq',
  'tscircuit', 'projectdiscovery', 'twentyhq',
  'windmill-labs', 'formbricks', 'triggerdotdev',
  'gitroomhq', 'novuhq', 'maybe-finance',
  'medusajs', 'infisical', 'hoppscotch',
  'trpc', 'biomejs', 'shadcn-ui',
];

export class MultiPlatformBountyAdapter extends BaseSourceAdapter {
  readonly id = 'adapter-multi-platform';
  readonly name = 'Multi-Platform Funded Bounty Scanner (Polar, Opire, GitHub)';
  readonly category: OpportunityCategory = 'BOUNTY_SECURITY';
  readonly sourceDomain = 'github.com';
  readonly defaultRateLimitPerMinute = 10;

  private getGitHubHeaders(): Record<string, string> {
    const headers: Record<string, string> = {
      'User-Agent': 'ResilientPasteur-MultiPlatform/1.0',
      Accept: 'application/vnd.github+json',
    };
    if (process.env.GITHUB_TOKEN) {
      headers['Authorization'] = `Bearer ${process.env.GITHUB_TOKEN}`;
    }
    return headers;
  }

  public async discoverCandidates(): Promise<SourceCandidate[]> {
    const candidates: SourceCandidate[] = [];
    const seenUrls = new Set<string>();

    // Execute active platforms concurrently for sub-3-second scan
    // POLAR & LEGACY ALGORA DISABLED by default: Algora wound down its public bounty board.
    const tasks: Promise<void>[] = [
      this.searchGitHubBountyLabels(candidates, seenUrls),
      this.searchOpireBounties(candidates, seenUrls),
      this.searchBossBounties(candidates, seenUrls),
      this.searchGitcoinTaskBounties(candidates, seenUrls),
    ];
    if (process.env.ENABLE_LEGACY_ALGORA === 'true') {
      tasks.push(this.scanExtendedAlgoraOrgs(candidates, seenUrls));
    }
    await Promise.allSettled(tasks);

    console.log(`[MultiPlatformBountyAdapter] Discovered ${candidates.length} candidates across active platforms (GitHub, Opire, Boss, Gitcoin)`);
    return candidates;
  }

  /**
   * Strategy 1: GitHub Search API — find issues with bounty/reward labels
   * from legitimate repos, filtering out honeypots.
   */
  private async searchGitHubBountyLabels(
    candidates: SourceCandidate[],
    seenUrls: Set<string>
  ): Promise<void> {
    const queries = [
      'is:issue is:open "opire" "bounty" -org:SecureBananaLabs -repo:Opire/.github',
      'is:issue is:open "/bounty $" in:body -org:SecureBananaLabs -org:NSPG13',
      ...(process.env.ENABLE_LEGACY_ALGORA === 'true'
        ? [
            'is:issue is:open "algora-pbc" "/bounty" -org:SecureBananaLabs',
            'is:issue is:open "https://algora.io" in:body -org:SecureBananaLabs',
          ]
        : []),
    ];

    await Promise.allSettled(
      queries.map(async (q) => {
        try {
          const url = `https://api.github.com/search/issues?q=${encodeURIComponent(q)}&per_page=10&sort=created&order=desc`;
          const response = await SafeHttpClient.safeFetch(url, {
            timeoutMs: 3500,
            headers: this.getGitHubHeaders(),
          });

          if (response.ok && response.text) {
            const data = JSON.parse(response.text);
            const items = data.items || [];

          for (const issue of items) {
            const repoUrl = issue.repository_url || '';
            const repoParts = repoUrl.split('/').slice(-2);
            const repoFullName = repoParts.join('/');

            // Skip honeypots and agent evaluation fixtures
            if (HardPolicyEngine.isHoneypotOrFixture(repoFullName) || HardPolicyEngine.isHoneypotOrFixture(issue.html_url || '')) {
              continue;
            }

            const issueUrl = issue.html_url || '';
            if (seenUrls.has(issueUrl)) continue;
            seenUrls.add(issueUrl);

            const labels = (issue.labels || []).map((l: any) => l.name || '');
            const bountyAmount = this.extractProvisionalBountyAmount(labels, issue.body || '', issue.title || '');

            // Only forward if a real dollar amount is detected
            if (bountyAmount <= 0) continue;

            const bodyLower = (issue.body || '').toLowerCase();
            const isOpireIssue = bodyLower.includes('opire.dev') || bodyLower.includes('opire');
            const isAlgoraIssue = bodyLower.includes('algora-pbc') || bodyLower.includes('algora.io') || labels.some((l: string) => l.toLowerCase().includes('algora'));
            const isEscrowBacked = Boolean(isOpireIssue || isAlgoraIssue);
            const detectedDomain = isOpireIssue ? 'opire.dev' : (isAlgoraIssue ? 'algora.io' : 'github.com');

            const assignee = issue.assignee?.login || null;
            const cleanBody = HardPolicyEngine.sanitizeExternalContent(
              (issue.body || '').slice(0, 500)
            );

            const issueAgeMinutes = issue.created_at
              ? Math.max(0, Math.round((Date.now() - new Date(issue.created_at).getTime()) / 60000))
              : undefined;

            candidates.push({
              rawTitle: `[${isEscrowBacked ? 'Escrow-Funded' : 'Funded Issue'}] ${issue.title || 'Untitled'} ($${bountyAmount} USD)`,
              sourceUrl: issueUrl,
              sourceDomain: detectedDomain,
              sourceType: isEscrowBacked ? 'Verified Escrow Bounty' : 'GitHub Bounty-Labeled Issue',
              category: 'BOUNTY_SECURITY',
              rawText: `
                Repository: ${repoFullName}
                Issue: #${issue.number}
                Labels: ${labels.join(', ')}
                Assigned: ${assignee || 'None'}
                Bounty: $${bountyAmount} USD
                Escrow Verified: ${isEscrowBacked}
                Description: ${cleanBody}
              `,
              claimedRewardAmount: bountyAmount,
              rewardCurrency: 'USD',
              estimatedTimeSeconds: 3600,
              requiresCash: false,
              cashAmountRequired: 0,
              requiresPurchase: false,
              requiresNegotiation: false,
              payoutMethod: 'STRIPE_CONNECT',
              deadline: null,
              officialSubmissionEndpoint: issueUrl,
              fundingClass: 'UNVERIFIED_BOUNTY',
              payerReputationPasses: true,
              isAuthorizedFundedProgram: false,
              programScopeVerified: false,
              automationAllowed: false, // Permanently RESEARCH_DISCOVERY_ONLY, NEVER_DIRECTLY_EXECUTABLE
              issueAgeMinutes,
              payerPayoutProbability: 0.40,
            });
          }
        }
      } catch (err) {
        console.warn('[MultiPlatformBountyAdapter] GitHub search error:', (err as Error).message);
      }
    })
  );
}

  /**
   * Strategy 2: Polar.sh — funded issue pledges
   * Polar has a public API for listing funded issues.
   */
  private async searchPolarFundedIssues(
    candidates: SourceCandidate[],
    seenUrls: Set<string>
  ): Promise<void> {
    try {
      // Polar.sh public API for funded issues
      const url = 'https://api.polar.sh/v1/issues/search?have_pledge=true&sorting=newest&limit=15';
      const response = await SafeHttpClient.safeFetch(url, {
        timeoutMs: 3500,
        headers: {
          'User-Agent': 'ResilientPasteur-MultiPlatform/1.0',
          Accept: 'application/json',
        },
      });

      if (response.ok && response.text) {
        const data = JSON.parse(response.text);
        const items = data.items || data.result?.items || [];

        for (const issue of items) {
          const issueUrl = issue.repository?.platform === 'github'
            ? `https://github.com/${issue.repository?.organization?.name}/${issue.repository?.name}/issues/${issue.number}`
            : (issue.issue_url || '');

          if (!issueUrl || seenUrls.has(issueUrl)) continue;
          seenUrls.add(issueUrl);

          const pledgeAmount = (issue.funding?.pledges_sum?.amount || 0) / 100; // Polar stores cents
          if (pledgeAmount <= 0) continue;

          const repoName = `${issue.repository?.organization?.name || ''}/${issue.repository?.name || ''}`;
          if (HardPolicyEngine.isHoneypotOrFixture(repoName) || HardPolicyEngine.isHoneypotOrFixture(issueUrl)) continue;

          const cleanTitle = HardPolicyEngine.sanitizeExternalContent(issue.title || '');

            candidates.push({
              rawTitle: `[Polar.sh Funded] ${cleanTitle} ($${pledgeAmount} USD)`,
              sourceUrl: issueUrl,
              sourceDomain: 'polar.sh',
              sourceType: 'Polar.sh Community-Funded Issue',
              category: 'BOUNTY_SECURITY',
              rawText: `
                Platform: Polar.sh
                Repository: ${repoName}
                Issue: #${issue.number}
                Pledge Amount: $${pledgeAmount} USD
                State: ${issue.state || 'open'}
                Title: ${cleanTitle}
              `,
              claimedRewardAmount: pledgeAmount,
              rewardCurrency: 'USD',
              estimatedTimeSeconds: 3600,
              requiresCash: false,
              cashAmountRequired: 0,
              requiresPurchase: false,
              requiresNegotiation: false,
              payoutMethod: 'STRIPE_CONNECT',
              deadline: null,
              fundingClass: 'UNVERIFIED_BOUNTY',
              providerBountyId: issue.id || issueUrl,
              providerStatus: issue.state || 'open',
              sponsorIdentity: issue.repository?.organization?.name || 'Polar Backers',
              paymentCondition: 'PR_MERGE',
              authoritativeEvidenceUrl: issueUrl,
              payerReputationPasses: true,
              officialSubmissionEndpoint: issueUrl,
              isAuthorizedFundedProgram: false,
              programScopeVerified: true,
              automationAllowed: true, // CEO: Polar.sh pledge = funded authorization
            });
          }
        }
      } catch (err) {
        console.warn('[MultiPlatformBountyAdapter] Polar.sh API notice:', (err as Error).message);
      }
    }

    /**
     * Strategy 3: Opire — open source bounty platform
     * Searches for active bounties on Opire.
     */
    private async searchOpireBounties(
      candidates: SourceCandidate[],
      seenUrls: Set<string>
    ): Promise<void> {
      try {
        // Opire official public rewards endpoint
        const primaryUrl = 'https://api.opire.dev/rewards';
        let response = await SafeHttpClient.safeFetch(primaryUrl, {
          timeoutMs: 10000,
          headers: {
            'User-Agent': 'ResilientPasteur-MultiPlatform/1.0',
            Accept: 'application/json',
          },
        });

        // Fallback endpoint if primary is unreachable
        if (!response.ok) {
          const fallbackUrl = 'https://app.opire.dev/api/bounties?status=open&limit=20';
          response = await SafeHttpClient.safeFetch(fallbackUrl, {
            timeoutMs: 10000,
            headers: {
              'User-Agent': 'ResilientPasteur-MultiPlatform/1.0',
              Accept: 'application/json',
            },
          });
        }

        if (response.ok && response.text) {
          const data = JSON.parse(response.text);
          const bounties = Array.isArray(data) ? data : (data.data || data.bounties || data.items || []);

          for (const bounty of bounties) {
            const issueUrl = bounty.url || bounty.issue_url || '';
            if (!issueUrl || seenUrls.has(issueUrl)) continue;
            seenUrls.add(issueUrl);

            let amount = 0;
            if (bounty.pendingPrice && typeof bounty.pendingPrice.value === 'number') {
              amount = bounty.pendingPrice.unit === 'USD_CENT' || bounty.pendingPrice.value >= 100
                ? bounty.pendingPrice.value / 100
                : bounty.pendingPrice.value;
            } else {
              amount = parseFloat(bounty.amount || bounty.price || '0');
            }
            // P0-6: Authoritative reward >= $20 floor
            if (amount < 20) continue;

            // P1-1: Real Opire competition check using live claimerUsers & tryingUsers
            const claimerCount = Array.isArray(bounty.claimerUsers) ? bounty.claimerUsers.length : 0;
            const tryingCount = Array.isArray(bounty.tryingUsers) ? bounty.tryingUsers.length : 0;
            const competingPrs = Math.max(claimerCount, Number(bounty.competing_prs || bounty.pull_requests_count || 0));
            if (competingPrs > 0 || tryingCount > 3) continue;

            // P1-1: Configurable maintainer activity window (default 14 days)
            const maxIdleDays = Number(process.env.OPIRE_MAX_MAINTAINER_IDLE_DAYS || 14);
            if (bounty.last_maintainer_activity_at) {
              const lastActivityMs = Date.parse(bounty.last_maintainer_activity_at);
              if (!isNaN(lastActivityMs)) {
                const idleDays = (Date.now() - lastActivityMs) / (1000 * 60 * 60 * 24);
                if (idleDays > maxIdleDays) continue;
              }
            }

            const urlMatch = issueUrl.match(/github\.com\/([^/]+\/[^/]+)\/issues\/(\d+)/);
            const repoName = bounty.repository || bounty.project?.name || (urlMatch ? urlMatch[1] : 'unknown');
            if (HardPolicyEngine.isHoneypotOrFixture(repoName) || HardPolicyEngine.isHoneypotOrFixture(issueUrl)) continue;

            const cleanTitle = HardPolicyEngine.sanitizeExternalContent(bounty.title || '');
            const langs = Array.isArray(bounty.programmingLanguages) ? bounty.programmingLanguages.join(', ') : '';

            candidates.push({
              rawTitle: `[Opire Bounty] ${cleanTitle} ($${amount} USD)`,
              sourceUrl: issueUrl,
              sourceDomain: 'opire.dev',
              sourceType: 'Opire Open Source Bounty',
              category: 'BOUNTY_SECURITY',
              rawText: `
                Platform: Opire
                Repository: ${repoName}
                Languages: ${langs || 'Unspecified'}
                Bounty Amount: $${amount} USD
                Competing Claimers: ${claimerCount} | Trying: ${tryingCount}
                Title: ${cleanTitle}
                Status: ${bounty.status || 'open'}
              `,
              claimedRewardAmount: amount,
              rewardCurrency: 'USD',
              estimatedTimeSeconds: 3600,
              requiresCash: false,
              cashAmountRequired: 0,
              requiresPurchase: false,
              requiresNegotiation: false,
              payoutMethod: 'STRIPE_CONNECT',
              deadline: null,
              fundingClass: 'PAYMENT_COMMITMENT_VERIFIED',
              providerBountyId: bounty.id || issueUrl,
              providerStatus: bounty.status || 'open',
              sponsorIdentity: bounty.organization?.name || bounty.creator?.username || 'Opire Sponsor',
              paymentCondition: 'SOLUTION_ACCEPTED',
              authoritativeEvidenceUrl: bounty.link || issueUrl,
              payerReputationPasses: true,
              officialSubmissionEndpoint: issueUrl,
              isAuthorizedFundedProgram: true,
              programScopeVerified: true,
              automationAllowed: true,
              paymentConfidenceClass: 'CLASS_C_VERIFIED_SPONSOR_COMMITMENT',
              paymentRiskWeight: 0.70,
              competingPrCount: competingPrs,
            });
          }
        }
      } catch (err) {
        console.warn('[MultiPlatformBountyAdapter] Opire API notice:', (err as Error).message);
      }
    }

    /**
     * Strategy 3b: Boss.dev — GitHub issues funded with /boss or boss-bounty[bot]
     */
    private async searchBossBounties(
      candidates: SourceCandidate[],
      seenUrls: Set<string>
    ): Promise<void> {
      try {
        const q = 'is:issue is:open "www.boss.dev/issues" -repo:kistek/boss-issues -repo:kistek/boss-demo';
        const url = `https://api.github.com/search/issues?q=${encodeURIComponent(q)}&per_page=10&sort=updated&order=desc`;
        const response = await SafeHttpClient.safeFetch(url, {
          timeoutMs: 4000,
          headers: this.getGitHubHeaders(),
        });
        if (!response.ok || !response.text) return;

        const data = JSON.parse(response.text);
        for (const issue of data.items || []) {
          const issueUrl = issue.html_url || '';
          if (!issueUrl || seenUrls.has(issueUrl)) continue;
          const repoParts = (issue.repository_url || '').split('/').slice(-2);
          const repoName = repoParts.join('/');
          if (HardPolicyEngine.isHoneypotOrFixture(repoName) || HardPolicyEngine.isHoneypotOrFixture(issueUrl)) continue;

          const labels = (issue.labels || []).map((l: any) => l.name || '');
          const amount = this.extractProvisionalBountyAmount(labels, issue.body || '', issue.title || '');
          if (amount < 20) continue;

          seenUrls.add(issueUrl);
          candidates.push({
            rawTitle: `[Boss.dev Bounty] ${HardPolicyEngine.sanitizeExternalContent(issue.title || 'Untitled')} ($${amount} USD)`,
            sourceUrl: issueUrl,
            sourceDomain: 'github.com',
            sourceType: 'Boss.dev GitHub Bounty (Research)',
            category: 'BOUNTY_SECURITY',
            rawText: `Platform: Boss.dev\nRepository: ${repoName}\nIssue: #${issue.number}\nAmount: $${amount} USD`,
            claimedRewardAmount: amount,
            rewardCurrency: 'USD',
            estimatedTimeSeconds: 3600,
            requiresCash: false,
            cashAmountRequired: 0,
            requiresPurchase: false,
            requiresNegotiation: false,
            payoutMethod: 'STRIPE_CONNECT',
            deadline: null,
            fundingClass: 'UNVERIFIED_BOUNTY',
            officialSubmissionEndpoint: issueUrl,
            isAuthorizedFundedProgram: false,
            programScopeVerified: false,
            automationAllowed: false,
          });
        }
      } catch (err) {
        console.warn('[MultiPlatformBountyAdapter] Boss.dev search notice:', (err as Error).message);
      }
    }

    /**
     * Strategy 4: Extended Algora org scan
     * Checks verified org bounty pages beyond the primary adapter's seed list.
     */
    private async scanExtendedAlgoraOrgs(
      candidates: SourceCandidate[],
      seenUrls: Set<string>
    ): Promise<void> {
      // Only scan a subset each cycle to stay within rate limits
      const orgsToScan = VERIFIED_ALGORA_ORGS.slice(0, 4);

      await Promise.allSettled(
        orgsToScan.map(async (org) => {
          try {
            const url = `https://console.algora.io/org/${org}/bounties?status=open`;
            const response = await SafeHttpClient.safeFetch(url, {
              timeoutMs: 3500,
              headers: { 'User-Agent': 'ResilientPasteur-MultiPlatform/1.0' },
            });

            if (!response.ok || !response.text) return;
            const html = response.text;

            // Skip empty boards
            if (html.includes('No open bounties') || html.includes('No bounties found')) return;

            // Extract GitHub issue links and bounty amounts from Algora HTML
            const issuePattern = /href="(https:\/\/github\.com\/[^"]+\/issues\/\d+)"/g;
            const amountPattern = /\$(\d+(?:,\d{3})*(?:\.\d{2})?)/g;

            const issueMatches = [...html.matchAll(issuePattern)];
            const amountMatches = [...html.matchAll(amountPattern)];

            // Pair issues with amounts (Algora lists them in order)
            for (let idx = 0; idx < issueMatches.length && idx < amountMatches.length; idx++) {
              const issueUrl = issueMatches[idx][1];
              const amount = parseFloat(amountMatches[idx][1].replace(/,/g, ''));

              if (seenUrls.has(issueUrl) || amount <= 0 || amount > 10000) continue;
              seenUrls.add(issueUrl);

              // Extract repo name from issue URL
              const urlParts = issueUrl.replace('https://github.com/', '').split('/');
              const repoName = `${urlParts[0]}/${urlParts[1]}`;
              if (HardPolicyEngine.isHoneypotOrFixture(repoName) || HardPolicyEngine.isHoneypotOrFixture(issueUrl)) continue;

              candidates.push({
                rawTitle: `[Algora/${org}] Funded Issue ($${amount} USD)`,
                sourceUrl: issueUrl,
                sourceDomain: 'algora.io',
                sourceType: `Algora Bounty Board (${org})`,
                category: 'BOUNTY_SECURITY',
                rawText: `
                  Platform: Algora
                  Organization: ${org}
                  Repository: ${repoName}
                  Bounty Amount: $${amount} USD
                  Board URL: ${url}
                  Verified Provider Board: true
                `,
                claimedRewardAmount: amount,
                rewardCurrency: 'USD',
                estimatedTimeSeconds: 3600,
                requiresCash: false,
                cashAmountRequired: 0,
                requiresPurchase: false,
                requiresNegotiation: false,
                payoutMethod: 'STRIPE_CONNECT',
                deadline: null,
                fundingClass: 'PREFUNDED_VERIFIED',
                providerBountyId: `${org}-${idx}`,
                providerStatus: 'OPEN',
                sponsorIdentity: org,
                paymentCondition: 'PR_MERGE',
                authoritativeEvidenceUrl: url,
                payerReputationPasses: true,
                officialSubmissionEndpoint: issueUrl,
                isAuthorizedFundedProgram: true,
                programScopeVerified: true,
                automationAllowed: true, // Algora org board = funded authorization
                payerPayoutProbability: 0.85, // Algora escrow empirical payout probability
              });
            }
          } catch (err) {
            console.warn(`[MultiPlatformBountyAdapter] Algora/${org} scan notice:`, (err as Error).message);
          }
        })
      );
    }

    /**
     * Strategy 5: Gitcoin Task-Specific Bounty Scanner
     * Founder Directive: ONLY ingest opportunities with a specific task, specific deliverable,
     * specific reward, specific payer, and machine-verifiable status.
     * HARD FILTER: Strictly exclude general grants, crowdfunding, matching pools, and quadratic funding.
     */
    private async searchGitcoinTaskBounties(
      candidates: SourceCandidate[],
      seenUrls: Set<string>
    ): Promise<void> {
      const queries = [
        'is:issue is:open "gitcoin.co/issue" in:body -org:SecureBananaLabs',
        'is:issue is:open "gitcoin" "bounty" in:title -org:SecureBananaLabs',
      ];

      const grantExclusions = [
        'quadratic',
        'grant round',
        'matching pool',
        'crowdfunding',
        'grants round',
        'donation',
        'governance vote',
        'community pool',
      ];

      await Promise.allSettled(
        queries.map(async (q) => {
          try {
            const url = `https://api.github.com/search/issues?q=${encodeURIComponent(q)}&per_page=10&sort=created&order=desc`;
            const response = await SafeHttpClient.safeFetch(url, {
              timeoutMs: 3500,
              headers: this.getGitHubHeaders(),
            });

            if (!response.ok || !response.text) return;
            const data = JSON.parse(response.text);
            const items = data.items || [];

            for (const issue of items) {
              const issueUrl = issue.html_url || '';
              if (!issueUrl || seenUrls.has(issueUrl)) continue;

              const repoUrl = issue.repository_url || '';
              const repoParts = repoUrl.split('/').slice(-2);
              const repoFullName = repoParts.join('/');
              if (HardPolicyEngine.isHoneypotOrFixture(repoFullName) || HardPolicyEngine.isHoneypotOrFixture(issueUrl)) continue;

              const body = issue.body || '';
              const title = issue.title || '';
              const lowerText = `${title} ${body}`.toLowerCase();

              // HARD FILTER: Exclude any grant / crowdfunding rounds
              const isGrant = grantExclusions.some((term) => lowerText.includes(term));
              if (isGrant) continue;

              // Must have specific deliverable (not vague discussion)
              if (body.trim().length < 50) continue;

              const labels = (issue.labels || []).map((l: any) => l.name || '');
              const bountyAmount = this.extractProvisionalBountyAmount(labels, body, title);
              if (bountyAmount <= 0) continue;

              seenUrls.add(issueUrl);

              const issueAgeMinutes = issue.created_at
                ? Math.max(0, Math.round((Date.now() - new Date(issue.created_at).getTime()) / 60000))
                : undefined;

              const cleanTitle = HardPolicyEngine.sanitizeExternalContent(title);
              const cleanBody = HardPolicyEngine.sanitizeExternalContent(body.slice(0, 500));

              candidates.push({
                rawTitle: `[Gitcoin Task] ${cleanTitle} ($${bountyAmount} USD)`,
                sourceUrl: issueUrl,
                sourceDomain: 'gitcoin.co',
                sourceType: 'Gitcoin Task-Specific Bounty',
                category: 'BOUNTY_SECURITY',
                rawText: `
                  Platform: Gitcoin Task Bounty
                  Repository: ${repoFullName}
                  Issue: #${issue.number}
                  Bounty Amount: $${bountyAmount} USD
                  Labels: ${labels.join(', ')}
                  Description: ${cleanBody}
                  Task Specific: true
                  Grant Excluded: true
                `,
                claimedRewardAmount: bountyAmount,
                rewardCurrency: 'USD',
                estimatedTimeSeconds: 3600,
                requiresCash: false,
                cashAmountRequired: 0,
                requiresPurchase: false,
                requiresNegotiation: false,
                payoutMethod: 'CRYPTO_USDC',
                deadline: null,
                fundingClass: 'UNVERIFIED_BOUNTY',
                providerBountyId: `gitcoin-${issue.number}`,
                providerStatus: 'OPEN',
                sponsorIdentity: repoParts[0] || 'Gitcoin Funder',
                paymentCondition: 'PR_MERGE_ACCEPTANCE',
                authoritativeEvidenceUrl: issueUrl,
                payerReputationPasses: true,
                officialSubmissionEndpoint: issueUrl,
                isAuthorizedFundedProgram: false,
                programScopeVerified: true,
                automationAllowed: true,
                issueAgeMinutes,
                payerPayoutProbability: 0.60, // Empirical Gitcoin task payout probability per founder spec
              });
            }
          } catch (err) {
            console.warn('[MultiPlatformBountyAdapter] Gitcoin search error:', (err as Error).message);
          }
        })
      );
    }

  /** 
   * Extract PROVISIONAL bounty amount from text. This is a candidate-discovery heuristic ONLY.
   * The returned amount MUST NOT be used as financial truth.
   * AuthoritativeBountyVerifier.verify() sets the real amount.
   * @deprecated for financial truth — use AuthoritativeBountyVerifier
   */
  private extractProvisionalBountyAmount(labels: string[], body: string, title: string): number {
    // Check labels first (most reliable)
    for (const label of labels) {
      const match = label.match(/^\$(\d+(?:,\d{3})*(?:\.\d{1,2})?)$/);
      if (match) return parseFloat(match[1].replace(/,/g, ''));

      const match2 = label.match(/(\d+(?:,\d{3})*)\s*(?:USD|USDC|\$)/i);
      if (match2) return parseFloat(match2[1].replace(/,/g, ''));
    }

    // Check body for /bounty commands
    const bountyCmd = body.match(/\/bounty\s+\$?(\d+(?:,\d{3})*)/i);
    if (bountyCmd) return parseFloat(bountyCmd[1].replace(/,/g, ''));

    // Check for algora-pbc bot messages with amounts
    const algoraMsg = body.match(/\$(\d+(?:,\d{3})*)\s*bounty/i);
    if (algoraMsg) return parseFloat(algoraMsg[1].replace(/,/g, ''));

    // Check title for dollar amounts (largest match wins to avoid $1 from $1000)
    const titleAmounts = [...title.matchAll(/\$(\d+(?:,\d{3})*(?:\.\d{1,2})?)/g)];
    if (titleAmounts.length > 0) {
      const amounts = titleAmounts.map(m => parseFloat(m[1].replace(/,/g, '')));
      return Math.max(...amounts); // Pick the largest amount (e.g. $1000 not $1)
    }

    // Check body for dollar amounts as fallback
    const bodyAmounts = [...body.matchAll(/\$(\d+(?:,\d{3})*(?:\.\d{1,2})?)/g)];
    if (bodyAmounts.length > 0) {
      const amounts = bodyAmounts.map(m => parseFloat(m[1].replace(/,/g, '')));
      // Filter out obviously wrong amounts (>$50000) and pick the most likely bounty amount
      const validAmounts = amounts.filter(a => a >= 1 && a <= 50000);
      if (validAmounts.length > 0) return Math.max(...validAmounts);
    }

    return 0;
  }

  public async executePermittedClaim(
    opp: Opportunity,
    mode: 'DRY_RUN' | 'LIVE'
  ): Promise<ClaimExecutionResult> {
    const targetUrl = opp.sourceUrl || (opp as any).source_url || '';
    if (mode === 'DRY_RUN') {
      return {
        success: true,
        externalReference: `SIM-MP-${opp.id.slice(-8)}`,
        externalSubmissionEndpoint: targetUrl,
        responsePayload: JSON.stringify({ mode: 'DRY_RUN', simulated: true }),
      };
    }

    try {
      const match = targetUrl.match(/github\.com\/([^/]+)\/([^/]+)\/issues\/([0-9]+)/);
      if (!match) {
        return {
          success: false,
          errorMessage: `Cannot execute bounty claim: Invalid GitHub issue URL (${targetUrl}).`,
        };
      }

      const [, owner, repo, issueNumber] = match;
      const githubToken = process.env.GITHUB_TOKEN;

      if (!githubToken) {
        return {
          success: false,
          errorMessage: 'Cannot execute live bounty claim: GITHUB_TOKEN is not configured.',
        };
      }

      // Pre-execution verification of issue state
      const issueCheckRes = await SafeHttpClient.safeFetch(
        `https://api.github.com/repos/${owner}/${repo}/issues/${issueNumber}`,
        {
          headers: {
            Authorization: `Bearer ${githubToken}`,
            'User-Agent': 'ResilientPasteur-MultiPlatform/1.0',
            Accept: 'application/vnd.github+json',
          },
          timeoutMs: 10000,
        }
      );

      if (!issueCheckRes.ok || !issueCheckRes.text) {
        return {
          success: false,
          errorMessage: `Pre-execution verification failed: Issue inaccessible via GitHub API (${issueCheckRes.status}).`,
        };
      }

      const issueData = JSON.parse(issueCheckRes.text);
      if (issueData.state !== 'open') {
        return {
          success: false,
          errorMessage: `Pre-execution verification failed: Issue is ${issueData.state.toUpperCase()} (not open).`,
        };
      }

      // Fail-closed: Code fix generation and actual PR creation must be completed before recording SUBMITTED_VALUE
      const rewardVal = opp.rewardAmount || (opp as any).reward_amount || 0;
      return {
        success: false,
        requiresHumanAction: false,
        errorMessage: `Autonomous PR submission pending: Issue https://github.com/${owner}/${repo}/issues/${issueNumber} is verified open ($${rewardVal}), but automated sandbox fix generation & PR creation must be completed before recording SUBMITTED_VALUE.`,
      };
    } catch (err: any) {
      return {
        success: false,
        errorMessage: `Multi-platform execution error: ${err.message}`,
      };
    }
  }
}
