/**
 * Huntr Dynamic Engagement Policy Gate (Wave 2.5)
 * System: Autonomous Revenue Operating System
 *
 * Implements per-engagement rules evaluation for huntr.com security bounties:
 * - Current $15k challenge: "Humans only", bots/automated scanners banned -> ENGAGEMENT_AUTOMATION_PROHIBITED (Blocked, 0 token spend).
 * - Future challenges / engagements explicitly permitting automation -> ENGAGEMENT_AUTOMATION_ALLOWED.
 * - Missing or ambiguous policy documentation -> POLICY_UNCERTAIN (Fails closed, 0 token spend).
 */

export type HuntrEngagementStatus =
  | 'ENGAGEMENT_AUTOMATION_ALLOWED'
  | 'ENGAGEMENT_AUTOMATION_PROHIBITED'
  | 'POLICY_UNCERTAIN';

export interface HuntrPolicyEvaluation {
  allowed: boolean;
  automationAllowed: boolean;
  status: HuntrEngagementStatus;
  engagementId: string;
  reason: string;
  blockerReasons: string[];
  evaluatedAt: string;
}

export interface HuntrEngagementMetadata {
  id?: string;
  title?: string;
  rulesText?: string;
  automationAllowed?: boolean;
  termsUrl?: string;
  challengeType?: string;
}

export class HuntrEngagementPolicyGate {
  private static readonly PROHIBITED_KEYWORDS = [
    'humans only',
    'human only',
    'no automated',
    'automated scanners prohibited',
    'automated tools prohibited',
    'bots prohibited',
    'no bots',
    'automated submissions prohibited',
    'no ai tools',
    'ai agents prohibited',
    'manual submissions only',
  ];

  private static readonly PERMITTED_KEYWORDS = [
    'automation allowed',
    'automated submissions permitted',
    'ai agents permitted',
    'agents permitted',
    'automated tools allowed',
    'agent-friendly',
    'bot submissions allowed',
  ];

  /**
   * Evaluate policy for a specific engagement or the current active Huntr program.
   */
  public static evaluateEngagement(
    engagementId: string = 'current-challenge-15k',
    metadata?: HuntrEngagementMetadata
  ): HuntrPolicyEvaluation {
    const blockers: string[] = [];

    // Environment override check for explicit test/staging controls
    const envOverride = process.env.HUNTR_ENGAGEMENT_OVERRIDE;
    if (envOverride === 'ENGAGEMENT_AUTOMATION_ALLOWED') {
      return {
        allowed: true,
        automationAllowed: true,
        status: 'ENGAGEMENT_AUTOMATION_ALLOWED',
        engagementId,
        reason: 'Huntr automation permitted via explicit environment override.',
        blockerReasons: [],
        evaluatedAt: new Date().toISOString(),
      };
    }

    // If metadata explicitly flags automation
    if (metadata) {
      if (metadata.automationAllowed === true) {
        return {
          allowed: true,
          automationAllowed: true,
          status: 'ENGAGEMENT_AUTOMATION_ALLOWED',
          engagementId,
          reason: 'Engagement terms explicitly declare automation allowed.',
          blockerReasons: [],
          evaluatedAt: new Date().toISOString(),
        };
      }

      if (metadata.automationAllowed === false) {
        blockers.push('Engagement terms explicitly prohibit automated agent submissions.');
        return {
          allowed: false,
          automationAllowed: false,
          status: 'ENGAGEMENT_AUTOMATION_PROHIBITED',
          engagementId,
          reason: 'Engagement terms prohibit automation.',
          blockerReasons: blockers,
          evaluatedAt: new Date().toISOString(),
        };
      }

      const textToScan = `${metadata.title || ''} ${metadata.rulesText || ''} ${metadata.challengeType || ''}`.toLowerCase();

      // Check for prohibited keywords
      for (const phrase of this.PROHIBITED_KEYWORDS) {
        if (textToScan.includes(phrase)) {
          blockers.push(`Engagement policy contains prohibited clause: "${phrase}".`);
          return {
            allowed: false,
            automationAllowed: false,
            status: 'ENGAGEMENT_AUTOMATION_PROHIBITED',
            engagementId,
            reason: `Huntr engagement '${engagementId}' prohibits automated agent activity.`,
            blockerReasons: blockers,
            evaluatedAt: new Date().toISOString(),
          };
        }
      }

      // Check for permitted keywords
      for (const phrase of this.PERMITTED_KEYWORDS) {
        if (textToScan.includes(phrase)) {
          return {
            allowed: true,
            automationAllowed: true,
            status: 'ENGAGEMENT_AUTOMATION_ALLOWED',
            engagementId,
            reason: `Huntr engagement '${engagementId}' explicitly permits agent automation.`,
            blockerReasons: [],
            evaluatedAt: new Date().toISOString(),
          };
        }
      }

      // If rules text was provided but neither keyword matched -> ambiguous
      if (metadata.rulesText && metadata.rulesText.trim().length > 0) {
        blockers.push('Engagement rules do not explicitly permit autonomous agent submissions.');
        return {
          allowed: false,
          automationAllowed: false,
          status: 'POLICY_UNCERTAIN',
          engagementId,
          reason: 'Engagement automation terms are ambiguous or unspecified.',
          blockerReasons: blockers,
          evaluatedAt: new Date().toISOString(),
        };
      }
    }

    // Default: The current active $15k Huntr challenge prohibits bots and automated tools
    blockers.push(
      'Current Huntr $15k challenge explicitly restricts participation to human security researchers (bots & automated scanners prohibited).'
    );

    return {
      allowed: false,
      automationAllowed: false,
      status: 'ENGAGEMENT_AUTOMATION_PROHIBITED',
      engagementId,
      reason: 'Huntr current challenge restricts participation to humans only.',
      blockerReasons: blockers,
      evaluatedAt: new Date().toISOString(),
    };
  }
}
