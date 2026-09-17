/**
 * Dedicated Coinbase x402 v2 Endpoint: POST /api/paid/pr-audit/x402 (Wave 2, P0-1, P0-2, P0-5)
 * System: Autonomous Revenue Operating System
 *
 * Dedicated entrypoint for Coinbase Developer Platform (CDP) x402 v2 on Base Mainnet.
 * Indexed by CDP Bazaar and discovered on Agentic Market.
 *
 * Protocol Flow:
 * 1. Challenge: If 'payment-signature' header missing -> HTTP 402 with 'PAYMENT-REQUIRED' header.
 * 2. Verification: CDPX402Facilitator.verifyPayment().
 * 3. Execution: PRAuditService.executeAudit().
 * 4. Settlement: CDPX402Facilitator.settlePayment().
 * 5. Delivery: HTTP 200 with 'PAYMENT-RESPONSE' header.
 */

import { NextRequest, NextResponse } from 'next/server';
import { CDPX402Facilitator } from '@/lib/security/cdp-x402-facilitator';
import { PRAuditService } from '@/lib/services/pr-audit-service';
import { getDb } from '@/lib/db';
import { getCanonicalBaseUrl } from '@/lib/config/canonical-url';
import { randomUUID } from 'crypto';

export async function POST(req: NextRequest) {
  try {
    const body = await req.json().catch(() => ({}));
    const targetPrUrl = body.prUrl || (body.repoUrl && typeof body.prNumber === 'number' ? `${body.repoUrl.replace(/\/+$/, '')}/pull/${body.prNumber}` : undefined);
    const requiredPriceUsd = 2.0; // $2.00 USD per audit
    const canonicalUrl = `${getCanonicalBaseUrl()}/api/paid/pr-audit/x402`;

    // 1. Check for official x402 v2 payment header: PAYMENT-SIGNATURE
    const paymentSignature = req.headers.get('payment-signature');

    if (!paymentSignature) {
      const { headerValue, challengePayload } = CDPX402Facilitator.buildPaymentRequiredHeader(
        canonicalUrl,
        requiredPriceUsd
      );

      return NextResponse.json(
        {
          error: 'Payment Required',
          message: 'Payment of 2.00 USDC on Base (eip155:8453) required via x402 v2 protocol.',
          paymentRequired: challengePayload,
        },
        {
          status: 402,
          headers: {
            'PAYMENT-REQUIRED': headerValue,
            'Content-Type': 'application/json',
          },
        }
      );
    }

    const tokenHash = CDPX402Facilitator.hashToken(paymentSignature);

    // 2. Durable Idempotency Check
    const cachedExecution = await CDPX402Facilitator.getCachedExecution(tokenHash, targetPrUrl || '');
    if (cachedExecution) {
      return NextResponse.json(
        {
          ...cachedExecution.auditPayload,
          idempotentDelivery: true,
          cachedAt: cachedExecution.cachedAt,
          settlementReference: cachedExecution.settlementReference,
        },
        { status: 200 }
      );
    }

    // 3. Verify Payment Signature via CDP Facilitator
    const verification = await CDPX402Facilitator.verifyPayment(paymentSignature, requiredPriceUsd);
    if (!verification.isValid) {
      return NextResponse.json(
        {
          error: 'PaymentVerificationFailed',
          details: verification.error || 'Payment signature invalid or expired.',
        },
        { status: 403 }
      );
    }

    // 4. Pre-validate Target Resource & Admission BEFORE spending settlement/compute
    if (!targetPrUrl) {
      return NextResponse.json(
        {
          error: 'SellerAdmissionRejected',
          reasons: ['Missing prUrl or repoUrl + prNumber combination.'],
        },
        { status: 400 }
      );
    }

    // 5. SETTLEMENT BEFORE COMPUTE: Settle Payment on Base via CDP Facilitator FIRST
    // P0 Economic Invariant: Settlement failure causes ZERO Gemini compute and $0 AI cost
    const settlement = await CDPX402Facilitator.settlePayment(paymentSignature, requiredPriceUsd);
    if (!settlement.settled) {
      return NextResponse.json(
        {
          error: 'PaymentSettlementFailed',
          message: 'On-chain settlement failed with facilitator. Workload withheld (zero compute consumed).',
          details: settlement.error,
        },
        { status: 502 }
      );
    }

    // 6. Execute Core PR Audit Workload ONLY AFTER SUCCESSFUL SETTLEMENT
    const execution = await PRAuditService.executeAudit({
      prUrl: targetPrUrl,
      repoUrl: body.repoUrl,
      prNumber: body.prNumber,
      pricePaidUsd: requiredPriceUsd,
      callerRail: 'CDP_X402_BASE',
      paymentToken: paymentSignature,
      requesterIp: req.headers.get('x-forwarded-for') || undefined,
    });

    if (!execution.admitted || !execution.result) {
      return NextResponse.json(
        {
          error: 'SellerAdmissionRejected',
          reasons: execution.blockerReasons,
          economics: execution.economics,
        },
        { status: 400 }
      );
    }

    // 6. Cache Settled Execution in Durable DB Table
    await CDPX402Facilitator.setCachedExecution(
      tokenHash,
      targetPrUrl || '',
      settlement.transactionHash || '',
      execution.result,
      requiredPriceUsd
    );

    // 7. Record to Financial Ledger
    const isCanary = paymentSignature.includes('test') || paymentSignature.includes('sim') || paymentSignature.includes('canary');
    const db = getDb();
    await db.execute(
      `INSERT INTO financial_ledger (
         id, timestamp, bucket, gross_amount, fees, net_amount, currency,
         exchange_rate_to_usd, net_usd_equivalent, payout_method, purpose_code,
         external_reference, payout_transaction_id, notes
       ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        randomUUID(),
        new Date().toISOString(),
        isCanary ? 'TEST_PAYMENT' : 'CRYPTO_WALLET_RECEIVED',
        isCanary ? 0.0 : requiredPriceUsd,
        0.0,
        isCanary ? 0.0 : requiredPriceUsd,
        'USDC',
        1.0,
        isCanary ? 0.0 : requiredPriceUsd,
        'CRYPTO',
        'P0802',
        settlement.transactionHash || `x402-${randomUUID()}`,
        settlement.transactionHash || null,
        JSON.stringify({
          protocol: 'x402-v2',
          rail: 'CDP_X402_BASE',
          network: 'eip155:8453',
          payerAddress: verification.payerAddress,
          auditId: execution.result.auditId,
          targetRepo: `${execution.result.target.owner}/${execution.result.target.repo}`,
          isCanary,
        }),
      ]
    );

    // 8. Deliver Completed Audit with PAYMENT-RESPONSE Header
    const paymentResponseHeader = CDPX402Facilitator.buildPaymentResponseHeader(settlement);

    return NextResponse.json(
      {
        ...execution.result,
        settlementReceipt: {
          settled: true,
          network: 'eip155:8453',
          transactionHash: settlement.transactionHash,
          facilitator: 'CDP Facilitator v2',
        },
      },
      {
        status: 200,
        headers: {
          'PAYMENT-RESPONSE': paymentResponseHeader,
          'Content-Type': 'application/json',
        },
      }
    );
  } catch (err) {
    return NextResponse.json(
      { error: 'InternalExecutionError', message: (err as Error).message },
      { status: 500 }
    );
  }
}
