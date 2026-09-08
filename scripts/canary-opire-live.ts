/**
 * Opire Live Production Canary & Provider Integration Validator (P0-5)
 * System: Autonomous Revenue Operating System
 *
 * Verifies Opire end-to-end:
 * 1. Stripe Connect payout readiness & onboarding certification (Stripe Express, PAN verified for India).
 * 2. Source certification gate compliance (automation allowed, official protocol available).
 * 3. Claim protocol readiness (/claim in PR body/comment).
 * 4. Official API reachability and schema validation (https://api.opire.dev/rewards).
 * 5. Live opportunity discovery, reward parsing, and competitive friction analysis.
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

import { SourceCertificationGate } from '../src/lib/engine/source-certification-gate';
import { ClaimProtocolGate } from '../src/lib/engine/claim-protocol-gate';
import { PayoutRailGate } from '../src/lib/engine/payout-rail-gate';
import { PayoutCertificationRegistry } from '../src/lib/engine/payout-certification-registry';
import { SafeHttpClient } from '../src/lib/engine/http-client';

export interface OpireCanaryResult {
  sourceCert: ReturnType<typeof SourceCertificationGate.certifySource>;
  payoutCheck: ReturnType<typeof PayoutRailGate.checkReceivable>;
  claimCheck: ReturnType<typeof ClaimProtocolGate.checkClaimProtocol>;
  apiReachable: boolean;
  totalRewardsDiscovered: number;
  executableRewardsCount: number;
  isFullyOperational: boolean;
}

export async function runOpireCanary(): Promise<OpireCanaryResult> {
  console.log('═══════════════════════════════════════════════════════════════════════');
  console.log('  HUNTER OPIRE PRODUCTION CANARY & REWARDS API VALIDATOR');
  console.log('═══════════════════════════════════════════════════════════════════════\n');

  // Step 1: Payout Rail Readiness & Stripe Connect Certification
  console.log('[Step 1] Verifying Opire Stripe Connect Payout Readiness...');
  const accountId = process.env.OPIRE_STRIPE_ACCOUNT_ID || '(none)';
  const isLinked = process.env.OPIRE_ACCOUNT_LINKED === 'true';
  const isExtVerified = process.env.OPIRE_STRIPE_EXTERNALLY_VERIFIED === 'true';
  const evidenceRef = process.env.OPIRE_STRIPE_EVIDENCE_REF || '(none)';

  console.log(`  - Stripe Account ID      : ${accountId}`);
  console.log(`  - Account Linked         : ${isLinked ? 'YES' : 'NO'}`);
  console.log(`  - Externally Verified    : ${isExtVerified ? 'YES' : 'NO'}`);
  console.log(`  - Evidence Ref           : ${evidenceRef}`);

  const registryCheck = PayoutCertificationRegistry.verifyCertification('OPIRE', evidenceRef);
  console.log(`  - Registry Verified      : ${registryCheck.valid ? 'YES' : 'NO'}`);
  if (registryCheck.record) {
    console.log(`  - Onboarded Entity       : ${registryCheck.record.notes}`);
    console.log(`  - Country / KYC          : ${registryCheck.record.country} (Verified)`);
    console.log(`  - Certificate Valid Thru : ${registryCheck.record.validUntil}`);
  }

  const payoutCheck = PayoutRailGate.checkReceivable('opire.dev');
  console.log(`  ► OPIRE_PAYOUT_READY     = ${payoutCheck.receivable ? 'TRUE' : 'FALSE'}`);
  if (payoutCheck.blockerReason) {
    console.log(`    Blocker: ${payoutCheck.blockerReason}`);
  }

  // Step 2: Source Certification Gate
  console.log('\n[Step 2] Checking Opire Source Certification Gate...');
  const sourceCert = SourceCertificationGate.certifySource('opire.dev');
  console.log(`  - Source Status          : ${sourceCert.status}`);
  console.log(`  - Automation Permitted   : ${sourceCert.checklist.automationPermitted ? 'YES' : 'NO'}`);
  console.log(`  - Protocol Available     : ${sourceCert.checklist.officialProtocolAvailable ? 'YES' : 'NO'}`);
  console.log(`  - Operator Eligible      : ${sourceCert.checklist.operatorEligible ? 'YES' : 'NO'}`);
  console.log(`  ► OPIRE_SOURCE_CERTIFIED = ${sourceCert.certified ? 'TRUE' : 'FALSE'}`);
  if (sourceCert.blockerReasons.length > 0) {
    console.log(`    Blockers: ${sourceCert.blockerReasons.join('; ')}`);
  }

  // Step 3: Claim Protocol Readiness (/claim in PR)
  console.log('\n[Step 3] Checking Opire Claim Protocol Readiness...');
  const claimCheck = ClaimProtocolGate.checkClaimProtocol('opire.dev');
  console.log(`  - Claim Method           : ${claimCheck.claimMethod}`);
  console.log(`  - Needs Attempt Prior    : ${claimCheck.needsAttemptBeforeSolving ? 'YES' : 'NO'}`);
  console.log(`  - Needs Claim in PR      : ${claimCheck.needsClaimInPR ? 'YES' : 'NO'}`);
  console.log(`  - Provider Account Exists: ${claimCheck.providerAccountExists ? 'YES' : 'NO'}`);
  console.log(`  ► OPIRE_CLAIM_EXECUTABLE = ${claimCheck.claimExecutable ? 'TRUE' : 'FALSE'}`);
  if (claimCheck.blockerReason) {
    console.log(`    Blocker: ${claimCheck.blockerReason}`);
  }

  // Step 4: Live Official API Transport Reachability
  console.log('\n[Step 4] Querying Official Opire Rewards API (https://api.opire.dev/rewards)...');
  let apiReachable = false;
  let totalRewards = 0;
  let executableCount = 0;

  try {
    const res = await SafeHttpClient.safeFetch('https://api.opire.dev/rewards', {
      timeoutMs: 10000,
      headers: {
        'User-Agent': 'ResilientPasteur-OpireCanary/1.0',
        Accept: 'application/json',
      },
    });

    if (res.ok && res.text) {
      apiReachable = true;
      const data = JSON.parse(res.text);
      const items = Array.isArray(data) ? data : (data.data || data.bounties || []);
      totalRewards = items.length;
      console.log(`  ✓ Official API reachable: ${totalRewards} open reward(s) returned`);

      for (const item of items) {
        let amount = 0;
        if (item.pendingPrice && typeof item.pendingPrice.value === 'number') {
          amount = item.pendingPrice.value / 100;
        } else {
          amount = parseFloat(item.amount || item.price || '0');
        }

        const competing = Number(item.competing_prs || (item.claimerUsers?.length || 0));
        // Executable criteria: reward >= $20, 0 competing claimers
        if (amount >= 20 && competing === 0) {
          executableCount++;
        }
      }

      console.log(`  ✓ High-value ($20+) uncontested rewards: ${executableCount}`);
      if (items.length > 0) {
        const top = items[0];
        const val = top.pendingPrice?.value ? top.pendingPrice.value / 100 : (top.amount || 0);
        console.log(`    Sample: "${(top.title || '').slice(0, 50)}" | $${val} | URL: ${top.url || top.issue_url}`);
      }
    } else {
      console.log(`  ⚠ Opire API returned status ${res.status}: ${res.text.slice(0, 100)}`);
    }
  } catch (err: any) {
    console.log(`  ✗ Opire API fetch error: ${err.message}`);
  }

  const isFullyOperational = sourceCert.certified && payoutCheck.receivable && claimCheck.claimExecutable && apiReachable;

  console.log('\n  ► OPIRE SYSTEM SCORECARD:');
  console.log(`    • TECHNICAL_READY       : ${apiReachable ? 'PASS' : 'FAIL'}`);
  console.log(`    • ACCOUNT_READY         : ${payoutCheck.accountLinked ? 'PASS' : 'FAIL'}`);
  console.log(`    • PROVIDER_AUTHORIZED   : ${sourceCert.checklist.automationPermitted ? 'PASS' : 'POLICY_BLOCKED'}`);
  console.log(`    • PAYOUT_READY          : ${payoutCheck.receivable ? 'PASS' : 'FAIL'}`);
  console.log(`    • CURRENT_SUPPLY        : ${totalRewards} active reward(s) (${executableCount} uncontested >=$20)`);
  console.log(`    • AUTONOMOUS_EXECUTION  : ${isFullyOperational ? 'ACTIVE' : 'BLOCKED'}`);
  console.log('═══════════════════════════════════════════════════════════════════════\n');

  return {
    sourceCert,
    payoutCheck,
    claimCheck,
    apiReachable,
    totalRewardsDiscovered: totalRewards,
    executableRewardsCount: executableCount,
    isFullyOperational,
  };
}

if (require.main === module) {
  runOpireCanary()
    .then(() => process.exit(0))
    .catch((err) => {
      console.error('Opire canary error:', err.message);
      process.exit(1);
    });
}
