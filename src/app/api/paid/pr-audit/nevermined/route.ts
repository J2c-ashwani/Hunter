/**
 * Dedicated Nevermined Endpoint: POST /api/paid/pr-audit/nevermined (Wave 2, P0-2)
 * System: Autonomous Revenue Operating System
 *
 * Dedicated entrypoint for Nevermined x402 with Stripe Express bank settlement.
 *
 * Protocol Flow:
 * 1. Challenge: If 'payment-signature' missing -> HTTP 402 with Nevermined plan requirement.
 * 2. Verification: NeverminedFacilitator.verifyPermissions().
 * 3. Execution: PRAuditService.executeAudit().
 * 4. Settlement: NeverminedFacilitator.settlePermissions().
 * 5. Delivery: HTTP 200 with settlement reference.
 */

import { NextRequest, NextResponse } from 'next/server';
import { NeverminedFacilitator } from '@/lib/security/nevermined-facilitator';
import { PRAuditService } from '@/lib/services/pr-audit-service';
import { getDb } from '@/lib/db';
import { getCanonicalBaseUrl } from '@/lib/config/canonical-url';
import { randomUUID } from 'crypto';

export async function POST(req: NextRequest) {
  try {
    const body = await req.json().catch(() => ({}));
    const targetPrUrl = body.prUrl || (body.repoUrl && typeof body.prNumber === 'number' ? `${body.repoUrl.replace(/\/+$/, '')}/pull/${body.prNumber}` : undefined);
    const requiredPriceUsd = 2.0;

    const paymentSignature = req.headers.get('payment-signature');

    if (!paymentSignature) {
      return NextResponse.json(
        {
          error: 'Payment Required',
          message: 'Payment of $2.00 USD required via Nevermined x402 protocol.',
          paymentRequirement: {
            protocol: 'nevermined-x402',
            amount: requiredPriceUsd,
            currency: 'USD',
            paymentHeader: 'payment-signature',
            planId: process.env.NEVERMINED_PR_AUDIT_PLAN_ID || '28551663341393960731440360311939355580627820356344114890725292429670103912068',
            checkoutUrl: process.env.NEVERMINED_CHECKOUT_URL || 'https://nevermined.app/checkout/28551663341393960731440360311939355580627820356344114890725292429670103912068',
            settlementRail: process.env.NEVERMINED_SETTLEMENT_RAIL || 'STABLECOIN',
            discoveryManifest: `${getCanonicalBaseUrl()}/nevermined.md`,
          },
        },
        {
          status: 402,
          headers: {
            'X-Payment-Required': 'payment-signature',
            'X-Price': '2.00 USD',
          },
        }
      );
    }

    const tokenHash = NeverminedFacilitator.hashToken(paymentSignature);

    // 2. Durable Idempotency Check
    const cachedExecution = await NeverminedFacilitator.getCachedExecution(tokenHash, targetPrUrl || '');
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

    // 3. Verify Payment Permissions with Nevermined Facilitator
    const verification = await NeverminedFacilitator.verifyPermissions(paymentSignature, requiredPriceUsd);
    if (!verification.isValid) {
      return NextResponse.json(
        {
          error: 'PaymentVerificationFailed',
          details: verification.error || 'Nevermined payment signature invalid or expired.',
        },
        { status: 403 }
      );
    }

    // 4. Pre-validate Target Resource
    if (!targetPrUrl) {
      return NextResponse.json(
        {
          error: 'SellerAdmissionRejected',
          reasons: ['Missing prUrl or repoUrl + prNumber combination.'],
        },
        { status: 400 }
      );
    }

    // 5. SETTLEMENT BEFORE COMPUTE: Settle Permissions via Nevermined Facilitator FIRST
    // P0 Economic Invariant: Settlement failure causes ZERO Gemini compute and $0 AI cost
    const settlement = await NeverminedFacilitator.settlePermissions(paymentSignature, requiredPriceUsd);
    if (!settlement.settled) {
      return NextResponse.json(
        {
          error: 'PaymentSettlementFailed',
          message: 'Nevermined settlement failed. Workload withheld (zero compute consumed).',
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
      callerRail: 'NEVERMINED_X402',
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
    await NeverminedFacilitator.setCachedExecution(
      tokenHash,
      targetPrUrl || '',
      settlement.settlementReference || '',
      execution.result,
      settlement.sellerSettlementRail || 'STRIPE',
      requiredPriceUsd
    );

    // 7. Record to Financial Ledger
    const isCanary = paymentSignature.includes('test') || paymentSignature.includes('sim') || paymentSignature.includes('canary');
    const isStripe = verification.sellerSettlementRail === 'STRIPE';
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
        isCanary ? 'TEST_PAYMENT' : (isStripe ? 'STRIPE_BALANCE_RECEIVED' : 'PAYOUT_PENDING'),
        isCanary ? 0.0 : requiredPriceUsd,
        0.0,
        isCanary ? 0.0 : requiredPriceUsd,
        'USD',
        1.0,
        isCanary ? 0.0 : requiredPriceUsd,
        'STRIPE',
        'P0802',
        settlement.settlementReference || `nvm-${randomUUID()}`,
        settlement.settlementReference || null,
        JSON.stringify({
          protocol: 'nevermined-x402',
          rail: 'STRIPE_EXPRESS',
          auditId: execution.result.auditId,
          targetRepo: `${execution.result.target.owner}/${execution.result.target.repo}`,
          isCanary,
        }),
      ]
    );

    return NextResponse.json(
      {
        ...execution.result,
        settlementReceipt: {
          settled: true,
          settlementReference: settlement.settlementReference,
          rail: 'STRIPE_EXPRESS',
        },
      },
      { status: 200 }
    );
  } catch (err) {
    return NextResponse.json(
      { error: 'InternalExecutionError', message: (err as Error).message },
      { status: 500 }
    );
  }
}
