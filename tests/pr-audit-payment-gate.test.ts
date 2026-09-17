import { describe, it, expect, vi, beforeEach } from 'vitest';
import { NextRequest } from 'next/server';
import { POST as x402Handler } from '../src/app/api/paid/pr-audit/x402/route';
import { POST as neverminedHandler } from '../src/app/api/paid/pr-audit/nevermined/route';
import { CDPX402Facilitator } from '../src/lib/security/cdp-x402-facilitator';
import { NeverminedFacilitator } from '../src/lib/security/nevermined-facilitator';
import { PRAuditService } from '../src/lib/services/pr-audit-service';

describe('P0-1 Payment-Precedes-Compute Invariant Tests', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  it('x402: settlement failure causes ZERO Gemini compute and 0 audit executions', async () => {
    // 1. Mock verifyPayment to succeed
    vi.spyOn(CDPX402Facilitator, 'verifyPayment').mockResolvedValue({
      isValid: true,
      payerAddress: '0x1234567890123456789012345678901234567890',
    });

    // 2. Mock settlePayment to FAIL
    vi.spyOn(CDPX402Facilitator, 'settlePayment').mockResolvedValue({
      settled: false,
      error: 'Simulated on-chain facilitator settlement failure',
    });

    // 3. Spy on PRAuditService.executeAudit
    const auditSpy = vi.spyOn(PRAuditService, 'executeAudit');

    // 4. Mock idempotency cache miss
    vi.spyOn(CDPX402Facilitator, 'getCachedExecution').mockResolvedValue(null);

    // 5. Send x402 request with payment-signature
    const req = new NextRequest('https://hunter-eight-ashy.vercel.app/api/paid/pr-audit/x402', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'payment-signature': 'mock-valid-payment-signature-token-12345',
      },
      body: JSON.stringify({
        prUrl: 'https://github.com/facebook/react/pull/28000',
      }),
    });

    const res = await x402Handler(req);
    const body = await res.json();

    // 6. Assertions
    expect(res.status).toBe(502);
    expect(body.error).toBe('PaymentSettlementFailed');
    expect(body.message).toContain('zero compute consumed');

    // CRITICAL P0 INVARIANT: PRAuditService MUST NOT HAVE BEEN CALLED
    expect(auditSpy).toHaveBeenCalledTimes(0);
  });

  it('Nevermined: settlement failure causes ZERO Gemini compute and 0 audit executions', async () => {
    // 1. Mock verifyPermissions to succeed
    vi.spyOn(NeverminedFacilitator, 'verifyPermissions').mockResolvedValue({
      isValid: true,
      sellerSettlementRail: 'STRIPE',
    });

    // 2. Mock settlePermissions to FAIL
    vi.spyOn(NeverminedFacilitator, 'settlePermissions').mockResolvedValue({
      settled: false,
      error: 'Simulated Nevermined facilitator settlement failure',
    });

    // 3. Spy on PRAuditService.executeAudit
    const auditSpy = vi.spyOn(PRAuditService, 'executeAudit');

    // 4. Mock idempotency cache miss
    vi.spyOn(NeverminedFacilitator, 'getCachedExecution').mockResolvedValue(null);

    // 5. Send Nevermined request with payment-signature
    const req = new NextRequest('https://hunter-eight-ashy.vercel.app/api/paid/pr-audit/nevermined', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'payment-signature': 'mock-nevermined-token-12345',
      },
      body: JSON.stringify({
        prUrl: 'https://github.com/facebook/react/pull/28000',
      }),
    });

    const res = await neverminedHandler(req);
    const body = await res.json();

    // 6. Assertions
    expect(res.status).toBe(502);
    expect(body.error).toBe('PaymentSettlementFailed');
    expect(body.message).toContain('zero compute consumed');

    // CRITICAL P0 INVARIANT: PRAuditService MUST NOT HAVE BEEN CALLED
    expect(auditSpy).toHaveBeenCalledTimes(0);
  });
});
