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
import { randomUUID } from 'crypto';

export async function POST(req: NextRequest) {
  try {
    const body = await req.json().catch(() => ({}));
    const { prUrl } = body;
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
            planId: process.env.NEVERMINED_PR_AUDIT_PLAN_ID || 'did:nv:plan-hunter-pr-audit-v1',
            settlementRail: 'STRIPE_EXPRESS',
            discoveryManifest: `${req.nextUrl.origin}/nevermined.md`,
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
    const cachedExecution = await NeverminedFacilitator.getCachedExecution(tokenHash, prUrl || '');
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

    // 4. Execute Core PR Audit Workload
    const execution = await PRAuditService.executeAudit({
      prUrl,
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

    // 5. Settle Permissions via Nevermined Facilitator
    const settlement = await NeverminedFacilitator.settlePermissions(paymentSignature, requiredPriceUsd);
    if (!settlement.settled) {
      return NextResponse.json(
        {
          error: 'PaymentSettlementFailed',
          message: 'PR audit completed but Nevermined settlement failed. Result withheld.',
          details: settlement.error,
        },
        { status: 502 }
      );
    }

    // 6. Cache Settled Execution in Durable DB Table
    await NeverminedFacilitator.setCachedExecution(
      tokenHash,
      prUrl,
      settlement.settlementReference || '',
      execution.result,
      requiredPriceUsd
    );

    // 7. Record to Financial Ledger
    const isCanary = paymentSignature.includes('test') || paymentSignature.includes('sim');
    const isStripe = verification.sellerSettlementRail === 'STRIPE_EXPRESS';
    const db = getDb();
    await db.execute(
      `INSERT INTO financial_ledger (
         id, transaction_type, gross_amount, currency, net_amount, fee_amount,
         source_name, external_reference, payout_method, bucket, recorded_at, metadata
       ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        randomUUID(),
        'REVENUE_CAPTURE',
        isCanary ? 0.0 : requiredPriceUsd,
        'USD',
        isCanary ? 0.0 : requiredPriceUsd,
        0.0,
        'nevermined.io/x402',
        settlement.settlementReference || `nvm-${randomUUID()}`,
        'STRIPE',
        isCanary ? 'TEST_PAYMENT' : (isStripe ? 'STRIPE_BALANCE_RECEIVED' : 'PAYOUT_PENDING'),
        new Date().toISOString(),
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
