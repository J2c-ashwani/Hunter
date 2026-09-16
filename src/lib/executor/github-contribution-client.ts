/**
 * GitHub Contribution Client (Privilege Separated — Operates OUTSIDE Sandbox)
 * System: Autonomous Zero-Cash Internet Opportunity Hunter & Cash Capture Agent
 *
 * Responsibilities:
 * 1. Executes strictly after TestRunner and DiffSafetyAuditor have certified PATCH_VERIFIED.
 * 2. Uses GITHUB_TOKEN from secure host environment.
 * 3. Forks target repository, pushes isolated branch, and opens upstream Pull Request.
 * 4. Verifies authoritative GitHub API response before returning PullRequestProof.
 */

import { SafeHttpClient } from '../engine/http-client';
import { SandboxManager } from './sandbox-manager';
import { PullRequestProof } from '@/types';

export interface ContributionOptions {
  workspaceDir: string;
  upstreamOwner: string;
  upstreamRepo: string;
  issueNumber: number;
  commitMessage: string;
  prTitle: string;
  prBody: string;
  contributorName?: string;
  contributorEmail?: string;
  baseBranch?: string;
}

export class GitHubContributionClient {
  /**
   * Forks upstream repo, pushes dedicated branch to fork, and creates genuine upstream Pull Request.
   */
  public static async createPullRequest(
    options: ContributionOptions,
    githubToken?: string
  ): Promise<{
    success: boolean;
    proof?: PullRequestProof;
    error?: string;
  }> {
    const token = githubToken || process.env.GITHUB_TOKEN;
    if (!token) {
      return {
        success: false,
        error: 'AUTH_REQUIRED: GITHUB_TOKEN is not configured in host environment.',
      };
    }

    const {
      workspaceDir,
      upstreamOwner,
      upstreamRepo,
      issueNumber,
      commitMessage,
      prTitle,
      prBody,
      contributorName = process.env.GIT_AUTHOR_NAME || 'Ashwani Kumar',
      contributorEmail = process.env.GIT_AUTHOR_EMAIL || 'join2campus@gmail.com',
    } = options;

    const headers: Record<string, string> = {
      Authorization: `Bearer ${token}`,
      'User-Agent': 'ResilientPasteur-FundedWorkExecutor/2.0',
      Accept: 'application/vnd.github+json',
      'Content-Type': 'application/json',
    };

    try {
      // 1. Get authenticated user's GitHub username
      const userRes = await SafeHttpClient.safeFetch('https://api.github.com/user', { headers });
      if (!userRes.ok || !userRes.text) {
        return {
          success: false,
          error: `GitHub API authentication failed (${userRes.status}): ${userRes.text?.slice(0, 200)}`,
        };
      }
      const userData = JSON.parse(userRes.text);
      const authUser = userData.login;

      // 2. Ensure Fork exists on user's account
      let forkOwner = authUser;
      const forkCheckRes = await SafeHttpClient.safeFetch(`https://api.github.com/repos/${authUser}/${upstreamRepo}`, {
        headers,
      });

      if (!forkCheckRes.ok) {
        // Fork upstream repo
        const forkCreateRes = await SafeHttpClient.safeFetch(
          `https://api.github.com/repos/${upstreamOwner}/${upstreamRepo}/forks`,
          {
            method: 'POST',
            headers,
            body: JSON.stringify({ default_branch_only: true }),
          }
        );
        if (!forkCreateRes.ok && forkCreateRes.status !== 202) {
          return {
            success: false,
            error: `Failed to fork repository ${upstreamOwner}/${upstreamRepo}: ${forkCreateRes.text?.slice(0, 200)}`,
          };
        }
        // Poll for fork readiness (up to 60 seconds)
        let forkReady = false;
        for (let i = 0; i < 30; i++) {
          await new Promise((r) => setTimeout(r, 2000));
          const checkReady = await SafeHttpClient.safeFetch(`https://api.github.com/repos/${authUser}/${upstreamRepo}`, {
            headers,
          });
          if (checkReady.ok) {
            forkReady = true;
            break;
          }
        }
        if (!forkReady) {
          return {
            success: false,
            error: `Fork of ${upstreamOwner}/${upstreamRepo} was created but did not become ready within 60s.`,
          };
        }
      }

      // 3. Configure Git credentials for pushing branch
      const branchName = `bounty/issue-${issueNumber}-${Date.now().toString(36)}`;
      const forkPushUrl = `https://x-access-token:${token}@github.com/${authUser}/${upstreamRepo}.git`;

      // Set git author identity in workspace
      await SandboxManager.execute('git', ['config', 'user.name', contributorName], { cwd: workspaceDir });
      await SandboxManager.execute('git', ['config', 'user.email', contributorEmail], { cwd: workspaceDir });

      // Create and checkout branch
      await SandboxManager.execute('git', ['checkout', '-b', branchName], { cwd: workspaceDir });

      // Stage and commit verified changes
      await SandboxManager.execute('git', ['add', '.'], { cwd: workspaceDir });
      const commitRes = await SandboxManager.execute('git', ['commit', '-m', commitMessage], { cwd: workspaceDir });
      if (commitRes.exitCode !== 0) {
        return {
          success: false,
          error: `Git commit failed: ${commitRes.stderr || commitRes.stdout}`,
        };
      }

      // Get commit SHA
      const shaRes = await SandboxManager.execute('git', ['rev-parse', 'HEAD'], { cwd: workspaceDir });
      const commitSha = shaRes.stdout.trim();

      // Push branch to fork
      const pushRes = await SandboxManager.execute('git', ['push', '-u', forkPushUrl, branchName], {
        cwd: workspaceDir,
        timeoutMs: 60000,
      });

      if (pushRes.exitCode !== 0) {
        return {
          success: false,
          error: `Failed to push branch ${branchName} to fork: ${pushRes.stderr || pushRes.stdout}`,
        };
      }

      // 4. Determine Upstream Base Branch
      let targetBase = options.baseBranch;
      if (!targetBase) {
        const repoMetaRes = await SafeHttpClient.safeFetch(
          `https://api.github.com/repos/${upstreamOwner}/${upstreamRepo}`,
          { headers, timeoutMs: 5000 }
        );
        if (repoMetaRes.ok && repoMetaRes.text) {
          try {
            const repoMeta = JSON.parse(repoMetaRes.text);
            targetBase = repoMeta.default_branch;
          } catch {
            // ignore
          }
        }
      }
      targetBase = targetBase || 'main';

      // Create Upstream Pull Request
      const prCreateRes = await SafeHttpClient.safeFetch(
        `https://api.github.com/repos/${upstreamOwner}/${upstreamRepo}/pulls`,
        {
          method: 'POST',
          headers,
          body: JSON.stringify({
            title: prTitle,
            body: prBody,
            head: `${authUser}:${branchName}`,
            base: targetBase,
          }),
        }
      );

      // If specified base failed, retry with 'main' or 'master'
      let finalPrData: any;
      if (!prCreateRes.ok && prCreateRes.text?.includes('base')) {
        const fallbackBases = ['main', 'master'].filter(b => b !== targetBase);
        let retryRes: any = null;
        for (const fb of fallbackBases) {
          retryRes = await SafeHttpClient.safeFetch(
            `https://api.github.com/repos/${upstreamOwner}/${upstreamRepo}/pulls`,
            {
              method: 'POST',
              headers,
              body: JSON.stringify({
                title: prTitle,
                body: prBody,
                head: `${authUser}:${branchName}`,
                base: fb,
              }),
            }
          );
          if (retryRes.ok && retryRes.text) break;
        }
        if (retryRes && retryRes.ok && retryRes.text) {
          finalPrData = JSON.parse(retryRes.text);
        } else {
          return {
            success: false,
            error: `GitHub API PR creation failed with base ${targetBase}: ${prCreateRes.text?.slice(0, 300)}`,
          };
        }
      } else if (prCreateRes.ok && prCreateRes.text) {
        finalPrData = JSON.parse(prCreateRes.text);
      } else {
        return {
          success: false,
          error: `GitHub API PR creation failed (${prCreateRes.status}): ${prCreateRes.text?.slice(0, 300)}`,
        };
      }

      // 5. Authoritative Validation: Must have genuine PR URL, numeric ID, and number
      if (!finalPrData.html_url || !finalPrData.id || !finalPrData.number) {
        return {
          success: false,
          error: 'AUTHORITATIVE_VERIFICATION_FAILED: GitHub response did not contain genuine html_url, id, or number.',
        };
      }

      const proof: PullRequestProof = {
        githubPrUrl: finalPrData.html_url,
        githubPrId: finalPrData.id,
        githubPrNumber: finalPrData.number,
        commitSha,
        forkOwner: authUser,
        forkRepo: upstreamRepo,
        branchName,
        merged: Boolean(finalPrData.merged),
        mergedAt: finalPrData.merged_at || null,
      };

      return {
        success: true,
        proof,
      };
    } catch (err: any) {
      return {
        success: false,
        error: `GitHub PR creation error: ${err.message}`,
      };
    }
  }

