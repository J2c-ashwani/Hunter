/**
 * Dedicated Skyfire Endpoint: POST /api/paid/pr-audit/skyfire (Wave 2, P0-2, P0-6)
 * System: Autonomous Revenue Operating System
 *
 * Dedicated entrypoint for AI agents paying via Skyfire KYA-Pay tokens.
 *
 * Protocol Flow:
 * 1. Challenge: If 'kyapay-token' header missing -> HTTP 402 with Skyfire requirements.
 * 2. Verification: SkyfireTokenProcessor.verifyToken() (JWKS ES256, issuer, claims).
 * 3. Execution: PRAuditService.executeAudit() (Delivered first).
 * 4. Settlement: SkyfireTokenProcessor.chargeToken() -> SKYFIRE_SETTLEMENT_PENDING.
 * 5. Delivery: HTTP 200 with Skyfire charge receipt.
 */

import { NextRequest, NextResponse } from 'next/server';
import { SkyfireTokenProcessor } from '@/lib/security/skyfire-token-processor';
import { SkyfireSellerGate } from '@/lib/engine/skyfire-seller-gate';
import { PRAuditService } from '@/lib/services/pr-audit-service';
import { getDb } from '@/lib/db';
import { randomUUID } from 'crypto';

export async function POST(req: NextRequest) {
  try {
    const body = await req.json().catch(() => ({}));
    const { token: bodyToken } = body;
    const targetPrUrl = body.prUrl || (body.repoUrl && typeof body.prNumber === 'number' ? `${body.repoUrl.replace(/\/+$/, '')}/pull/${body.prNumber}` : undefined);
    const requiredPriceUsd = 2.0;

    // 1. Inspect Skyfire token: checks registered delivery headers (kyapay-token, skyfire-pay-id, fallback, or body)
    const configuredHeader = process.env.SKYFIRE_TOKEN_HEADER || 'kyapay-token';
    const token = req.headers.get(configuredHeader) ||
                  req.headers.get('kyapay-token') ||
                  req.headers.get('skyfire-pay-id') ||
                  req.headers.get('skyfire-pay-token') ||
                  bodyToken;

    if (!token) {
      return NextResponse.json(
        {
          error: 'Payment Required',
          message: 'Payment of $2.00 USD required via Skyfire token.',
          paymentRequirement: {
            protocol: 'skyfire-kyapay',
            amount: requiredPriceUsd,
            currency: 'USD',
            deliveryMethod: 'header',
            header: configuredHeader,
            alternateHeaders: ['kyapay-token', 'skyfire-pay-id'],
            serviceId: process.env.SKYFIRE_SERVICE_ID || 'hunter-pr-audit-v1',
            jwksUrl: SkyfireTokenProcessor.JWKS_URL,
            issuer: SkyfireTokenProcessor.EXPECTED_ISSUER,
          },
        },
        {
          status: 402,
          headers: {
            'Content-Type': 'application/json',
          },
        }
      );
    }

    // 2. Verify Skyfire Token claims & signature
    const verification = await SkyfireTokenProcessor.verifyToken(token, requiredPriceUsd);
    if (!verification.isValid) {
      return NextResponse.json(
        {
          error: 'PaymentVerificationFailed',
          details: verification.error || 'Invalid or expired Skyfire token.',
        },
        { status: 403 }
      );
    }

    // 2b. Introspect Token Validity & Balance BEFORE spending AI compute (P0 Economic Defense)
    const introspection = await SkyfireTokenProcessor.introspectToken(token, requiredPriceUsd);
    if (!introspection.isValid || !introspection.active) {
      return NextResponse.json(
        {
          error: 'TokenIntrospectionFailed',
          message: 'Skyfire token introspection failed: Token is inactive, revoked, or has insufficient balance.',
          details: introspection.error,
          remainingBalanceUsd: introspection.remainingBalanceUsd,
        },
        { status: 402 }
      );
    }

    // 2c. Check Durable Idempotency Cache (token_jti + normalized prUrl)
    const tokenJti = introspection.jti || SkyfireTokenProcessor.hashToken(token);
    const cachedExecution = await SkyfireTokenProcessor.getCachedExecution(tokenJti, targetPrUrl || '');
    if (cachedExecution) {
      return NextResponse.json(
        {
          ...cachedExecution.auditPayload,
          settlementReceipt: {
            chargeId: cachedExecution.settlementReference,
            settlementState: 'SKYFIRE_SETTLEMENT_PENDING',
            estimatedSettlementWindowHours: 51,
            protocol: 'skyfire-kyapay',
            cached: true,
          },
        },
        { status: 200 }
      );
    }

    // 3. Obtain PR Audit Workload (Reuse uncharged cache if buyer is retrying payment, or compute fresh)
    let auditResult = await SkyfireTokenProcessor.getCachedUnchargedAudit(tokenJti, targetPrUrl || '');
    let computeCost = 0.0;

    if (!auditResult) {
      const execution = await PRAuditService.executeAudit({
        prUrl: targetPrUrl,
        repoUrl: body.repoUrl,
        prNumber: body.prNumber,
        pricePaidUsd: requiredPriceUsd,
        callerRail: 'SKYFIRE',
        paymentToken: token,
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
      auditResult = execution.result;
      computeCost = execution.economics?.estimatedComputeCostUsd || execution.computeBudgetUsd || 0.0;
    }

    // 4. Charge Token via official Skyfire Charge Token API
    // The safe flow: validate token -> introspect -> idempotency -> compute -> charge accepted -> ONLY THEN return result
    const charge = await SkyfireTokenProcessor.chargeToken(token, requiredPriceUsd);
    if (!charge.charged) {
      // Retain cached uncharged audit internally so buyer can retry payment without rerunning Gemini
      await SkyfireTokenProcessor.setCachedUnchargedAudit(tokenJti, targetPrUrl || '', auditResult);

      return NextResponse.json(
        {
          error: 'PaymentChargeFailed',
          message: 'PR audit completed but token charge was rejected by Skyfire facilitator. Result withheld pending valid payment.',
          details: charge.error,
        },
        { status: 502 }
      );
    }

    // Persist settled execution to durable idempotency cache
    await SkyfireTokenProcessor.setCachedExecution(
      tokenJti,
      targetPrUrl || '',
      charge.chargeId || `skyfire-${randomUUID().slice(0, 8)}`,
      auditResult,
      requiredPriceUsd
    );

    // 5. Record to Financial Ledger: strictly SKYFIRE_SETTLEMENT_PENDING (P0-6 Accounting Invariant)
    const isCanary = token.includes('test') || token.includes('sim') || token.includes('canary');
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
        isCanary ? 'TEST_PAYMENT' : 'SKYFIRE_SETTLEMENT_PENDING',
        isCanary ? 0.0 : requiredPriceUsd,
        0.0,
        isCanary ? 0.0 : requiredPriceUsd,
        'USD',
        1.0,
        isCanary ? 0.0 : requiredPriceUsd,
        'CRYPTO',
        'P0802',
        charge.chargeId || `skyfire-${randomUUID()}`,
        charge.chargeId || null,
        JSON.stringify({
          protocol: 'skyfire-kyapay',
          rail: 'SKYFIRE',
          chargeId: charge.chargeId,
          auditId: auditResult.auditId,
          targetRepo: `${auditResult.target.owner}/${auditResult.target.repo}`,
          settlementWindowHours: charge.estimatedSettlementWindowHours,
          isCanary,
        }),
      ]
    );

    return NextResponse.json(
      {
        ...auditResult,
        settlementReceipt: {
          chargeId: charge.chargeId,
          settlementState: charge.settlementState,
          estimatedSettlementWindowHours: charge.estimatedSettlementWindowHours,
          protocol: 'skyfire-kyapay',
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
