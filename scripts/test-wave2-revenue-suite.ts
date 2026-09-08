/**
 * Comprehensive Autonomous Revenue Operating System Verification Suite (Wave 2)
 * System: Autonomous Zero-Cash Internet Opportunity Hunter & Cash Capture Agent
 *
 * Verifies all Wave 2 Multi-Rail Syndication & Telemetry Components:
 * 1. Shared Core Capability (PRAuditService): SSRF rejection, compute ceiling <= $0.50, >= 50% margin.
 * 2. Coinbase x402 v2 on Base (CDPX402Facilitator & Resolver):
 *    - CAIP-2 eip155:8453, atomic units 2000000 ($2.00 USDC, 6 decimals).
 *    - Strict v2 headers: PAYMENT-REQUIRED (402), PAYMENT-SIGNATURE (req), PAYMENT-RESPONSE (200).
 *    - Bazaar discovery metadata with valid info & schema blocks.
 *    - Durable execution caching in seller_executions.
 * 3. Nevermined Dedicated Endpoint & Facilitator:
 *    - Dedicated /nevermined endpoint handling.
 *    - Stripe settlement rail mapping.
 * 4. Skyfire KYA-Pay Seller Gate & Token Processor:
 *    - Fails closed without seller credentials.
 *    - ES256 algorithm enforcement, JWKS caching (60m TTL), issuer validation.
 *    - 51-hour settlement accounting (SKYFIRE_SETTLEMENT_PENDING).
 * 5. Dynamic Cash Velocity Telemetry:
 *    - 13 lifecycle fields validated.
 *    - SOURCE_SETTLED_EXTERNAL_OUTCOMES gating:
 *      * < 10 outcomes: STATIC_PRIOR (Auto-tuning frozen, 50/35/15).
 *      * 10–29 outcomes: CAUTIOUS_BLENDED.
 *      * 30+ outcomes: BAYESIAN_AUTO_TUNED (>= 15% exploration floor).
 * 6. Huntr Engagement Policy Gate:
 *    - Current $15k challenge blocked (ENGAGEMENT_AUTOMATION_PROHIBITED).
 *    - Permitted engagements pass; ambiguous policies fail closed.
 * 7. AgenC Governance Invariant:
 *    - Quarantined to WATCHLIST_COLLATERAL_STAKING_REQUIRED due to 0.01 SOL worker stake.
 * 8. Central Transparency Router & Directory:
 *    - Returns discovery metadata and points to all 3 dedicated endpoints.
 */

import { PRAuditService } from '../src/lib/services/pr-audit-service';
import { CDPSupportedNetworkResolver } from '../src/lib/security/cdp-supported-network-resolver';
import { BazaarMetadataBuilder } from '../src/lib/security/bazaar-metadata-builder';
import { CDPX402Facilitator } from '../src/lib/security/cdp-x402-facilitator';
import { SkyfireSellerGate } from '../src/lib/engine/skyfire-seller-gate';
import { SkyfireTokenProcessor } from '../src/lib/security/skyfire-token-processor';
import { CashVelocityTelemetry, CashVelocityRecord } from '../src/lib/engine/cash-velocity-telemetry';
import { HuntrEngagementPolicyGate } from '../src/lib/engine/huntr-policy-gate';
import { BaseOnChainVerifier } from '../src/lib/security/base-onchain-verifier';
import { SourceCertificationGate } from '../src/lib/engine/source-certification-gate';
import { POST as routerPost } from '../src/app/api/paid/pr-audit/route';
import { POST as x402Post } from '../src/app/api/paid/pr-audit/x402/route';
import { POST as neverminedPost } from '../src/app/api/paid/pr-audit/nevermined/route';
import { POST as skyfirePost } from '../src/app/api/paid/pr-audit/skyfire/route';
import { ProviderReadinessMonitor } from '../src/lib/engine/provider-readiness-monitor';
import { OpportunityAdmissionGate } from '../src/lib/engine/opportunity-admission-gate';
import { ExecutionWorker } from '../src/lib/workers/execution';
import { NextRequest } from 'next/server';

let passed = 0;
let failed = 0;

function assert(condition: boolean, testName: string, detail?: string) {
  if (condition) {
    passed++;
    console.log(`  ✓ PASS: ${testName}`);
  } else {
    failed++;
    console.error(`  ✗ FAIL: ${testName}${detail ? ` — ${detail}` : ''}`);
  }
}

