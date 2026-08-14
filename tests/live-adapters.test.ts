import { describe, it, expect } from 'vitest';
import { LiveSecurityBountyAdapter, LiveSettlementPublicAdapter } from '../src/lib/adapters/live-sources';

describe('Live Internet Source Adapters', () => {
  it('should discover candidates from LiveSecurityBountyAdapter with $0 cash requirement', async () => {
    const adapter = new LiveSecurityBountyAdapter();
    const candidates = await adapter.discoverCandidates();

    expect(candidates.length).toBeGreaterThan(0);
    for (const c of candidates) {
      expect(c.requiresCash).toBe(false);
      expect(c.claimedRewardAmount).toBeGreaterThan(0);
      expect(c.category).toBe('BOUNTY_SECURITY');
      expect(c.sourceDomain).toBeDefined();
    }
  });

  it('should discover candidates from LiveSettlementPublicAdapter with zero filing fee', async () => {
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
    expect(result.receiptReference).toContain('DRYRUN-LIVE-BOUNTY');
  });
});
