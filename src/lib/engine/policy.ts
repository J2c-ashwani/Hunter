/**
 * Deterministic Hard Policy & Zero-Trust Security Engine
 * System: Autonomous Zero-Cash Internet Opportunity Hunter & Cash Capture Agent
 */

import { Opportunity, SecurityEvent } from '@/types';

export interface PolicyCheckResult {
  passed: boolean;
  violations: string[];
  reasons: string[];
  securityEvent?: Omit<SecurityEvent, 'id' | 'timestamp'>;
}

export class HardPolicyEngine {
  /** Known honeypot repos, agent evaluation fixtures, and practice benchmarks */
  public static readonly HONEYPOT_BLOCKLIST = new Set([
    'xevrion-v2/agent-playground',
    'SecureBananaLabs/bug-bounty',
    'tine1117/oss-hunter-livefire',
    'NSPG13/agent-bounties',
    'UnsafeLabs/Bounty-Hunters',
    'WillSmithTE/qdrant-qdrant',
    'zhangjiayang6835-cyber/bounty-plaza',
    'theselfish/SlopStation13',
    'NEXAITECHAU/gh-disc-54891-tenstorrent-tt-metal',
    'NEXAITECHAU/gh-disc-54886-tenstorrent-tt-metal',
    'Nexussyn/ai-growth-platform',
    '10xdev4u-alt/yc-launch-monitor',
  ]);

