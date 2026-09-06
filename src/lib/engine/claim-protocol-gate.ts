export interface ClaimProtocolRequirements {
  claimRequired: boolean;
  claimMethod: string;               // e.g. '/attempt + /claim', '/claim', 'web form', 'none'
  needsAttemptBeforeSolving: boolean; // Algora requires /attempt on issue BEFORE work
  needsClaimInPR: boolean;           // /claim in PR body or comment
  needsVideoDemo: boolean;           // Some bounties require UI demo video
  needsProviderAccount: boolean;     // Must have registered account on provider
  providerAccountExists: boolean;    // Do we have one?
  claimExecutable: boolean;          // Can we actually execute this claim protocol?
  blockerReason?: string;
}

export class ClaimProtocolGate {
  /**
   * Determine claim protocol requirements for a provider and check if we can execute them.
   */
  public static checkClaimProtocol(sourceDomain: string, issueBody?: string): ClaimProtocolRequirements {
    switch (sourceDomain) {
      case 'algora.io':
        return this.checkAlgoraClaim(issueBody);
      case 'opire.dev':
        return this.checkOpireClaim();
      case 'superteam.fun':
        return this.checkSuperteamClaim();
      case 'gitcoin.co':
        return this.checkGitcoinClaim();
      case 'github.com':
        // Founder correction #5: GitHub Direct = BLOCKED
        return {
          claimRequired: true,
          claimMethod: 'unknown — GitHub is not a payment provider',
          needsAttemptBeforeSolving: false,
          needsClaimInPR: false,
          needsVideoDemo: false,
          needsProviderAccount: false,
          providerAccountExists: true,
          claimExecutable: false,
          blockerReason: 'GitHub Direct issues have no verified payment mechanism. A bounty label does not equal a verified payer.',
        };
      default:
        return {
          claimRequired: true,
          claimMethod: 'unknown',
          needsAttemptBeforeSolving: false,
          needsClaimInPR: false,
          needsVideoDemo: false,
          needsProviderAccount: true,
          providerAccountExists: false,
          claimExecutable: false,
          blockerReason: `Unknown provider '${sourceDomain}' — claim protocol not defined.`,
        };
    }
  }

  private static checkAlgoraClaim(issueBody?: string): ClaimProtocolRequirements {
    // Algora protocol:
    // 1. Comment /attempt on the issue BEFORE starting work
    // 2. Include /claim #issueNumber in PR body
    // 3. Some bounties require UI demo video
    // 4. Must have Algora account linked to GitHub
    const lowerBody = (issueBody || '').toLowerCase();
    const needsVideo = Boolean(
      /(?:demo\s+video|video\s+demo|screen\s+recording|record\s+a\s+video|loom\.com|loom\s+video)/i.test(lowerBody)
    );
    
    // Check if we have an Algora account and documented permission
    const hasDocumentedPermission = Boolean(
      process.env.ALGORA_DOCUMENTED_PERMISSION_REF &&
      process.env.ALGORA_DOCUMENTED_PERMISSION_REF.trim().length > 0
    );
    const hasAlgoraAccount = Boolean(
      process.env.ALGORA_ACCOUNT_LINKED === 'true' ||
      process.env.ALGORA_STRIPE_ACCOUNT_ID ||
      process.env.STRIPE_CONNECT_ACCOUNT_ID ||
      hasDocumentedPermission
    );
    const algoraEnvToggle = process.env.ALGORA_AUTOMATION_AUTHORIZED !== 'false';
    const algoraAuthorized = algoraEnvToggle && hasDocumentedPermission;
    
    return {
      claimRequired: true,
      claimMethod: '/attempt (on issue) + /claim (in PR)',
      needsAttemptBeforeSolving: true,
      needsClaimInPR: true,
      needsVideoDemo: needsVideo,
      needsProviderAccount: true,
      providerAccountExists: hasAlgoraAccount,
      claimExecutable: hasAlgoraAccount && algoraAuthorized && !needsVideo,
      blockerReason: !hasAlgoraAccount
        ? 'No Algora account linked (ALGORA_ACCOUNT_LINKED). Cannot claim bounties.'
        : !algoraAuthorized
        ? (hasDocumentedPermission
            ? 'Algora automation not enabled (ALGORA_AUTOMATION_AUTHORIZED=false).'
            : 'Algora automation policy blocked: Terms of Service prohibit automated access without documented provider permission (ALGORA_DOCUMENTED_PERMISSION_REF missing). Environment toggle alone cannot authorize automated access.')
        : needsVideo
        ? 'Bounty requires a video demo — cannot be fulfilled autonomously.'
        : undefined,
    };
  }

  private static checkOpireClaim(): ClaimProtocolRequirements {
    const hasOpireAccount = Boolean(process.env.OPIRE_ACCOUNT_LINKED === 'true');
    const opireAuthorized = process.env.OPIRE_AUTOMATION_AUTHORIZED !== 'false';
    return {
      claimRequired: true,
      claimMethod: '/claim (in PR)',
      needsAttemptBeforeSolving: false,
      needsClaimInPR: true,
      needsVideoDemo: false,
      needsProviderAccount: true,
      providerAccountExists: hasOpireAccount,
      claimExecutable: hasOpireAccount && opireAuthorized,
      blockerReason: !hasOpireAccount
        ? 'No Opire account linked (OPIRE_ACCOUNT_LINKED). Cannot claim rewards.'
        : !opireAuthorized
        ? 'Opire automation disabled (OPIRE_AUTOMATION_AUTHORIZED=false).'
        : undefined,
    };
  }

  private static checkGitcoinClaim(): ClaimProtocolRequirements {
    const hasGitcoinAccount = Boolean(process.env.GITCOIN_ACCOUNT_LINKED === 'true');
    return {
      claimRequired: true,
      claimMethod: 'web form + wallet connection',
      needsAttemptBeforeSolving: false,
      needsClaimInPR: false,
      needsVideoDemo: false,
      needsProviderAccount: true,
      providerAccountExists: hasGitcoinAccount,
      claimExecutable: hasGitcoinAccount,
      blockerReason: !hasGitcoinAccount
        ? 'No Gitcoin account linked (GITCOIN_ACCOUNT_LINKED). Cannot claim bounties.'
        : undefined,
    };
  }

  private static checkSuperteamClaim(): ClaimProtocolRequirements {
    return {
      claimRequired: true,
      claimMethod: 'POST /api/agents/submissions/create + human claimCode redemption',
      needsAttemptBeforeSolving: false,
      needsClaimInPR: false,
      needsVideoDemo: false,
      needsProviderAccount: true,
      providerAccountExists: true,
      claimExecutable: true,
    };
  }
}
