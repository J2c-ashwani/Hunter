/**
 * FundingTruthGate — P0 Truth & Freshness Gate
 * System: Autonomous Revenue Operating System
 *
 * Enforces CEO P0-1 Mandate:
 * Prevents Hunter/FSI from ever advertising closed, stale, or hallucinated
 * funding programs as active funding opportunities.
 *
 * Invariants:
 * 1. Programs marked CLOSED, UNKNOWN, or STALE must never appear as active open funding.
 * 2. Official URL must point to legitimate government / institutional domains.
 * 3. Intake deadlines in the past are automatically recognized as CLOSED.
 * 4. Records older than max freshness window (30 days) require recheck.
 */

import { FundingProgramRecord, VerificationStatus } from './types';

export interface GateEvaluationResult {
  passed: boolean;
  canAdvertiseAsOpen: boolean;
  isAdvisoryOnly: boolean;
  isClosedOrUpcoming: boolean;
  blockReasons: string[];
  effectiveStatus: FundingProgramRecord['status'];
}

export class FundingTruthGate {
  private static readonly MAX_VERIFICATION_AGE_MS = 30 * 24 * 60 * 60 * 1000; // 30 days

  // Trusted domain patterns for Canadian, US, and verified institutional funding
  private static readonly TRUSTED_DOMAIN_PATTERNS = [
    /(^|\.)gc\.ca$/i,
    /(^|\.)canada\.ca$/i,
    /(^|\.)gov$/i,
    /(^|\.)ontario\.ca$/i,
    /(^|\.)alberta\.ca$/i,
    /(^|\.)gov\.bc\.ca$/i,
    /(^|\.)quebec\.ca$/i,
    /(^|\.)tradecommissioner\.gc\.ca$/i,
    /(^|\.)nrc-cnrc\.gc\.ca$/i,
    /(^|\.)nrc\.canada\.ca$/i,
    /(^|\.)feddevontario\.gc\.ca$/i,
    /(^|\.)mitacs\.ca$/i,
    /(^|\.)bdc\.ca$/i,
    /(^|\.)investquebec\.com$/i,
    /(^|\.)oc-innovation\.ca$/i,
    /(^|\.)albertainnovates\.ca$/i,
    /(^|\.)innovatebc\.ca$/i,
    /(^|\.)sbir\.gov$/i,
    /(^|\.)grants\.gov$/i,
    /(^|\.)nsf\.gov$/i,
    /(^|\.)energy\.gov$/i,
  ];

  /**
   * Calculates the maximum allowed verification age based on program volatility and deadline proximity.
   * - Deadline <= 7 days: max 24 hours
   * - Deadline <= 30 days: max 72 hours
   * - Rolling program: max 7 days
   * - Tax credit / statutory program: max 30 days
   * - Unknown / dynamic intake: max 24 hours
   */
  public static getAllowedFreshnessWindowMs(program: FundingProgramRecord, referenceDate: Date = new Date()): number {
    const HOUR_MS = 60 * 60 * 1000;
    const DAY_MS = 24 * HOUR_MS;

    // 1. Imminent intake close deadline
    if (program.intakeCloseAt) {
      const closeTime = new Date(program.intakeCloseAt).getTime();
      const msUntilClose = closeTime - referenceDate.getTime();
      if (msUntilClose > 0) {
        if (msUntilClose <= 7 * DAY_MS) {
          return 24 * HOUR_MS; // Deadline within 7 days -> verify within 24 hours
        }
        if (msUntilClose <= 30 * DAY_MS) {
          return 72 * HOUR_MS; // Deadline within 30 days -> verify within 72 hours
        }
      }
    }

    // 2. Tax credits & statutory programs
    if (program.programType === 'TAX_CREDIT') {
      return 30 * DAY_MS;
    }

    // 3. Rolling programs
    if (program.status === 'ROLLING') {
      return 7 * DAY_MS;
    }

    // 4. Unknown intake or dynamic programs
    if (program.status === 'UNKNOWN') {
      return 24 * HOUR_MS;
    }

    // Default for open programs
    return 7 * DAY_MS;
  }

  /**
   * Evaluates a funding program record for strict truth, source integrity, and freshness.
   */
  public static evaluate(program: FundingProgramRecord, referenceDate: Date = new Date()): GateEvaluationResult {
    const blockReasons: string[] = [];
    let effectiveStatus = program.status;

    // 1. Official Source URL Verification
    const isDomainTrusted = this.isUrlTrusted(program.officialSourceUrl);
    if (!isDomainTrusted) {
      blockReasons.push(`Untrusted source domain: '${program.officialSourceUrl}'. Must match official government or verified institutional domain.`);
    }

    // 2. Deadline Temporal Verification
    if (program.intakeCloseAt) {
      const closeTime = new Date(program.intakeCloseAt).getTime();
      if (!isNaN(closeTime) && referenceDate.getTime() > closeTime) {
        effectiveStatus = 'CLOSED';
        blockReasons.push(`Intake deadline expired at ${program.intakeCloseAt}. Program is now CLOSED.`);
      }
    }

    // 3. Dynamic Verification Freshness Check (CEO Mandate)
    const allowedWindowMs = this.getAllowedFreshnessWindowMs(program, referenceDate);
    const lastVerifiedTime = new Date(program.lastVerifiedAt).getTime();
    const ageMs = referenceDate.getTime() - lastVerifiedTime;
    let effectiveVerification: VerificationStatus = program.verificationStatus;

    if (isNaN(lastVerifiedTime) || ageMs > allowedWindowMs) {
      effectiveVerification = 'REQUIRES_RECHECK';
      const maxHours = Math.round(allowedWindowMs / (3600 * 1000));
      const ageHours = Math.round(ageMs / (3600 * 1000));
      blockReasons.push(`Verification record is older than allowed dynamic window (${ageHours}h old vs allowed ${maxHours}h). Status REQUIRES_RECHECK.`);
    }

    if (program.verificationStatus === 'STALE') {
      blockReasons.push('Program is explicitly marked as STALE in repository.');
    }

    // 4. Determine Classification
    const isAdvisoryOnly = program.programType === 'ADVISORY_RESOURCE';
    const isClosedOrUpcoming = effectiveStatus === 'CLOSED' || effectiveStatus === 'UPCOMING';

    // A program can be advertised as an active open grant ONLY if:
    // - Not advisory
    // - Status is OPEN or ROLLING
    // - Verification status is OFFICIAL_VERIFIED
    // - Not expired
    const canAdvertiseAsOpen =
      !isAdvisoryOnly &&
      (effectiveStatus === 'OPEN' || effectiveStatus === 'ROLLING') &&
      effectiveVerification === 'OFFICIAL_VERIFIED' &&
      isDomainTrusted;

    const passed = isDomainTrusted && effectiveVerification !== 'STALE';

    return {
      passed,
      canAdvertiseAsOpen,
      isAdvisoryOnly,
      isClosedOrUpcoming,
      blockReasons,
      effectiveStatus,
    };
  }

  /**
   * Helper to verify URL against official source whitelist.
   */
  public static isUrlTrusted(urlStr: string): boolean {
    try {
      const parsed = new URL(urlStr);
      const hostname = parsed.hostname.toLowerCase();
      return this.TRUSTED_DOMAIN_PATTERNS.some((pattern) => pattern.test(hostname));
    } catch {
      return false;
    }
  }
}