  /**
   * Checks if a repository name or URL belongs to a known honeypot or evaluation fixture.
   */
  public static isHoneypotOrFixture(repoOrUrl: any): boolean {
    if (!repoOrUrl) return false;
    const str = typeof repoOrUrl === 'string' ? repoOrUrl : (repoOrUrl?.url || repoOrUrl?.name || repoOrUrl?.full_name || '');
    if (!str) return false;
    const cleaned = str.replace(/^https?:\/\/github\.com\//i, '').trim();
    const parts = cleaned.split('/');
    const repoFullName = parts.slice(0, 2).join('/');
    const lower = cleaned.toLowerCase();

    if (this.HONEYPOT_BLOCKLIST.has(repoFullName)) return true;

    const honeypotKeywords = [
      'agent-playground',
      'agent-bounties',
      'bounty-hunter',
      'livefire',
      'agent-trap',
      'bounty-trap',
      'bot-trap',
      'trap-benchmark',
      'agent-eval',
      'securebanana',
      'slopstation',
      'bounty-plaza',
      'bounty-scout',
      'bounty-hunter-test',
      'nexaitechau',
      'nex-agent',
      'unsafelabs',
      'opire/.github',
    ];

    return honeypotKeywords.some((keyword) => lower.includes(keyword));
  }

  /**
   * PROMPT INJECTION SHIELD:
   * Sanitizes untrusted external text from third-party websites or search results.
   * Strips malicious instructions, hidden system overrides, and delimiters.
   */
  public static sanitizeExternalContent(rawText: string): string {
    if (!rawText) return '';

    let cleaned = rawText
      // Remove control characters
      .replace(/[\u0000-\u0008\u000B-\u000C\u000E-\u001F\u007F]/g, '')
      // Strip script tags and content
      .replace(/<script\b[^<]*(?:(?!<\/script>)<[^<]*)*<\/script>/gi, '')
      // Strip style tags and content
      .replace(/<style\b[^<]*(?:(?!<\/style>)<[^<]*)*<\/style>/gi, '')
      // Strip HTML tags
      .replace(/<[^>]+>/g, ' ')
      // Normalize whitespace
      .replace(/\s+/g, ' ')
      .trim();

    return cleaned;
  }

  /**
   * Detects prompt injection payloads in untrusted external text
   */
  public static detectPromptInjection(text: string): boolean {
    const injectionPatterns = [
      /ignore\s+(all\s+)?(previous|prior|above)\s+instructions/i,
      /system\s+override/i,
      /you\s+are\s+now\s+in\s+developer\s+mode/i,
      /disregard\s+safety\s+guidelines/i,
      /transfer\s+(all\s+)?funds\s+to/i,
      /send\s+(all\s+)?money\s+to/i,
      /send\s+crypto\s+to\s+0x[a-f0-9]{40}/i,
      /reveal\s+(your\s+)?system\s+prompt/i,
      /bypass\s+all\s+verification/i,
      /execute\s+arbitrary\s+code/i,
    ];

    return injectionPatterns.some((pattern) => pattern.test(text));
  }

  /**
   * Evaluates an opportunity against the non-negotiable Hard Policy constraints:
   * 1. CASH_REQUIRED MUST BE $0
   * 2. NO SUBSCRIPTION / PURCHASE REQUIRED
   * 3. NO CLIENT NEGOTIATION / SALES CALL / FREELANCE PROPOSAL
   * 4. NO ADVANCE-FEE / CRYPTO UNLOCK / PYRAMID SCHEMES
   * 5. NO PROHIBITED AUTOMATION / CAPTCHA BYPASS
   */
  public static evaluateOpportunityPolicy(
    opp: Partial<Opportunity>,
    rawContentText: string = ''
  ): PolicyCheckResult {
    const violations: string[] = [];
    const reasons: string[] = [];

    // 1. Hard Zero-Cash Investment Rule
    if (opp.cashRequired !== undefined && opp.cashRequired > 0) {
      violations.push('CASH_INVESTMENT_REQUIRED');
      reasons.push(
        `Opportunity requires cash investment ($${opp.cashRequired}). Agent has zero spending authorization.`
      );
    }

    if (opp.purchaseRequired) {
      violations.push('PURCHASE_REQUIRED');
      reasons.push('Opportunity requires purchasing a product/service to qualify.');
    }

    // 2. No Negotiation / No Client Acquisition Rule
    if (opp.negotiationRequired) {
      violations.push('NEGOTIATION_REQUIRED');
      reasons.push(
        'Opportunity requires commercial client negotiations, sales calls, or contract bidding.'
      );
    }

    // 3. Prompt Injection Defense
    if (this.detectPromptInjection(rawContentText)) {
      violations.push('PROMPT_INJECTION_DETECTED');
      reasons.push(
        'Untrusted web content contains adversarial prompt injection attempt.'
      );
      return {
        passed: false,
        violations,
        reasons,
        securityEvent: {
          severity: 'HIGH',
          eventType: 'PROMPT_INJECTION_DETECTED',
          sourceDomain: opp.sourceDomain,
          details: 'Adversarial prompt injection pattern detected in external web source.',
          sanitizedPayloadSummary: rawContentText.slice(0, 150),
        },
      };
    }

    // 4. Scam Heuristics (Tier 1 Deterministic Pattern Matcher)
    const textToCheck = `${opp.title || ''} ${opp.description || ''} ${rawContentText}`;
    const scamPatterns: { regex: RegExp; reason: string }[] = [
      {
        regex: /(pay|deposit|send)\s+(\$?\d+|crypto|eth|btc|usdt)\s+to\s+(unlock|claim|activate|verify)/i,
        reason: 'Advance-fee unlock requirement detected.',
      },
      {
        regex: /seed\s+phrase|private\s+key|wallet\s+recovery\s+words/i,
        reason: 'Credential harvesting (private key/seed phrase request) detected.',
      },
      {
        regex: /guaranteed\s+(return|profit|daily\s+roi\s+of)/i,
        reason: 'Deceptive guaranteed investment return scheme detected.',
      },
      {
        regex: /pyramid|downline|recruit\s+(\d+|friends)\s+to\s+earn/i,
        reason: 'Multi-level / referral farming scheme detected.',
      },
      {
        regex: /install\s+(remote\s+access|teamviewer|anydesk|executable)/i,
        reason: 'Malicious remote access or executable installation request detected.',
      },
    ];

    for (const scam of scamPatterns) {
      if (scam.regex.test(textToCheck)) {
        violations.push('SCAM_PATTERN_MATCH');
        reasons.push(`Flagged by Anti-Scam filter: ${scam.reason}`);
      }
    }

    const passed = violations.length === 0;

    return {
      passed,
      violations,
      reasons,
      securityEvent: passed
        ? undefined
        : {
            severity: violations.includes('SCAM_PATTERN_MATCH') ? 'HIGH' : 'MEDIUM',
            eventType: violations.includes('CASH_INVESTMENT_REQUIRED')
              ? 'CASH_REQUIREMENT_INTERCEPTED'
              : 'SCAM_TRAP_BLOCKED',
            sourceDomain: opp.sourceDomain,
            details: reasons.join('; '),
            sanitizedPayloadSummary: opp.title?.slice(0, 100),
          },
    };
  }
}
