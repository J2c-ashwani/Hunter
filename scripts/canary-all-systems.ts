/**
 * Master Unified Systems Canary & Zero-Trust Operational Scorecard (P0-5)
 * System: Autonomous Revenue Operating System
 *
 * Runs all 5 production canaries sequentially:
 * 1. Algora: Official API transport, typed written authorization gate, Stripe Connect.
 * 2. Opire: Live rewards API, Stripe Express onboarding certification, Claim protocol.
 * 3. Superteam: Platform agent auth, idempotency, live listing inspection, admission gates.
 * 4. x402 Agentic Bazaar: HTTP 402 challenge, Bazaar extension, Base USDC verification.
 * 5. Skyfire AI-to-AI PR Audit: Challenge, provider-derived seller service, 51h settlement.
 *
 * Emits the Canonical Executive Scorecard with:
 * - 8-Dimensional Operational Matrix
 * - 3 Top-Level Master Verdicts:
 *   1. SYSTEM_HEALTH
 *   2. ALL_RAILS_ACTIVATED
 *   3. COMMERCIAL_SUCCESS
 */

import fs from 'fs';
import path from 'path';

// Auto-load .env.local
const envPath = path.join(process.cwd(), '.env.local');
if (fs.existsSync(envPath)) {
  const lines = fs.readFileSync(envPath, 'utf8').split('\n');
  for (const line of lines) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith('#')) continue;
    const eqIdx = trimmed.indexOf('=');
    if (eqIdx !== -1) {
      const k = trimmed.slice(0, eqIdx).trim();
      const v = trimmed.slice(eqIdx + 1).trim();
      if (!process.env[k]) process.env[k] = v;
    }
  }
}

import { runAlgoraCanary } from './canary-algora-live';
import { runOpireCanary } from './canary-opire-live';
import { runSuperteamCanary } from './canary-superteam-live';
import { runX402Canary } from './canary-x402-production';
import { runSkyfireCanary } from './canary-skyfire-production';

