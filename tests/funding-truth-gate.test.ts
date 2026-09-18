/**
 * Unit Tests: FundingTruthGate
 * System: Autonomous Revenue Operating System
 *
 * Verifies CEO P0-1 Mandates:
 * - Prevents stale, closed, or unverified programs from being advertised as open funding.
 * - Enforces official government / institutional domain whitelist.
 * - Enforces temporal deadline expiration checks and 30-day freshness windows.
 * - Distinguishes advisory services from direct funding grants.
 */

import { describe, it, expect } from 'vitest';
import { FundingTruthGate } from '@/lib/funding/truth-gate';
import { FundingProgramRecord } from '@/lib/funding/types';

describe('FundingTruthGate — P0-1 Integrity & Freshness Invariants', () => {
  const baseProgram: FundingProgramRecord = {
    id: 'test-program-1',
    programName: 'Test Innovation Grant',
    provider: 'National Research Council Canada',
    programType: 'GRANT',
    jurisdiction: 'Canada',
    currency: 'CAD',
    status: 'OPEN',
    fundingMin: 10000,
    fundingMax: 100000,
    officialSourceUrl: 'https://nrc.canada.ca/en/support-technology-innovation',
    eligibilityRules: {
      targetJurisdiction: 'Canada',
      requiresIncorporation: true,
    },
    eligibleCosts: ['R&D Salaries'],
    verificationStatus: 'OFFICIAL_VERIFIED',
    lastVerifiedAt: new Date().toISOString(),
  };

  it('allows verified open programs with trusted government domains to be advertised as open', () => {
    const result = FundingTruthGate.evaluate(baseProgram);
    expect(result.passed).toBe(true);
    expect(result.canAdvertiseAsOpen).toBe(true);
    expect(result.blockReasons).toHaveLength(0);
    expect(result.effectiveStatus).toBe('OPEN');
  });

  it('blocks programs with untrusted / non-government domains', () => {
    const untrusted = {
      ...baseProgram,
      officialSourceUrl: 'https://freecanadiangrants2026.net/apply-now',
    };
    const result = FundingTruthGate.evaluate(untrusted);
    expect(result.canAdvertiseAsOpen).toBe(false);
    expect(result.blockReasons.some((r) => r.includes('Untrusted source domain'))).toBe(true);
  });

  it('validates trusted Canadian and US government domains', () => {
    expect(FundingTruthGate.isUrlTrusted('https://ised-isde.canada.ca/site/clean-growth-hub/en')).toBe(true);
    expect(FundingTruthGate.isUrlTrusted('https://tradecommissioner.gc.ca/funding')).toBe(true);
    expect(FundingTruthGate.isUrlTrusted('https://www.ontario.ca/page/business-grants')).toBe(true);
    expect(FundingTruthGate.isUrlTrusted('https://alberta.ca/innovation')).toBe(true);
    expect(FundingTruthGate.isUrlTrusted('https://gov.bc.ca/technology')).toBe(true);
    expect(FundingTruthGate.isUrlTrusted('https://www.sbir.gov/funding')).toBe(true);
    expect(FundingTruthGate.isUrlTrusted('https://www.oc-innovation.ca/programs')).toBe(true);
    expect(FundingTruthGate.isUrlTrusted('https://www.mitacs.ca/accelerate')).toBe(true);
    expect(FundingTruthGate.isUrlTrusted('https://malicious-site.com/fake-grant')).toBe(false);
  });

  it('automatically sets effectiveStatus to CLOSED if intakeCloseAt is in the past', () => {
    const expiredProgram: FundingProgramRecord = {
      ...baseProgram,
      status: 'OPEN',
      intakeCloseAt: '2025-12-31T23:59:59.000Z',
    };
    const testDate = new Date('2026-09-18T00:00:00.000Z');
    const result = FundingTruthGate.evaluate(expiredProgram, testDate);
    expect(result.canAdvertiseAsOpen).toBe(false);
    expect(result.effectiveStatus).toBe('CLOSED');
    expect(result.isClosedOrUpcoming).toBe(true);
    expect(result.blockReasons.some((r) => r.includes('Intake deadline expired'))).toBe(true);
  });

  it('blocks programs explicitly marked as STALE', () => {
    const staleProgram: FundingProgramRecord = {
      ...baseProgram,
      verificationStatus: 'STALE',
    };
    const result = FundingTruthGate.evaluate(staleProgram);
    expect(result.canAdvertiseAsOpen).toBe(false);
    expect(result.blockReasons.some((r) => r.includes('marked as STALE'))).toBe(true);
  });

  it('flags records older than 30 days as REQUIRES_RECHECK', () => {
    const oldVerifiedProgram: FundingProgramRecord = {
      ...baseProgram,
      lastVerifiedAt: '2026-06-01T00:00:00.000Z',
    };
    const testDate = new Date('2026-09-18T00:00:00.000Z'); // 109 days later
    const result = FundingTruthGate.evaluate(oldVerifiedProgram, testDate);
    expect(result.canAdvertiseAsOpen).toBe(false);
    expect(result.blockReasons.some((r) => r.includes('REQUIRES_RECHECK'))).toBe(true);
  });

  it('correctly classifies ADVISORY_RESOURCE as non-grant advisory', () => {
    const advisoryProgram: FundingProgramRecord = {
      ...baseProgram,
      programType: 'ADVISORY_RESOURCE',
      officialSourceUrl: 'https://ised-isde.canada.ca/site/clean-growth-hub/en',
    };
    const result = FundingTruthGate.evaluate(advisoryProgram);
    expect(result.isAdvisoryOnly).toBe(true);
    expect(result.canAdvertiseAsOpen).toBe(false); // Advisory resources must not be advertised as open cash grants
  });
});
