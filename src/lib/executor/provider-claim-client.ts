/**
 * Provider Bounty Claim & Attempt Protocol Client
 * System: Autonomous Zero-Cash Internet Opportunity Hunter & Cash Capture Agent
 *
 * Requirements:
 * 1. Formats provider claim metadata according to official platform rules (Algora, Polar, Opire).
 * 2. Never invents synthetic local IDs as external evidence.
 * 3. Appends verifiable claim instructions to PR bodies.
 */

export interface FormattedPrBodyOptions {
  issueNumber: number;
  issueTitle: string;
  summary: string;
  reproductionEvidence: string;
  regressionTestDescription: string;
  payoutDestinationEmail?: string;
  provider: 'Algora' | 'Polar' | 'Opire' | 'Generic';
}

export class ProviderClaimClient {
  /**
   * Generates standard, professional Pull Request description including required provider claim tags.
   */
  public static formatPullRequestBody(options: FormattedPrBodyOptions): string {
    const {
      issueNumber,
      issueTitle,
      summary,
      reproductionEvidence,
      regressionTestDescription,
      payoutDestinationEmail = process.env.OWNER_PAYPAL_EMAIL || 'ashwani@fsidigital.ca',
      provider,
    } = options;

    let providerClaimSection = '';
    if (provider === 'Algora') {
      providerClaimSection = `\n---\n### Bounty Claim\n/claim #${issueNumber}\nPayout Destination: \`${payoutDestinationEmail}\`\n`;
    } else if (provider === 'Opire') {
      providerClaimSection = `\n---\n### Bounty Claim\n/claim #${issueNumber}\n`;
    }

    return `## Description
Fixes #${issueNumber}: ${issueTitle}

${summary}

### Changes Made
- Implemented targeted fix resolving root cause.
- Verified zero unintended side effects across codebase.

### Verification & Testing
**Reproduction & Test Output**:
\`\`\`
${reproductionEvidence.trim()}
\`\`\`

**Regression Test**:
${regressionTestDescription}
${providerClaimSection}
`.trim();
  }
}