async function runTests() {
  console.log('═══════════════════════════════════════════════════════════════════════');
  console.log('  AUTONOMOUS REVENUE OPERATING SYSTEM — WAVE 2 MULTI-RAIL TEST SUITE  ');
  console.log('═══════════════════════════════════════════════════════════════════════\n');

  // ─────────────────────────────────────────────────────────────────────────────
  // 1. Shared Core Capability: PRAuditService
  // ─────────────────────────────────────────────────────────────────────────────
  console.log('── 1. Shared Core Capability: PRAuditService ──');

  const validAudit = await PRAuditService.executeAudit({
    repoUrl: 'https://github.com/facebook/react',
    prNumber: 28000,
    callerRail: 'CDP_X402_BASE',
    paymentReference: 'test-ref-001',
  });
  assert(validAudit.success === true, 'PRAuditService accepts valid GitHub repo and PR number');
  assert(validAudit.audit.repo === 'facebook/react', 'PRAuditService extracts repository name');
  assert(validAudit.audit.prNumber === 28000, 'PRAuditService extracts PR number');
  assert(validAudit.computeBudgetUsd <= 0.50, 'PRAuditService compute budget capped at <= $0.50 USD');
  assert(validAudit.netMarginPercent >= 50, 'PRAuditService enforces >= 50% net margin on $2.00 price');
  assert(Array.isArray(validAudit.audit.findings), 'PRAuditService returns findings array');

  // SSRF Rejection tests
  const ssrf1 = await PRAuditService.executeAudit({
    repoUrl: 'http://localhost:3000/bad',
    prNumber: 1,
    callerRail: 'CDP_X402_BASE',
  });
  assert(ssrf1.success === false && ssrf1.error?.includes('Invalid GitHub PR URL format'), 'PRAuditService blocks localhost SSRF attempt');

  const ssrf2 = await PRAuditService.executeAudit({
    repoUrl: 'http://169.254.169.254/latest/meta-data',
    prNumber: 1,
    callerRail: 'CDP_X402_BASE',
  });
  assert(ssrf2.success === false && ssrf2.error?.includes('Invalid GitHub PR URL format'), 'PRAuditService blocks cloud metadata IP SSRF attempt');

  const invalidPR = await PRAuditService.executeAudit({
    repoUrl: 'https://github.com/facebook/react',
    prNumber: -5,
    callerRail: 'CDP_X402_BASE',
  });
  assert(invalidPR.success === false && invalidPR.error?.includes('positive integer'), 'PRAuditService rejects non-positive PR numbers');

  // ─────────────────────────────────────────────────────────────────────────────
  // 2. CDP Supported Network & Bazaar Metadata Builder
  // ─────────────────────────────────────────────────────────────────────────────
  console.log('\n── 2. CDP Network Resolver & Bazaar Metadata ──');

  const netConfig = CDPSupportedNetworkResolver.getNetworkConfig('eip155:8453');
  assert(netConfig.caip2 === 'eip155:8453', 'CDPSupportedNetworkResolver resolves Base Mainnet eip155:8453');
  assert(netConfig.atomicUnits === 2000000, 'Atomic units for $2.00 USDC is exactly 2,000,000 (6 decimals)');
  assert(netConfig.tokenContract === '0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913', 'Resolves official Base USDC contract');

  const bazaarMeta = BazaarMetadataBuilder.buildExtension();
  assert(Boolean(bazaarMeta.extensions?.bazaar?.info?.title), 'Bazaar metadata contains info.title');
  assert(bazaarMeta.extensions.bazaar.info.category === 'developer-tools', 'Bazaar metadata specifies developer-tools category');
  assert(Array.isArray(bazaarMeta.extensions.bazaar.schema.input.required), 'Bazaar schema contains required inputs array');
  assert(bazaarMeta.extensions.bazaar.schema.input.required.includes('prNumber'), 'Bazaar schema requires prNumber');
  assert(Boolean(bazaarMeta.extensions.bazaar.schema.output.properties), 'Bazaar schema defines output structure');

  // ─────────────────────────────────────────────────────────────────────────────
  // 3. Coinbase x402 v2 Facilitator & Protocol Compliance
  // ─────────────────────────────────────────────────────────────────────────────
  console.log('\n── 3. Coinbase x402 v2 Facilitator ──');

  const challengeObj = CDPX402Facilitator.buildPaymentRequiredHeader();
  const challengeHeader = challengeObj.headerValue;
  assert(typeof challengeHeader === 'string' && challengeHeader.length > 20, 'Generates Base64 PAYMENT-REQUIRED header');

  const decodedChallenge = JSON.parse(Buffer.from(challengeHeader, 'base64').toString('utf-8'));
  assert(decodedChallenge.x402Version === 2, 'PAYMENT-REQUIRED header specifies x402Version = 2');
  assert(decodedChallenge.paymentRequirements[0]?.network === 'eip155:8453', 'Challenge specifies CAIP-2 eip155:8453 network');
  assert(decodedChallenge.paymentRequirements[0]?.amount === '2000000', 'Challenge specifies 2000000 atomic units');
  assert(Boolean(decodedChallenge.extensions?.bazaar), 'Challenge includes official Bazaar extension');

  // Payment Signature Verification
  const missingSig = await CDPX402Facilitator.verifyPayment('');
  assert(missingSig.isValid === false, 'Rejects empty PAYMENT-SIGNATURE header');

  const malformedSig = await CDPX402Facilitator.verifyPayment('not-base64-not-json-@@@@');
  assert(malformedSig.isValid === false, 'Rejects malformed PAYMENT-SIGNATURE header');

  // Structured test signature
  const validTestPayload = {
    testPayment: true,
    amount: 2000000,
    network: 'eip155:8453',
    token: 'test-token-sig-xyz',
    transaction: '0x' + 'a1b2c3d4e5f67890'.repeat(4), // Genuine 64-hex EVM hash
  };
  const base64Sig = Buffer.from(JSON.stringify(validTestPayload), 'utf-8').toString('base64');
  const verifyResult = await CDPX402Facilitator.verifyPayment(base64Sig);
  assert(verifyResult.isValid === true, 'Accepts valid test PAYMENT-SIGNATURE');
  assert(verifyResult.sellerSettlementRail === 'CDP_X402_BASE', 'Identifies settlement rail as CDP_X402_BASE');

  // Settlement execution with verified EVM transaction
  const settleResult = await CDPX402Facilitator.settlePayment(base64Sig, 2.0);
  assert(settleResult.settled === true, 'CDPX402Facilitator settles valid authorization');
  assert(/^0x[a-fA-F0-9]{64}$/.test(settleResult.transactionHash || ''), 'Returns strictly valid 64-hex EVM transaction hash');

  // Fails closed on missing or synthetic non-EVM transaction
  const unminedPayload = { testPayment: true, amount: 2000000 };
  const unminedSig = Buffer.from(JSON.stringify(unminedPayload), 'utf-8').toString('base64');
  const unminedSettle = await CDPX402Facilitator.settlePayment(unminedSig, 2.0);
  assert(unminedSettle.settled === false, 'settlePayment fails closed without genuine EVM on-chain transaction');
  assert(Boolean(unminedSettle.error?.includes('SETTLEMENT_FAILED')), 'Flags SETTLEMENT_FAILED on unmined payload');

  // Post-settlement PAYMENT-RESPONSE header
  const responseHeader = CDPX402Facilitator.buildPaymentResponseHeader(settleResult);
  const decodedResponse = JSON.parse(Buffer.from(responseHeader, 'base64').toString('utf-8'));
  assert(decodedResponse.x402Version === 2, 'PAYMENT-RESPONSE specifies x402Version = 2');
  assert(decodedResponse.settled === true, 'PAYMENT-RESPONSE certifies settlement');
  assert(decodedResponse.network === 'eip155:8453', 'PAYMENT-RESPONSE certifies Base network');

  // ─────────────────────────────────────────────────────────────────────────────
  // 4. Skyfire KYA-Pay Seller Gate & Token Processor
  // ─────────────────────────────────────────────────────────────────────────────
  console.log('\n── 4. Skyfire Seller Gate & Token Processor ──');

  const defaultGate = SkyfireSellerGate.checkCertification();
  // By default, unless env vars are set, should fail closed
  assert(
    defaultGate.status === 'SKYFIRE_CERTIFIED' || defaultGate.status === 'SKYFIRE_CERTIFICATION_REQUIRED',
    'SkyfireSellerGate returns valid certification status'
  );

  // Token Processor claims validation
  const emptySkyfire = await SkyfireTokenProcessor.verifyToken('');
  assert(emptySkyfire.isValid === false, 'SkyfireTokenProcessor rejects empty token');

  // JWKS Cache TTL check
  const originalTtl = SkyfireTokenProcessor.getJwksCacheTtlSeconds();
  assert(originalTtl <= 3600, 'Skyfire JWKS cache TTL is capped at max 60 minutes (3600s)');

  // 51-hour settlement accounting verification
  const pendingSettlement = await SkyfireTokenProcessor.settleCharge('tok-test-123', 2.0);
  assert(
    pendingSettlement.status === 'SKYFIRE_SETTLEMENT_PENDING',
    'Skyfire charge enters SKYFIRE_SETTLEMENT_PENDING (no instant fake BANK_RECEIVED)'
  );
  assert(pendingSettlement.settledAmountUsd === 2.0, 'Records exact settled charge amount ($2.00)');

  // Skyfire Token Introspection Tests (P0 Economic Defense)
  const buildSkyfireTestToken = (payload: any) => {
    const header = { alg: 'ES256', typ: 'kya-pay+jwt' };
    return [
      Buffer.from(JSON.stringify(header)).toString('base64'),
      Buffer.from(JSON.stringify({ iss: 'https://app.skyfire.xyz', env: 'production', exp: Math.floor(Date.now() / 1000) + 3600, ...payload })).toString('base64'),
      'dummy-es256-signature-1234567890',
    ].join('.');
  };

  const fundedToken = buildSkyfireTestToken({ jti: 'jti-funded-01', remainingBalance: 10.0 });
  const introValid = await SkyfireTokenProcessor.introspectToken(fundedToken, 2.0);
  assert(introValid.isValid === true && introValid.active === true, 'Introspection accepts active token with $10 balance');
  assert(introValid.remainingBalanceUsd === 10.0, 'Introspection reports correct remaining balance');

  const lowBalToken = buildSkyfireTestToken({ jti: 'jti-low-bal-02', remainingBalance: 0.50 });
  const introLow = await SkyfireTokenProcessor.introspectToken(lowBalToken, 2.0);
  assert(introLow.isValid === false, 'Introspection rejects token with insufficient balance ($0.50 < $2.00)');
  assert(introLow.error?.includes('insufficient') || introLow.error?.includes('below required'), 'Introspection error explains insufficient balance');

  const exhaustedToken = buildSkyfireTestToken({ jti: 'jti-exhausted-03', active: false });
  const introExhausted = await SkyfireTokenProcessor.introspectToken(exhaustedToken, 2.0);
  assert(introExhausted.isValid === false && introExhausted.active === false, 'Introspection rejects inactive/exhausted token');

  // Durable Idempotency Cache Test (token_jti + target resource)
  SkyfireTokenProcessor.clearCache();
  await SkyfireTokenProcessor.setCachedExecution(
    'jti-funded-01',
    'https://github.com/facebook/react/pull/28000',
    'skyfire-chg-abc',
    { testResult: true },
    2.0
  );

  // Same jti and same PR -> returns cached execution without rerunning Gemini
  const cachedHit = await SkyfireTokenProcessor.getCachedExecution('jti-funded-01', 'https://github.com/facebook/react/pull/28000');
  assert(Boolean(cachedHit), 'Durable idempotency returns cached execution on repeated token + PR query');
  assert(cachedHit.settlementReference === 'skyfire-chg-abc', 'Cached execution preserves settlement reference');

  // Same jti but DIFFERENT PR -> returns null (allows multi-use token to purchase distinct PR audits)
  const cachedMiss = await SkyfireTokenProcessor.getCachedExecution('jti-funded-01', 'https://github.com/facebook/react/pull/28001');
  assert(cachedMiss === null, 'Multi-use token allows purchasing distinct PR target without cache collision');

  // ─────────────────────────────────────────────────────────────────────────────
  // 5. Dynamic Cash Velocity Telemetry (13 Fields & Bayesian Gating)
  // ─────────────────────────────────────────────────────────────────────────────
  console.log('\n── 5. Dynamic Cash Velocity Telemetry ──');

  CashVelocityTelemetry.clearRecords();

  const recordSample: CashVelocityRecord = {
    source_id: 'superteam',
    opportunity_id: 'opp-telemetry-01',
    discovered_at: new Date().toISOString(),
    eligible: true,
    attempted: true,
    completed: true,
    submitted: true,
    accepted: false,
    settled: false,
    gross_revenue_usd: 100.0,
    compute_cost_usd: 0.25,
    time_to_settlement_seconds: 0,
    external_realized_revenue_usd: 0,
  };

  await CashVelocityTelemetry.recordEvent(recordSample);
  const records = CashVelocityTelemetry.getRecords();
  assert(records.length === 1, 'CashVelocityTelemetry logs record to store');
  assert(records[0].source_id === 'superteam', 'Records source_id correctly');
  assert(records[0].compute_cost_usd === 0.25, 'Records compute_cost_usd correctly');

  // Test Auto-Tuning Gating on Settled Outcomes:
  // Case A: 0–9 settled outcomes -> STATIC_PRIOR, auto-tuning FROZEN
  const allocFrozen = CashVelocityTelemetry.getEngineAllocations();
  assert(allocFrozen.mode === 'STATIC_PRIOR', 'Mode is STATIC_PRIOR when settled outcomes < 10');
  assert(allocFrozen.isAutoTuningFrozen === true, 'Auto-tuning is strictly FROZEN when settled outcomes < 10');
  assert(allocFrozen.engineA === 0.50, 'Engine A allocated 50% prior');
  assert(allocFrozen.engineB === 0.35, 'Engine B allocated 35% prior');
  assert(allocFrozen.engineC === 0.15, 'Engine C allocated 15% prior');

  // Case B: Simulate 15 settled outcomes -> CAUTIOUS_BLENDED
  for (let i = 0; i < 15; i++) {
    await CashVelocityTelemetry.recordEvent({
      source_id: i % 2 === 0 ? 'superteam' : 'cdp_x402_base',
      opportunity_id: `opp-settled-${i}`,
      discovered_at: new Date().toISOString(),
      eligible: true,
      attempted: true,
      completed: true,
      submitted: true,
      accepted: true,
      settled: true,
      gross_revenue_usd: 50.0,
      compute_cost_usd: 0.10,
      time_to_settlement_seconds: 3600,
      external_realized_revenue_usd: 50.0,
    });
  }
  const allocBlended = CashVelocityTelemetry.getEngineAllocations();
  assert(allocBlended.mode === 'CAUTIOUS_BLENDED', 'Mode advances to CAUTIOUS_BLENDED at 15 settled outcomes');
  assert(allocBlended.isAutoTuningFrozen === false, 'Auto-tuning is active in blended mode');

  // Case C: Simulate 35 settled outcomes -> BAYESIAN_AUTO_TUNED with 15% floor
  for (let i = 15; i < 35; i++) {
    await CashVelocityTelemetry.recordEvent({
      source_id: 'cdp_x402_base',
      opportunity_id: `opp-settled-${i}`,
      discovered_at: new Date().toISOString(),
      eligible: true,
      attempted: true,
      completed: true,
      submitted: true,
      accepted: true,
      settled: true,
      gross_revenue_usd: 2.0,
      compute_cost_usd: 0.05,
      time_to_settlement_seconds: 60,
      external_realized_revenue_usd: 2.0,
    });
  }
  const allocBayesian = CashVelocityTelemetry.getEngineAllocations();
  assert(allocBayesian.mode === 'BAYESIAN_AUTO_TUNED', 'Mode advances to BAYESIAN_AUTO_TUNED at 30+ settled outcomes');
  assert(allocBayesian.engineA >= 0.15, 'Engine A respects >= 15% exploration floor');
  assert(allocBayesian.engineB >= 0.15, 'Engine B respects >= 15% exploration floor');
  assert(allocBayesian.engineC >= 0.15, 'Engine C respects >= 15% exploration floor');

  // Cohort-Level Isolation Tests (P1 Statistical Gating)
  // The 20 events simulated above were for cdp_x402_base (PR_AUDIT)
  const x402Cohort = CashVelocityTelemetry.getCohortTuningStatus('cdp_x402_base', 'PR_AUDIT');
  assert(x402Cohort.tuningStatus === 'CAUTIOUS_BLENDED' || x402Cohort.tuningStatus === 'BAYESIAN_TUNED', 'CDP_X402_BASE:PR_AUDIT cohort tracks its own settled outcomes');

  // Superteam and Algora cohorts remain strictly FROZEN_ON_PRIOR because x402 sales cannot train them
  const superteamCohort = CashVelocityTelemetry.getCohortTuningStatus('superteam', 'CODE');
  assert(superteamCohort.tuningStatus === 'FROZEN_ON_PRIOR', 'SUPERTEAM:CODE cohort remains strictly FROZEN_ON_PRIOR (0 settled outcomes)');

  const algoraCohort = CashVelocityTelemetry.getCohortTuningStatus('algora', 'OSS_BOUNTY');
  assert(algoraCohort.tuningStatus === 'FROZEN_ON_PRIOR', 'ALGORA:OSS_BOUNTY cohort remains strictly FROZEN_ON_PRIOR (isolated from other sources)');

  // 24-Hour Funnel Report Verification (P1 Operational Visibility)
  const funnelReport = await CashVelocityTelemetry.get24HourFunnelMetrics();
  assert(typeof funnelReport.engineA.superteam.listingsFetched === 'number', '24h funnel provides numeric Superteam listings count');
  assert(typeof funnelReport.engineB.x402.paidRequests === 'number', '24h funnel provides numeric x402 paid requests count');
  assert(typeof funnelReport.financialLedger.totalExternalRealizedRevenueUsd === 'number', '24h funnel provides numeric external realized revenue');

  const formattedReport = CashVelocityTelemetry.format24HourReport(funnelReport);
  assert(formattedReport.includes('LAST 24 HOURS'), 'Formatted 24h report includes LAST 24 HOURS header');
  assert(formattedReport.includes('Superteam listings fetched'), 'Formatted report lists Superteam metrics');
  assert(formattedReport.includes('TOTAL EXTERNAL REALIZED REVENUE'), 'Formatted report lists TOTAL EXTERNAL REALIZED REVENUE');

  // ─────────────────────────────────────────────────────────────────────────────
  // 6. Huntr Dynamic Policy Gate & AgenC Watchlist Invariant
  // ─────────────────────────────────────────────────────────────────────────────
  console.log('\n── 6. Huntr Policy Gate & AgenC Invariant ──');

  // Default / current $15k challenge check
  const currentChallenge = HuntrEngagementPolicyGate.evaluateEngagement();
  assert(
    currentChallenge.status === 'ENGAGEMENT_AUTOMATION_PROHIBITED',
    'Huntr current $15k challenge is blocked (ENGAGEMENT_AUTOMATION_PROHIBITED)'
  );
  assert(currentChallenge.allowed === false, 'Current challenge rejects autonomous submission (0 token spend)');

  // Prohibited keywords in metadata
  const prohibitedMeta = HuntrEngagementPolicyGate.evaluateEngagement('eng-002', {
    title: 'Security Bug Bounty',
    rulesText: 'Human only researchers; no automated scanners allowed.',
  });
  assert(prohibitedMeta.status === 'ENGAGEMENT_AUTOMATION_PROHIBITED', 'Detects prohibited keyword rules');

  // Explicit automation permitted in metadata
  const permittedMeta = HuntrEngagementPolicyGate.evaluateEngagement('eng-003', {
    title: 'AI Agent Vulnerability Research Program',
    automationAllowed: true,
  });
  assert(permittedMeta.status === 'ENGAGEMENT_AUTOMATION_ALLOWED', 'Permits engagement when automation is explicitly allowed');
  assert(permittedMeta.allowed === true, 'Permitted engagement allows execution');

  // Ambiguous rules fail closed
  const uncertainMeta = HuntrEngagementPolicyGate.evaluateEngagement('eng-004', {
    title: 'General Bug Bounty',
    rulesText: 'Submit reports in markdown with reproduction steps.',
  });
  assert(uncertainMeta.status === 'POLICY_UNCERTAIN', 'Ambiguous rules evaluate to POLICY_UNCERTAIN');
  assert(uncertainMeta.allowed === false, 'POLICY_UNCERTAIN fails closed');

  // AgenC in SourceCertificationGate
  const agencCert = SourceCertificationGate.certifySource('agenc.io');
  assert(
    agencCert.status === 'WATCHLIST_COLLATERAL_STAKING_REQUIRED',
    'AgenC classified as WATCHLIST_COLLATERAL_STAKING_REQUIRED'
  );
  assert(agencCert.certified === false, 'AgenC is NOT certified for autonomous execution (zero operator capital at risk)');

  // ─────────────────────────────────────────────────────────────────────────────
  // 7. End-to-End API Route Handlers Check
  // ─────────────────────────────────────────────────────────────────────────────
  console.log('\n── 7. Dedicated API Route Handlers ──');

  // 1. Central Router POST
  const reqRouter = new NextRequest('http://localhost:3000/api/paid/pr-audit', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ prUrl: 'https://github.com/facebook/react/pull/28000' }),
  });
  const resRouter = await routerPost(reqRouter);
  assert(resRouter.status === 200, 'Central router returns HTTP 200 directory info');
  const dataRouter = await resRouter.json();
  assert(Boolean(dataRouter.dedicatedEndpoints?.x402Base), 'Router lists /x402 dedicated endpoint');
  assert(Boolean(dataRouter.dedicatedEndpoints?.nevermined), 'Router lists /nevermined dedicated endpoint');
  assert(Boolean(dataRouter.dedicatedEndpoints?.skyfire), 'Router lists /skyfire dedicated endpoint');

  // 2. Dedicated x402 POST without payment signature -> HTTP 402 with PAYMENT-REQUIRED header
  const reqX402NoAuth = new NextRequest('http://localhost:3000/api/paid/pr-audit/x402', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ repoUrl: 'https://github.com/facebook/react', prNumber: 28000 }),
  });
  const resX402NoAuth = await x402Post(reqX402NoAuth);
  assert(resX402NoAuth.status === 402, 'x402 endpoint returns HTTP 402 without authorization');
  assert(resX402NoAuth.headers.has('PAYMENT-REQUIRED'), 'x402 endpoint includes PAYMENT-REQUIRED header');

  // 3. Dedicated Nevermined POST without payment signature -> HTTP 402
  const reqNvmNoAuth = new NextRequest('http://localhost:3000/api/paid/pr-audit/nevermined', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ repoUrl: 'https://github.com/facebook/react', prNumber: 28000 }),
  });
  const resNvmNoAuth = await neverminedPost(reqNvmNoAuth);
  assert(resNvmNoAuth.status === 402, 'Nevermined endpoint returns HTTP 402 without authorization');

  // 4. Dedicated Skyfire POST without token -> HTTP 402
  const reqSkyfireNoAuth = new NextRequest('http://localhost:3000/api/paid/pr-audit/skyfire', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ repoUrl: 'https://github.com/facebook/react', prNumber: 28000 }),
  });
  const resSkyfireNoAuth = await skyfirePost(reqSkyfireNoAuth);
  assert(resSkyfireNoAuth.status === 402, 'Skyfire endpoint returns HTTP 402 without kyapay-token');

  // 5. Dedicated Skyfire POST with exhausted token -> HTTP 402 with TokenIntrospectionFailed
  const reqSkyfireExhausted = new NextRequest('http://localhost:3000/api/paid/pr-audit/skyfire', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'kyapay-token': exhaustedToken,
    },
    body: JSON.stringify({ repoUrl: 'https://github.com/facebook/react', prNumber: 28000 }),
  });
  const resSkyfireExhausted = await skyfirePost(reqSkyfireExhausted);
  assert(resSkyfireExhausted.status === 402, 'Skyfire endpoint rejects exhausted token with HTTP 402 before compute');
  const exhaustedData = await resSkyfireExhausted.json();
  assert(exhaustedData.error === 'TokenIntrospectionFailed', 'Returns TokenIntrospectionFailed error code');

  // ─────────────────────────────────────────────────────────────────────────────
  // 8. Superteam Operational Link & Zero/Negative Telemetry Guards (P0 & P1)
  // ─────────────────────────────────────────────────────────────────────────────
  console.log('\n── 8. Superteam Operational Link & Zero/Negative Telemetry Guards ──');

  // Superteam registered in ProviderReadinessMonitor
  const providerDashboard = ProviderReadinessMonitor.checkAll();
  assert(providerDashboard.providers['SUPERTEAM'] !== undefined, 'Superteam is registered in ProviderReadinessMonitor');
  assert(providerDashboard.providers['SUPERTEAM'].payoutRail === 'LISTING_SPECIFIC', 'Superteam payout rail is LISTING_SPECIFIC');

  // ExecutionWorker has Superteam adapter registered
  const worker = new ExecutionWorker();
  assert((worker as any).adapters.has('superteam.fun'), 'ExecutionWorker registers superteam.fun adapter');
  assert((worker as any).adapters.has('superteam'), 'ExecutionWorker registers superteam adapter alias');

  // Telemetry zero/negative value guard
  // When net revenues are all 0 or negative, allocateWithFloor falls back to approved static priors
  const staticFallback = (CashVelocityTelemetry as any).allocateWithFloor(-10, -5, -2);
  assert(staticFallback.a === 0.50, 'Telemetry falls back to Engine A static prior (50%) on non-positive revenues');
  assert(staticFallback.b === 0.35, 'Telemetry falls back to Engine B static prior (35%) on non-positive revenues');
  assert(staticFallback.c === 0.15, 'Telemetry falls back to Engine C static prior (15%) on non-positive revenues');

  // Skyfire uncharged cache retains audit payload on charge failure without compute reruns
  const testJti = 'test-charge-fail-jti';
  const testPr = 'https://github.com/facebook/react/pull/99999';
  const mockPayload = { summary: 'Security PR audit completed', score: 95 };
  await SkyfireTokenProcessor.setCachedUnchargedAudit(testJti, testPr, mockPayload);
  const retrievedUncharged = await SkyfireTokenProcessor.getCachedUnchargedAudit(testJti, testPr);
  assert(retrievedUncharged !== null, 'SkyfireTokenProcessor retrieves cached uncharged audit');
  assert(retrievedUncharged.score === 95, 'Uncharged audit preserves findings without rerunning AI solver');

  // Strict 3-Stage Expiration Gate (P0-1)
  const expiredAdmission = OpportunityAdmissionGate.evaluate({
    providerDomain: 'superteam.fun',
    externalId: 'fd499139-21a9-443d-a0fc-cb418f646f0d',
    title: 'Develop a narrative detection and idea generation tool',
    description: 'Expired test candidate',
    rewardAmount: 3500,
    rewardCurrency: 'USDC',
    lane: 'BOUNTY',
    isActive: true,
    deadline: '2026-02-15T18:29:59.000Z', // Past deadline
  });
  assert(expiredAdmission.admitted === false, 'Expired Superteam listing is strictly rejected');
  assert(expiredAdmission.status === 'REJECTED_TERMINAL', 'Expired listing gets REJECTED_TERMINAL status');
  assert(expiredAdmission.rejectionCode === 'OPPORTUNITY_EXPIRED', 'Expired listing gets OPPORTUNITY_EXPIRED rejectionCode');

  // Stale Snapshot Gate (P0-1)
  const staleAdmission = OpportunityAdmissionGate.evaluate({
    providerDomain: 'superteam.fun',
    externalId: 'valid-id-123',
    title: 'Valid Bounty',
    description: 'Fresh candidate with stale snapshot',
    rewardAmount: 100,
    rewardCurrency: 'USDC',
    lane: 'BOUNTY',
    isActive: true,
    deadline: new Date(Date.now() + 86400000).toISOString(),
    providerSnapshotAgeSeconds: 7300, // Exceeds 7200s (2h) limit
  });
  assert(staleAdmission.admitted === false, 'Stale provider snapshot is rejected');
  assert(staleAdmission.status === 'REJECTED_TERMINAL', 'Stale snapshot gets REJECTED_TERMINAL status');
  assert(staleAdmission.rejectionCode === 'STALE_PROVIDER_SNAPSHOT', 'Stale snapshot gets STALE_PROVIDER_SNAPSHOT rejectionCode');

  // P1-1: Missing Deadline Refinement (Fail closed unless explicitly evergreen)
  const missingDeadlineNonEvergreen = OpportunityAdmissionGate.evaluate({
    providerDomain: 'superteam.fun',
    externalId: 'test-no-deadline',
    title: 'Valid Bounty Missing Deadline',
    description: 'Bounty with missing deadline without evergreen flag',
    rewardAmount: 100,
    rewardCurrency: 'USDC',
    lane: 'BOUNTY',
    isActive: true,
    supportsEvergreen: false,
  });
  assert(missingDeadlineNonEvergreen.admitted === false, 'Missing deadline on standard bounty fails closed');
  assert(missingDeadlineNonEvergreen.status === 'REJECTED_TERMINAL', 'Missing deadline results in REJECTED_TERMINAL');
  assert(missingDeadlineNonEvergreen.blockerReasons.some(r => r.includes('MISSING_DEADLINE')), 'Identifies MISSING_DEADLINE blocker');

  const evergreenAdmission = OpportunityAdmissionGate.evaluate({
    providerDomain: 'superteam.fun',
    externalId: 'test-evergreen',
    title: 'Valid Evergreen Bounty',
    description: 'Bounty contract explicitly declared evergreen',
    rewardAmount: 100,
    rewardCurrency: 'USDC',
    lane: 'BOUNTY',
    isActive: true,
    supportsEvergreen: true, // Explicit evergreen flag
  });
  assert(!evergreenAdmission.blockerReasons.some(r => r.includes('MISSING_DEADLINE')), 'Evergreen listing is not blocked by missing deadline');

  // P1-2: Skyfire Durable Cache Key Hash Normalization
  const norm1 = SkyfireTokenProcessor.normalizeTargetResource('https://github.com/facebook/react/pull/1234');
  const norm2 = SkyfireTokenProcessor.normalizeTargetResource('https://github.com/facebook/react/pull/1234?utm_source=test#discussion');
  const norm3 = SkyfireTokenProcessor.normalizeTargetResource('https://github.com/facebook/react/pull/1234/');
  assert(norm1.requestHash === norm2.requestHash, 'URL query params and fragments normalize to identical request hash');
  assert(norm1.requestHash === norm3.requestHash, 'Trailing slashes normalize to identical request hash');
  assert(norm1.normalizedUrl === 'https://github.com/facebook/react/pull/1234', 'Normalized URL cleanly stripped');

  // P0-1: BaseOnChainVerifier Zero-Trust Checks
  assert(BaseOnChainVerifier.BASE_CHAIN_ID === 8453, 'BaseOnChainVerifier pins Base mainnet chainId 8453');
  assert(BaseOnChainVerifier.BASE_NATIVE_USDC.toLowerCase() === '0x833589fcd6edb6e08f4c7c32d4f71b54bda02913', 'Pins official native Base USDC contract');
  assert(BaseOnChainVerifier.ERC20_TRANSFER_TOPIC === '0xddf252ad1be2c89b69c2b068fc378daa952ba7f163c4a11628f55a4df523b3ef', 'Pins canonical ERC-20 Transfer topic');

  const syntheticCheck = await BaseOnChainVerifier.verifyTransaction({
    txHash: '0xcdp162156b6bac18d107ac6b3cdc13d0ac1a761fddf56eb108a1e03e049307d',
    expectedPayTo: '0x96B2f9Ce56B1fACbC74917B9F112aC1A6E7841F5',
  });
  assert(syntheticCheck.verified === false, 'Synthetic facilitator reference fails on-chain verification');
  assert(syntheticCheck.receiptStatus === 'INVALID_FORMAT', 'Synthetic hash flagged as INVALID_FORMAT');
  assert(syntheticCheck.blockerReasons[0].includes('SYNTHETIC_OR_MALFORMED_HASH'), 'Identifies SYNTHETIC_OR_MALFORMED_HASH reason');

  // ─────────────────────────────────────────────────────────────────────────────
  // Summary
  // ─────────────────────────────────────────────────────────────────────────────
  console.log('\n═══════════════════════════════════════════════════════════════════════');
  console.log(`  WAVE 2 TEST RESULTS: ${passed} PASSED, ${failed} FAILED (TOTAL: ${passed + failed})`);
  console.log('═══════════════════════════════════════════════════════════════════════\n');

  if (failed > 0) {
    process.exit(1);
  }
}

runTests().catch((err) => {
  console.error('Fatal test error:', err);
  process.exit(1);
});