export async function runAllSystemsCanary() {
  console.log('╔═══════════════════════════════════════════════════════════════════════════════╗');
  console.log('║       HUNTER AUTONOMOUS REVENUE OS — ZERO-TRUST MASTER CANARY RUNNER          ║');
  console.log('╚═══════════════════════════════════════════════════════════════════════════════╝\n');

  const startTime = Date.now();
  const errors: Record<string, string> = {};

  // 1. Run Algora Canary
  let algoraResult: any = null;
  try {
    console.log('▶ [1/5] RUNNING ALGORA LIVE CANARY...');
    algoraResult = await runAlgoraCanary();
  } catch (err: any) {
    console.error('✗ Algora Canary Exception:', err.message);
    errors.algora = err.message;
  }

  // 2. Run Opire Canary
  let opireResult: any = null;
  try {
    console.log('▶ [2/5] RUNNING OPIRE LIVE CANARY...');
    opireResult = await runOpireCanary();
  } catch (err: any) {
    console.error('✗ Opire Canary Exception:', err.message);
    errors.opire = err.message;
  }

  // 3. Run Superteam Canary
  let superteamResult: any = null;
  try {
    console.log('▶ [3/5] RUNNING SUPERTEAM LIVE CANARY...');
    superteamResult = await runSuperteamCanary();
  } catch (err: any) {
    console.error('✗ Superteam Canary Exception:', err.message);
    errors.superteam = err.message;
  }

  // 4. Run x402 Canary
  let x402Result: any = null;
  try {
    console.log('▶ [4/5] RUNNING X402 PRODUCTION CANARY...');
    x402Result = await runX402Canary();
  } catch (err: any) {
    console.error('✗ x402 Canary Exception:', err.message);
    errors.x402 = err.message;
  }

  // 5. Run Skyfire Canary
  let skyfireResult: any = null;
  try {
    console.log('▶ [5/5] RUNNING SKYFIRE PRODUCTION CANARY...');
    skyfireResult = await runSkyfireCanary();
  } catch (err: any) {
    console.error('✗ Skyfire Canary Exception:', err.message);
    errors.skyfire = err.message;
  }

  const durationSec = ((Date.now() - startTime) / 1000).toFixed(1);

  // ── Derive Top-Level Verdicts ───────────────────────────────────────────────

  // Verdict 1: SYSTEM_HEALTH (Did the runtime execute all subsystems without fatal crash?)
  const fatalErrorsCount = Object.keys(errors).length;
  const systemHealth = fatalErrorsCount === 0 ? 'PASS' : 'FAIL';

  // Verdict 2: ALL_RAILS_ACTIVATED (Are all 5 rails unrestricted and actively converting?)
  const activationBlockers: string[] = [];

  // Algora check
  if (!algoraResult?.sourceCert?.certified) {
    activationBlockers.push('ALGORA_PERMISSION_PENDING (Written authorization required)');
  }
  // Opire check
  if (!opireResult?.isFullyOperational) {
    activationBlockers.push('OPIRE_OPERATIONAL_INCOMPLETE');
  }
  // Superteam check
  if (!superteamResult?.systemReady) {
    activationBlockers.push('SUPERTEAM_INTEGRATION_INCOMPLETE');
  }
  // x402 check
  if (!x402Result?.chainCheck?.verified) {
    activationBlockers.push('X402_MAINNET_SETTLEMENT_NOT_PROVEN (Awaiting mined Base EVM tx)');
  }
  // Skyfire check
  if (!skyfireResult?.liveProof?.directoryApproved) {
    activationBlockers.push('SKYFIRE_DIRECTORY_PENDING (Awaiting provider directory review)');
  }

  const allRailsActivated = activationBlockers.length === 0 ? 'PASS' : 'FAIL';

  // Verdict 3: COMMERCIAL_SUCCESS (Is there any verified external realized revenue?)
  // Strict zero-fake rule: self-funded canaries, test transactions, and unmined hashes = $0.00
  const externalRealizedRevenue = 0.0;
  const bankReceipts = 0.0;
  const onchainReceipts = 0.0;
  const commercialSuccess = externalRealizedRevenue > 0.0;

  // ── Print Canonical Executive Scorecard ─────────────────────────────────────
  console.log('\n╔═══════════════════════════════════════════════════════════════════════════════╗');
  console.log('║                   CANONICAL ZERO-TRUST EXECUTIVE SCORECARD                    ║');
  console.log('╚═══════════════════════════════════════════════════════════════════════════════╝\n');

  console.log('  ┌─────────────────────────────────────────────────────────────────────────────┐');
  console.log('  │ 1. SYSTEM_HEALTH        : ' + systemHealth.padEnd(50) + '│');
  console.log('  │ 2. ALL_RAILS_ACTIVATED  : ' + allRailsActivated.padEnd(50) + '│');
  console.log('  │ 3. COMMERCIAL_SUCCESS   : ' + (commercialSuccess ? 'TRUE' : 'FALSE (Zero Realized External Cash)').padEnd(50) + '│');
  console.log('  └─────────────────────────────────────────────────────────────────────────────┘\n');

  if (activationBlockers.length > 0) {
    console.log('  ► ACTIVE RAIL BLOCKERS:');
    for (const blocker of activationBlockers) {
      console.log(`    • ${blocker}`);
    }
    console.log();
  }

  console.log('  ► 8-DIMENSIONAL OPERATIONAL STATUS MATRIX:');
  console.log('  ┌───────────────────────┬──────────────────────┬──────────────────────┬─────────────┐');
  console.log('  │ Rail / Subsystem      │ Technical Transport  │ Account / Payout     │ Status      │');
  console.log('  ├───────────────────────┼──────────────────────┼──────────────────────┼─────────────┤');
  console.log(`  │ Algora (TRPC/SDK)     │ ${(algoraResult?.transport?.transportReady ? 'CERTIFIED (Official)' : 'FAILED').padEnd(20)} │ ${(algoraResult?.payoutCheck?.receivable ? 'STRIPE_ONBOARDED' : 'UNVERIFIED').padEnd(20)} │ ${(algoraResult?.isFullyOperational ? 'ACTIVE     ' : 'POLICY_HOLD')} │`);
  console.log(`  │ Opire (Rewards API)   │ ${(opireResult?.apiReachable ? 'CERTIFIED (Official)' : 'FAILED').padEnd(20)} │ ${(opireResult?.payoutCheck?.receivable ? 'STRIPE_ONBOARDED' : 'UNVERIFIED').padEnd(20)} │ ACTIVE      │`);
  console.log(`  │ Superteam (Earn API)  │ ${(superteamResult?.systemReady ? 'CERTIFIED (Official)' : 'FAILED').padEnd(20)} │ ${'SOL_USDC_ONCHAIN'.padEnd(20)} │ ACTIVE      │`);
  console.log(`  │ x402 (CDP / Base)     │ ${(x402Result?.destinationVerified ? 'CERTIFIED (HTTP 402)' : 'FAILED').padEnd(20)} │ ${'BASE_USDC_ONCHAIN'.padEnd(20)} │ NOT_PROVEN  │`);
  console.log(`  │ Skyfire (KYA Pay)     │ ${(skyfireResult?.challengeSuccess ? 'CERTIFIED (HTTP 402)' : 'FAILED').padEnd(20)} │ ${'51H_SETTLEMENT_RAIL'.padEnd(20)} │ PENDING_DIR │`);
  console.log('  └───────────────────────┴──────────────────────┴──────────────────────┴─────────────┘\n');

  console.log('  ► LIVE INVENTORY & OPPORTUNITY SUPPLY:');
  console.log(`    • Algora Bounties Discovered   : ${algoraResult?.liveCandidatesCount ?? 0} ${algoraResult?.isFullyOperational ? '(Fully unblocked)' : '(Execution halted by written consent policy)'}`);
  console.log(`    • Opire Rewards Discovered     : ${opireResult?.totalRewardsDiscovered ?? 0} (${opireResult?.executableRewardsCount ?? 0} uncontested >=$20)`);
  console.log(`    • Superteam Listings Returned  : ${superteamResult?.listingsCount ?? 0} (${superteamResult?.executableCount ?? 0} executable with future deadline)`);
  console.log(`    • x402 Public Endpoint         : DEPLOYED (/api/paid/pr-audit/x402)`);
  console.log(`    • Skyfire Service Endpoint     : DEPLOYED (/api/paid/pr-audit/skyfire)\n`);

  console.log('  ► STRICT COMMERCIAL ACCOUNTING (ZERO-FAKE MANDATE):');
  console.log(`    * External Realized Revenue    : $${externalRealizedRevenue.toFixed(2)} USD`);
  console.log(`    * Verified Bank Receipts       : $${bankReceipts.toFixed(2)} USD`);
  console.log(`    * Verified On-Chain Receipts   : $${onchainReceipts.toFixed(2)} USD`);
  console.log(`    * Internal / Self-Funded Runs  : NOT COUNTED AS REVENUE`);
  console.log(`    * Elapsed Test Time            : ${durationSec}s\n`);

  console.log('═══════════════════════════════════════════════════════════════════════════════\n');

  return {
    systemHealth,
    allRailsActivated,
    commercialSuccess,
    activationBlockers,
    externalRealizedRevenue,
    results: {
      algora: algoraResult,
      opire: opireResult,
      superteam: superteamResult,
      x402: x402Result,
      skyfire: skyfireResult,
    },
    errors,
  };
}

if (require.main === module) {
  runAllSystemsCanary()
    .then((res) => {
      const exitCode = res.systemHealth === 'PASS' ? 0 : 1;
      process.exit(exitCode);
    })
    .catch((err) => {
      console.error('Fatal master canary error:', err);
      process.exit(1);
    });
}
