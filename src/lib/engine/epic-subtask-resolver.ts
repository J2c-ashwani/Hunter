/**
 * Epic & Subtask Resolver + Hard PAYMENT_SCOPE_CONFIRMED Gate
 * System: Autonomous Revenue Opportunity Research Engine
 *
 * CEO MANDATORY INVARIANT:
 *   IF bounty is attached to parent Epic
 *   AND Hunter intends to solve only child task
 *   AND provider/maintainer has not explicitly allocated payment to that child
 *   THEN:
 *       PAYMENT_SCOPE_CONFIRMED = false
 *       spendAI = false
 */

export interface ChildSubtask {
  subtaskNumber: number;
  title: string;
  pathScope?: string;
  status: 'READY' | 'IN_PROGRESS' | 'BLOCKED' | 'UNKNOWN';
  dependencies: string[];
  allocatedRewardAmount?: number;
}

export interface EpicSubtaskResolution {
  isEpic: boolean;
  parentEpicNumber?: number;
  subtasks: ChildSubtask[];
  targetedSubtask?: ChildSubtask;
  paymentScope: 'SINGLE_TASK' | 'ENTIRE_EPIC' | 'EPIC-ANCHORED / SUBTASK ALLOCATION UNCONFIRMED' | 'SUBTASK_ALLOCATED';
  paymentScopeConfirmed: boolean;
  blockerReason?: string;
}

