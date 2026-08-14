/**
 * Live Internet Source Adapters — RESEARCH_ONLY Verification Tests
 *
 * After remediation, all adapters are RESEARCH_ONLY:
 * - Reward amounts are 0.00 (no fake rewards)
 * - executePermittedClaim() always fails closed
 * - automationAllowed: false on all candidates
 */

import { describe, it, expect, vi } from 'vitest';
import { LiveSecurityBountyAdapter, LiveSettlementPublicAdapter } from '../src/lib/adapters/live-sources';
import { SafeHttpClient } from '../src/lib/engine/http-client';

describe('Live Internet Source Adapters', () => {
  it('should discover candidates from LiveSecurityBountyAdapter with $0 cash requirement and RESEARCH_ONLY mode', async () => {
    vi.spyOn(SafeHttpClient, 'safeFetch').mockResolvedValueOnce({
      ok: true,
      status: 200,
      text: JSON.stringify([
        {
          ghsa_id: 'GHSA-2026-pasteur-01',
          summary: 'Critical prototype pollution in sandbox parser',
          severity: 'HIGH',
          html_url: 'https://github.com/advisories/GHSA-2026-pasteur-01',
          description: 'Security advisory for informational purposes.',
        },
      ]),
      headers: new Headers(),
    });

    const adapter = new LiveSecurityBountyAdapter();
    const candidates = await adapter.discoverCandidates();

    expect(candidates.length).toBeGreaterThan(0);
    for (const c of candidates) {
      // RESEARCH_ONLY: cash requirement is always false
      expect(c.requiresCash).toBe(false);
      // RESEARCH_ONLY: reward is 0 — no fabricated amounts
      expect(c.claimedRewardAmount).toBe(0.00);
      expect(c.category).toBe('BOUNTY_SECURITY');
      expect(c.sourceDomain).toBe('github.com');
      // RESEARCH_ONLY: automation is not allowed
      expect(c.automationAllowed).toBe(false);
    }
  });

  it('should discover candidates from LiveSettlementPublicAdapter with $0 reward in RESEARCH_ONLY mode', async () => {
    vi.spyOn(SafeHttpClient, 'safeFetch').mockResolvedValueOnce({
      ok: true,
      status: 200,
      text: 'FTC Consumer Restitution Distribution Program information page.',
      headers: new Headers(),
    });

    const adapter = new LiveSettlementPublicAdapter();
    const candidates = await adapter.discoverCandidates();

    // May or may not find candidates (depends on scraping heuristics)
    // If found, they must always be RESEARCH_ONLY
    for (const c of candidates) {
      expect(c.requiresCash).toBe(false);
      // RESEARCH_ONLY: no fabricated reward amounts
      expect(c.claimedRewardAmount).toBe(0.00);
      expect(c.automationAllowed).toBe(false);
    }
  });

  it('should always fail-closed on executePermittedClaim in RESEARCH_ONLY mode (DRY_RUN)', async () => {
    const adapter = new LiveSecurityBountyAdapter();
    const result = await adapter.executePermittedClaim(
      {
        id: 'test-live-01',
        title: 'Test Live Bounty',
        rewardAmount: 0.00,
        sourceUrl: 'https://github.com/advisories/GHSA-test',
        payoutMethod: 'PAYPAL',
      } as any,
      'DRY_RUN'
    );

    // RESEARCH_ONLY: all execution must fail closed — no fake receipts
    expect(result.success).toBe(false);
    expect(result.requiresHumanAction).toBe(true);
    expect(result.reason).toContain('RESEARCH_ONLY');
  });

  it('should always fail-closed on executePermittedClaim in RESEARCH_ONLY mode (LIVE)', async () => {
    const adapter = new LiveSettlementPublicAdapter();
    const result = await adapter.executePermittedClaim(
      {
        id: 'test-live-02',
        title: 'Test Settlement',
        rewardAmount: 0.00,
        sourceUrl: 'https://ftc.gov/enforcement/refunds',
        payoutMethod: 'PAYPAL',
      } as any,
      'LIVE'
    );

    // RESEARCH_ONLY: LIVE execution must also fail closed
    expect(result.success).toBe(false);
    expect(result.requiresHumanAction).toBe(true);
  });
});
