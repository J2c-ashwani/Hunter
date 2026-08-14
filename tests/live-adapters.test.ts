import { describe, it, expect, vi } from 'vitest';
import { LiveSecurityBountyAdapter, LiveSettlementPublicAdapter } from '../src/lib/adapters/live-sources';
import { SafeHttpClient } from '../src/lib/engine/http-client';

describe('Live Internet Source Adapters', () => {
  it('should discover candidates from LiveSecurityBountyAdapter with $0 cash requirement', async () => {
    vi.spyOn(SafeHttpClient, 'safeFetch').mockResolvedValueOnce({
      ok: true,
      status: 200,
      text: JSON.stringify([
        {
          ghsa_id: 'GHSA-2026-pasteur-01',
          summary: 'Critical prototype pollution in sandbox parser',
          severity: 'HIGH',
          html_url: 'https://github.com/advisories/GHSA-2026-pasteur-01',
          description: 'Predetermined developer bounty $65 for verified security patch. $0 cost.',
        },
      ]),
      headers: new Headers(),
    });

    const adapter = new LiveSecurityBountyAdapter();
    const candidates = await adapter.discoverCandidates();

    expect(candidates.length).toBeGreaterThan(0);
    for (const c of candidates) {
      expect(c.requiresCash).toBe(false);
      expect(c.claimedRewardAmount).toBeGreaterThan(0);
      expect(c.category).toBe('BOUNTY_SECURITY');
      expect(c.sourceDomain).toBe('github.com');
    }
  });

  it('should discover candidates from LiveSettlementPublicAdapter with zero filing fee', async () => {
    vi.spyOn(SafeHttpClient, 'safeFetch').mockResolvedValueOnce({
      ok: true,
      status: 200,
      text: 'Official FTC Consumer Restitution Distribution Program. Eligible claimants receive $42.00 award with $0 filing fee. This program applies to verified digital service consumers who were subject to unauthorized billing. No purchase or subscription is required to submit a claim.',
      headers: new Headers(),
    });

    const adapter = new LiveSettlementPublicAdapter();
    const candidates = await adapter.discoverCandidates();

    expect(candidates.length).toBeGreaterThan(0);
    const c = candidates[0];
    expect(c.category).toBe('SETTLEMENT_UNCLAIMED');
    expect(c.requiresCash).toBe(false);
    expect(c.claimedRewardAmount).toBe(42.00);
    expect(c.payoutMethod).toBe('PAYPAL');
  });

  it('should execute dry-run simulation cleanly on live adapter', async () => {
    const adapter = new LiveSecurityBountyAdapter();
    const result = await adapter.executePermittedClaim(
      {
        id: 'test-live-01',
        title: 'Test Live Bounty',
        rewardAmount: 65.00,
        sourceUrl: 'https://github.com/advisories/GHSA-test',
        payoutMethod: 'PAYPAL',
      } as any,
      'DRY_RUN'
    );

    expect(result.success).toBe(true);
    expect(result.externalReference).toContain('DRYRUN-BOUNTY');
  });
});