  /**
   * Immediate pre-flight check right before PR creation.
   * Ensures the issue is still open and not awarded/claimed while solving.
   */
  public static async verifyIssueFreshness(
    upstreamOwner: string,
    upstreamRepo: string,
    issueNumber: number,
    githubToken?: string
  ): Promise<{
    isOpen: boolean;
    isAwarded: boolean;
    reason?: string;
  }> {
    const token = githubToken || process.env.GITHUB_TOKEN;
    const headers: Record<string, string> = {
      'User-Agent': 'ResilientPasteur-PreFlightVerifier/1.0',
      Accept: 'application/vnd.github+json',
    };
    if (token) headers['Authorization'] = `Bearer ${token}`;

    try {
      const url = `https://api.github.com/repos/${upstreamOwner}/${upstreamRepo}/issues/${issueNumber}`;
      const res = await SafeHttpClient.safeFetch(url, { headers, timeoutMs: 8000 });
      if (!res.ok || !res.text) {
        return { isOpen: false, isAwarded: false, reason: `HTTP_${res.status}` };
      }
      const data = JSON.parse(res.text);
      const isOpen = data.state === 'open';
      const labels = Array.isArray(data.labels) ? data.labels.map((l: any) => (l.name || '').toLowerCase()) : [];
      const isAwarded = labels.some((l: string) => l.includes('rewarded') || l.includes('💰 rewarded')) ||
                        (data.body || '').toLowerCase().includes('bounty awarded') ||
                        (data.body || '').toLowerCase().includes('bounty claimed');

      return { isOpen, isAwarded };
    } catch (err: any) {
      return { isOpen: false, isAwarded: false, reason: err.message };
    }
  }