export class EpicSubtaskResolver {
  /**
   * Determine if an issue is an Epic and resolve child subtasks.
   * 
   * CEO MANDATORY INVARIANT:
   *   SINGLE ISSUE != AUTOMATIC PAYMENT_SCOPE_CONFIRMED.
   *   paymentScopeConfirmed = true ONLY IF provider bounty record exactly maps to
   *   repository + issue + amount + task scope.
   */
  /**
   * Canonicalize a repository string to strictly 'owner/repository'.
   * Handles URLs, trailing .git, extra slashes.
   * Rejects empty, single-segment (missing owner), or invalid repo identifiers.
   */
  public static canonicalizeRepo(repoStr?: string): { owner: string; repo: string; canonical: string } | null {
    if (!repoStr || typeof repoStr !== 'string') return null;
    let clean = repoStr.trim().toLowerCase();
    if (clean.includes('://') || clean.startsWith('github.com/') || clean.startsWith('www.github.com/')) {
      clean = clean.replace(/^(?:https?:\/\/)?(?:www\.)?github\.com\//i, '');
      clean = clean.replace(/^api\.github\.com\/repos\//i, '');
    }
    clean = clean.replace(/\.git$/i, '');
    clean = clean.replace(/^\/+|\/+$/g, '');

    const parts = clean.split('/').filter(Boolean);
    if (parts.length !== 2) return null;
    const [owner, repo] = parts;
    if (!owner || !repo) return null;
    return { owner, repo, canonical: `${owner}/${repo}` };
  }

  public static resolve(params: {
    issueNumber: number;
    issueTitle: string;
    issueBody: string;
    bountyAmount: number;
    intendedTargetScope?: string; // e.g. path or child issue number
    // CEO Directive 2: Provider mapping verification
    providerBountyVerified?: boolean;
    providerRepository?: string;
    targetRepository?: string;
    providerIssueNumber?: number;
    authoritativeRewardAmount?: number;
  }): EpicSubtaskResolution {
    const {
      issueNumber,
      issueTitle,
      issueBody,
      bountyAmount,
      intendedTargetScope,
      providerBountyVerified,
      providerRepository,
      targetRepository,
      providerIssueNumber,
      authoritativeRewardAmount,
    } = params;
    const lowerTitle = (issueTitle || '').toLowerCase();
    const lowerBody = (issueBody || '').toLowerCase();

    const isVerified = providerBountyVerified === true;
    const effectiveAmount = authoritativeRewardAmount ?? bountyAmount;
    const hasPositiveReward = effectiveAmount > 0;
    const issueMatches = Number.isInteger(providerIssueNumber) && providerIssueNumber === issueNumber;

    // CEO P0-1: Exact canonical owner/repo matching.
    // Suffix matching is forbidden. Both sides must canonicalize to owner/repo and match exactly.
    const canonProvider = EpicSubtaskResolver.canonicalizeRepo(providerRepository);
    const canonTarget = EpicSubtaskResolver.canonicalizeRepo(targetRepository);
    const repoMatches = Boolean(
      canonProvider &&
      canonTarget &&
      canonProvider.owner === canonTarget.owner &&
      canonProvider.repo === canonTarget.repo
    );

    const providerMappingValid = isVerified && hasPositiveReward && issueMatches && repoMatches;

    // 1. Detect if issue is an Epic / Umbrella task
    const isEpic = (
      /\b(?:epic|umbrella)\b/i.test(lowerTitle) ||
      /\b(?:epic|umbrella)\b/i.test(lowerBody) ||
      /- \[[ x]\]\s*#\d+/i.test(issueBody) ||
      /(?:ready to start now|blocked \(needs)/i.test(lowerBody)
    );

    if (!isEpic) {
      // CEO DIRECTIVE 2 & P0-1: SINGLE ISSUE != AUTOMATIC PAYMENT_SCOPE_CONFIRMED (FAIL-CLOSED)
      if (!providerMappingValid) {
        let reason = 'PAYMENT_SCOPE_UNCONFIRMED: ';
        if (!isVerified) {
          reason += 'Single issue does not have an authoritative provider bounty record mapping to this exact repository and issue.';
        } else if (!hasPositiveReward) {
          reason += `Authoritative reward amount is $${effectiveAmount} (must be > 0).`;
        } else if (!issueMatches) {
          reason += `Provider bounty record issue #${providerIssueNumber ?? 'MISSING'} does not match target issue #${issueNumber}.`;
        } else {
          reason += `Provider canonical repo '${canonProvider?.canonical ?? providerRepository ?? 'MISSING'}' does not exactly match target repo '${canonTarget?.canonical ?? targetRepository ?? 'MISSING'}'.`;
        }

        return {
          isEpic: false,
          subtasks: [],
          paymentScope: 'SINGLE_TASK',
          paymentScopeConfirmed: false,
          blockerReason: reason,
        };
      }

      return {
        isEpic: false,
        subtasks: [],
        paymentScope: 'SINGLE_TASK',
        paymentScopeConfirmed: true,
      };
    }

    // 2. Extract child subtasks from epic description
    const subtasks = this.extractChildSubtasks(issueBody);

    // 3. Determine if a specific child task is being targeted
    let targetedSubtask: ChildSubtask | undefined;

    // Check if intendedTargetScope specifies a child number or path
    if (intendedTargetScope) {
      const numMatch = intendedTargetScope.match(/#?(\d+)/);
      if (numMatch) {
        const childNum = parseInt(numMatch[1], 10);
        targetedSubtask = subtasks.find(s => s.subtaskNumber === childNum);
      }
      if (!targetedSubtask) {
        // Match by path scope
        targetedSubtask = subtasks.find(s => s.pathScope && intendedTargetScope.includes(s.pathScope));
      }
    }

    // If solver didn't specify, check if the first ready-to-start child subtask is selected
    if (!targetedSubtask && subtasks.length > 0) {
      // If there are child subtasks, any single slice solve targets that child
      targetedSubtask = subtasks.find(s => s.status === 'READY') || subtasks[0];
    }

    // 4. Hard PAYMENT_SCOPE_CONFIRMED Evaluation
    // If Hunter intends to solve only a child task:
    if (targetedSubtask) {
      const hasExplicitChildAllocation = Boolean(
        targetedSubtask.allocatedRewardAmount && targetedSubtask.allocatedRewardAmount > 0
      );

      if (!hasExplicitChildAllocation) {
        return {
          isEpic: true,
          parentEpicNumber: issueNumber,
          subtasks,
          targetedSubtask,
          paymentScope: 'EPIC-ANCHORED / SUBTASK ALLOCATION UNCONFIRMED',
          paymentScopeConfirmed: false,
          blockerReason: `PAYMENT_SCOPE_UNCONFIRMED: Bounty ($${bountyAmount}) is anchored to parent Epic #${issueNumber}. Solver targets child issue #${targetedSubtask.subtaskNumber} (${targetedSubtask.title}), but provider/maintainer has not explicitly allocated payment to that child. Unconfirmed subtask allocation forbids entering SOLVING.`,
        };
      }

      // If child task has explicit allocation, it also requires valid provider mapping
      if (!providerMappingValid) {
        return {
          isEpic: true,
          parentEpicNumber: issueNumber,
          subtasks,
          targetedSubtask,
          paymentScope: 'SUBTASK_ALLOCATED',
          paymentScopeConfirmed: false,
          blockerReason: `PAYMENT_SCOPE_UNCONFIRMED: Child task #${targetedSubtask.subtaskNumber} has allocated amount $${targetedSubtask.allocatedRewardAmount}, but authoritative provider record is unconfirmed.`,
        };
      }

      return {
        isEpic: true,
        parentEpicNumber: issueNumber,
        subtasks,
        targetedSubtask,
        paymentScope: 'SUBTASK_ALLOCATED',
        paymentScopeConfirmed: true,
      };
    }

    // If no child task targeted, the entire epic is attempted:
    if (!providerMappingValid) {
      return {
        isEpic: true,
        parentEpicNumber: issueNumber,
        subtasks,
        paymentScope: 'ENTIRE_EPIC',
        paymentScopeConfirmed: false,
        blockerReason: 'PAYMENT_SCOPE_UNCONFIRMED: Epic task does not have a verified authoritative provider bounty record.',
      };
    }

    // If no child task targeted, the task must be completed in its entirety (all epic deliverables)
    return {
      isEpic: true,
      parentEpicNumber: issueNumber,
      subtasks,
      paymentScope: 'ENTIRE_EPIC',
      paymentScopeConfirmed: true,
    };
  }

  /**
   * Parse child subtasks from markdown body.
   */
  private static extractChildSubtasks(body: string): ChildSubtask[] {
    const subtasks: ChildSubtask[] = [];
    if (!body) return subtasks;

    const lines = body.split('\n');
    let currentStatus: 'READY' | 'IN_PROGRESS' | 'BLOCKED' | 'UNKNOWN' = 'UNKNOWN';

    for (const line of lines) {
      const trimmed = line.trim();
      const lower = trimmed.toLowerCase();

      // Track section headers for status
      if (lower.includes('in progress')) {
        currentStatus = 'IN_PROGRESS';
      } else if (lower.includes('ready to start') || lower.includes('no dependencies')) {
        currentStatus = 'READY';
      } else if (lower.includes('blocked')) {
        currentStatus = 'BLOCKED';
      }

      // Match pattern like "#3 — PWA manifest + Universe branding ( play/public/ )"
      // or "- [ ] #3 PWA manifest"
      const match = trimmed.match(/(?:^|[-*•]\s*(?:\[[ x]\]\s*)?)(?:admin)?#(\d+)\s*[-—:]?\s*([^(\n]+)(?:\(\s*([^)]+)\s*\))?/i);
      if (match) {
        const subtaskNumber = parseInt(match[1], 10);
        const title = match[2].trim();
        const pathScope = match[3] ? match[3].trim() : undefined;

        // Check for explicit bounty or reward mention on this line: e.g. "$50", "(reward: $25)"
        const rewardMatch = trimmed.match(/\$(\d+(?:\.\d+)?)/);
        const allocatedRewardAmount = rewardMatch ? parseFloat(rewardMatch[1]) : undefined;

        // Avoid duplicate entries
        if (!subtasks.some(s => s.subtaskNumber === subtaskNumber)) {
          subtasks.push({
            subtaskNumber,
            title,
            pathScope,
            status: currentStatus,
            dependencies: [],
            allocatedRewardAmount,
          });
        }
      }
    }

    return subtasks;
  }
}
