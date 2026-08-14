import { describe, it, expect } from 'vitest';
import { createHash } from 'crypto';

describe('Idempotency & Duplicate Defense', () => {
  it('should generate identical SHA-256 idempotency keys for identical claim parameters', () => {
    const ownerId = 'owner-pasteur-001';
    const sourceDomain = 'settlements.gov-monitor.org';
    const oppId = 'opp-settle-01';
    const season = '2026';

    const key1 = createHash('sha256')
      .update(`${ownerId}:${sourceDomain}:${oppId}:${season}`)
      .digest('hex');

    const key2 = createHash('sha256')
      .update(`${ownerId}:${sourceDomain}:${oppId}:${season}`)
      .digest('hex');

    expect(key1).toBe(key2);
    expect(key1.length).toBe(64);
  });

  it('should produce distinct hashes for different opportunities or owners', () => {
    const key1 = createHash('sha256').update('owner1:domain.org:opp1:2026').digest('hex');
    const key2 = createHash('sha256').update('owner1:domain.org:opp2:2026').digest('hex');
    expect(key1).not.toBe(key2);
  });
});