  /**
   * Authoritative check on an external Pull Request.
   * Returns merged status, review state, comments count, and maintainer feedback.
   */
  public static async verifyPullRequestStatus(
    upstreamOwner: string,
    upstreamRepo: string,
    prNumber: number,
    githubToken?: string
  ): Promise<{
    state: 'open' | 'closed';
    merged: boolean;
    mergedAt: string | null;
    commentsCount: number;
    maintainerFeedback?: string;
    hasBotClaimAck: boolean;
  }> {
    const token = githubToken || process.env.GITHUB_TOKEN;
    const headers: Record<string, string> = {
      'User-Agent': 'ResilientPasteur-PRVerifier/1.0',
      Accept: 'application/vnd.github+json',
    };
    if (token) headers['Authorization'] = `Bearer ${token}`;

    try {
      const url = `https://api.github.com/repos/${upstreamOwner}/${upstreamRepo}/pulls/${prNumber}`;
      const res = await SafeHttpClient.safeFetch(url, { headers, timeoutMs: 8000 });
      if (!res.ok || !res.text) {
        return { state: 'open', merged: false, mergedAt: null, commentsCount: 0, hasBotClaimAck: false };
      }
      const prData = JSON.parse(res.text);
      const state = prData.state === 'closed' ? 'closed' : 'open';
      const merged = Boolean(prData.merged || prData.merged_at);
      const mergedAt = prData.merged_at || null;
      const commentsCount = (prData.comments || 0) + (prData.review_comments || 0);

      // Check comments for maintainer feedback or Algora/Opire claim bot acknowledgement
      let hasBotClaimAck = false;
      let maintainerFeedback: string | undefined;

      if (commentsCount > 0) {
        const commentsUrl = `https://api.github.com/repos/${upstreamOwner}/${upstreamRepo}/issues/${prNumber}/comments`;
        const commentsRes = await SafeHttpClient.safeFetch(commentsUrl, { headers, timeoutMs: 8000 });
        if (commentsRes.ok && commentsRes.text) {
          const comments = JSON.parse(commentsRes.text);
          if (Array.isArray(comments) && comments.length > 0) {
            const lastComment = comments[comments.length - 1];
            maintainerFeedback = `[${lastComment.user?.login || 'Maintainer'}]: ${lastComment.body?.slice(0, 300)}`;
            hasBotClaimAck = comments.some((c: any) => 
              (c.user?.login || '').toLowerCase().includes('bot') || 
              (c.user?.login || '').toLowerCase().includes('algora') ||
              (c.body || '').toLowerCase().includes('bounty') ||
              (c.body || '').toLowerCase().includes('claim')
            );
          }
        }
      }

      return {
        state,
        merged,
        mergedAt,
        commentsCount,
        maintainerFeedback,
        hasBotClaimAck,
      };
    } catch (err: any) {
      return { state: 'open', merged: false, mergedAt: null, commentsCount: 0, hasBotClaimAck: false };
    }
  }

