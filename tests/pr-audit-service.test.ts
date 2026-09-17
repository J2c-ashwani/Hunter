import { describe, it, expect, vi, beforeEach } from 'vitest';
import { PRAuditService } from '../src/lib/services/pr-audit-service';
import { getCanonicalBaseUrl } from '../src/lib/config/canonical-url';
import { CDPX402Facilitator } from '../src/lib/security/cdp-x402-facilitator';
import { NeverminedSellerPublisher } from '../src/lib/security/nevermined-seller-publisher';

describe('Canonical Public API Gateway URL', () => {
  const originalEnv = process.env;

  beforeEach(() => {
    process.env = { ...originalEnv };
  });

  it('resolves PUBLIC_API_BASE_URL when defined', () => {
    process.env.PUBLIC_API_BASE_URL = 'https://hunter-gateway.example.com/';
    expect(getCanonicalBaseUrl()).toBe('https://hunter-gateway.example.com');
  });

  it('falls back to NEXT_PUBLIC_APP_URL if PUBLIC_API_BASE_URL is absent', () => {
    delete process.env.PUBLIC_API_BASE_URL;
    process.env.NEXT_PUBLIC_APP_URL = 'https://hunter-eight-ashy.vercel.app';
    expect(getCanonicalBaseUrl()).toBe('https://hunter-eight-ashy.vercel.app');
  });

  it('defaults CDPX402Facilitator challenge URL to canonical base URL', () => {
    process.env.PUBLIC_API_BASE_URL = 'https://hunter-eight-ashy.vercel.app';
    const { challengePayload } = CDPX402Facilitator.buildPaymentRequiredHeader();
    expect(challengePayload.resource.url).toBe('https://hunter-eight-ashy.vercel.app/api/paid/pr-audit/x402');
  });

  it('defaults NeverminedSellerPublisher endpoint to canonical base URL', () => {
    process.env.PUBLIC_API_BASE_URL = 'https://hunter-eight-ashy.vercel.app';
    expect(NeverminedSellerPublisher.DEFAULT_ENDPOINT).toBe('https://hunter-eight-ashy.vercel.app/api/paid/pr-audit');
  });
});

describe('PRAuditService Lightweight Review Engine', () => {
  it('rejects invalid GitHub PR URLs (SSRF defense)', async () => {
    const res = await PRAuditService.executeAudit({
      prUrl: 'https://evil.internal.network/pull/1',
      pricePaidUsd: 2.0,
      callerRail: 'CDP_X402_BASE',
      paymentToken: 'valid-signature-token-12345',
    });

    expect(res.admitted).toBe(false);
    expect(res.success).toBe(false);
    expect(res.blockerReasons?.[0]).toContain('Invalid GitHub PR URL format');
  });

  it('rejects requests below price floor ($2.00)', async () => {
    const res = await PRAuditService.executeAudit({
      prUrl: 'https://github.com/facebook/react/pull/28000',
      pricePaidUsd: 1.0,
      callerRail: 'CDP_X402_BASE',
      paymentToken: 'valid-signature-token-12345',
    });

    expect(res.admitted).toBe(false);
    expect(res.blockerReasons?.[0]).toContain('below service minimum floor');
  });

  it('rejects missing or empty PR target', async () => {
    const res = await PRAuditService.executeAudit({
      pricePaidUsd: 2.0,
      callerRail: 'CDP_X402_BASE',
      paymentToken: 'valid-signature-token-12345',
    });

    expect(res.admitted).toBe(false);
    expect(res.blockerReasons?.[0]).toContain('Missing prUrl or repoUrl + prNumber');
  });
});
