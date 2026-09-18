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
    /(^|\.)mitacs\.ca$/i,
    /(^|\.)oc-innovation\.ca$/i,
    /(^|\.)albertainnovates\.ca$/i,
    /(^|\.)innovatebc\.ca$/i,
    /(^|\.)sbir\.gov$/i,
    /(^|\.)grants\.gov$/i,
  ];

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

    // 3. Verification Freshness Check
    const lastVerifiedTime = new Date(program.lastVerifiedAt).getTime();
    const ageMs = referenceDate.getTime() - lastVerifiedTime;
    let effectiveVerification: VerificationStatus = program.verificationStatus;

    if (isNaN(lastVerifiedTime) || ageMs > this.MAX_VERIFICATION_AGE_MS) {
      effectiveVerification = 'REQUIRES_RECHECK';
      blockReasons.push(`Verification record is older than 30 days (${Math.round(ageMs / (24 * 3600 * 1000))} days old). Status REQUIRES_RECHECK.`);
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