  /**
   * Pushes a revision commit to an existing Pull Request branch on the contributor fork.
   */
  public static async pushRevisionCommit(
    options: {
      workspaceDir: string;
      forkOwner: string;
      forkRepo: string;
      branchName: string;
      commitMessage: string;
      contributorName?: string;
      contributorEmail?: string;
    },
    githubToken?: string
  ): Promise<{ success: boolean; newHeadSha?: string; error?: string }> {
    const token = githubToken || process.env.GITHUB_TOKEN;
    if (!token) {
      return { success: false, error: 'AUTH_REQUIRED: GITHUB_TOKEN is not configured.' };
    }

    const {
      workspaceDir,
      forkOwner,
      forkRepo,
      branchName,
      commitMessage,
      contributorName = process.env.GIT_AUTHOR_NAME || 'Ashwani Kumar',
      contributorEmail = process.env.GIT_AUTHOR_EMAIL || 'join2campus@gmail.com',
    } = options;

    try {
      // 1. Configure Git author identity
      await SandboxManager.execute('git', ['config', 'user.name', contributorName], { cwd: workspaceDir });
      await SandboxManager.execute('git', ['config', 'user.email', contributorEmail], { cwd: workspaceDir });

      // 2. Stage all modified and new files
      await SandboxManager.execute('git', ['add', '.'], { cwd: workspaceDir });

      // 3. Commit revision
      const commitRes = await SandboxManager.execute('git', ['commit', '-m', commitMessage], { cwd: workspaceDir });
      if (commitRes.exitCode !== 0) {
        return { success: false, error: `Git commit failed during revision: ${commitRes.stderr || commitRes.stdout}` };
      }

      // 4. Get new head commit SHA
      const shaRes = await SandboxManager.execute('git', ['rev-parse', 'HEAD'], { cwd: workspaceDir });
      const newHeadSha = shaRes.stdout.trim();

      // 5. Push revision commit to fork branch
      const forkPushUrl = `https://x-access-token:${token}@github.com/${forkOwner}/${forkRepo}.git`;
      const pushRes = await SandboxManager.execute('git', ['push', forkPushUrl, branchName], {
        cwd: workspaceDir,
        timeoutMs: 60000,
      });

      if (pushRes.exitCode !== 0) {
        return { success: false, error: `Failed to push revision commit to ${branchName}: ${pushRes.stderr || pushRes.stdout}` };
      }

      return {
        success: true,
        newHeadSha,
      };
    } catch (err: any) {
      return {
        success: false,
        error: `pushRevisionCommit error: ${err.message}`,
      };
    }
  }
}
