/**
 * Algora Live Production Canary (P0-1, P0-2, P0-3, P0-5)
 * System: Autonomous Revenue Operating System
 *
 * Verifies Algora end-to-end:
 * 1. Written authorization validation (rejecting documentation URLs).
 * 2. Official API transport certification at runtime (zero web scraping).
 * 3. Stripe Connect payout readiness.
 * 4. Candidate discovery via official Algora TRPC API.
 * 5. Claim protocol readiness (/attempt + /claim).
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
import { AlgoraTransportCertification } from '../src/lib/engine/algora-transport-certification';
import { AlgoraFundedIssueAdapter } from '../src/lib/adapters/algora';

export async function runAlgoraCanary() {
  console.log('═══════════════════════════════════════════════════════════════════════');
  console.log('  HUNTER ALGORA PRODUCTION CANARY & TRANSPORT VALIDATOR');
  console.log('═══════════════════════════════════════════════════════════════════════\n');

  // Step 1: Authorization Gate (P0-1)
  console.log('[Step 1] Verifying Algora Written Provider Authorization (P0-1)...');
  const sourceCert = SourceCertificationGate.certifySource('algora.io');
  const rawRef = process.env.ALGORA_DOCUMENTED_PERMISSION_REF || '';
  const rawAuth = process.env.ALGORA_AUTOMATION_AUTHORIZATION || '';

  const isDocUrl = rawRef.includes('docs.algora.io') || rawRef.includes('algora.io/docs');
  console.log(`  - Raw Permission Ref Configured  : ${rawRef || '(none)'}`);
  console.log(`  - Documentation URL Detected     : ${isDocUrl ? 'YES (Rejected per P0-1)' : 'NO'}`);
  console.log(`  - Typed Authorization Configured : ${rawAuth ? 'YES' : 'NO'}`);
  console.log(`  - Automation Permitted           : ${sourceCert.checklist.automationPermitted ? 'YES' : 'NO'}`);
  console.log(`  - Source Certification Status    : ${sourceCert.status}`);
  if (sourceCert.blockerReasons.length > 0) {
    console.log(`  - Blockers                       : ${sourceCert.blockerReasons.join('; ')}`);
  }

  // Step 2: Runtime Official API Transport Certification (P0-2, P0-3)
  console.log('\n[Step 2] Testing Official Algora API Transport Reachability (P0-2, P0-3)...');
  const transport = await AlgoraTransportCertification.certifyTransport(['tscircuit', 'daytonaio', 'comet-ml']);
  console.log(`  - Transport Reachable   : ${transport.reachable ? 'YES' : 'NO'}`);
  console.log(`  - Schema Valid          : ${transport.schemaValid ? 'YES' : 'NO'}`);
  console.log(`  - Query Succeeded       : ${transport.querySucceeded ? 'YES' : 'NO'}`);
  console.log(`  - Transport Type        : ${transport.transportType}`);
  console.log(`  ► ALGORA_API_TRANSPORT_READY = ${transport.transportReady ? 'TRUE' : 'FALSE'}`);

  // Step 3: Payout Rail Readiness (Stripe Connect)
  console.log('\n[Step 3] Verifying Stripe Connect Payout Readiness...');
  const payoutCheck = PayoutRailGate.checkReceivable('algora.io');
  console.log(`  - Payout Rail Configured : ${payoutCheck.configuredRail}`);
  console.log(`  - Account Linked         : ${payoutCheck.accountLinked ? 'YES' : 'NO'}`);
  console.log(`  - Onboarding Complete    : ${payoutCheck.onboardingComplete ? 'YES' : 'NO'}`);
  console.log(`  ► ALGORA_PAYOUT_READY    = ${payoutCheck.receivable ? 'TRUE' : 'FALSE'}`);

  // Step 4: Claim Protocol Readiness (/attempt + /claim)
  console.log('\n[Step 4] Checking Algora Claim Protocol Readiness...');
  const claimCheck = ClaimProtocolGate.checkClaimProtocol('algora.io');
  console.log(`  - Claim Method           : ${claimCheck.claimMethod}`);
  console.log(`  - Needs Attempt Prior    : ${claimCheck.needsAttemptBeforeSolving ? 'YES' : 'NO'}`);
  console.log(`  - Needs Claim in PR      : ${claimCheck.needsClaimInPR ? 'YES' : 'NO'}`);
  console.log(`  - Claim Executable       : ${claimCheck.claimExecutable ? 'YES' : 'NO'}`);
  if (claimCheck.blockerReason) {
    console.log(`  - Blocker Reason         : ${claimCheck.blockerReason}`);
  }

  // Step 5: Official API Candidate Discovery
  console.log('\n[Step 5] Running Official Algora Candidate Discovery...');
  let liveCandidatesCount = 0;
  if (transport.transportReady) {
    const adapter = new AlgoraFundedIssueAdapter();
    const candidates = await adapter.discoverCandidates();
    liveCandidatesCount = candidates.length;
    console.log(`  ✓ Discovered ${candidates.length} candidate(s) via official API`);
  } else {
    console.log('  ⚠ Skipping candidate query: Transport not certified');
  }

  const isFullyOperational = sourceCert.certified && transport.transportReady && payoutCheck.receivable && claimCheck.claimExecutable;

  console.log('\n  ► ALGORA SYSTEM SCORECARD:');
  console.log(`    • TECHNICAL_READY       : ${transport.transportReady ? 'PASS' : 'FAIL'}`);
  console.log(`    • ACCOUNT_READY         : ${payoutCheck.accountLinked ? 'PASS' : 'FAIL'}`);
  console.log(`    • PROVIDER_AUTHORIZED   : ${sourceCert.checklist.automationPermitted ? 'PASS' : 'POLICY_BLOCKED'}`);
  console.log(`    • PAYOUT_READY          : ${payoutCheck.receivable ? 'PASS' : 'FAIL'}`);
  console.log(`    • CURRENT_SUPPLY        : ${liveCandidatesCount} opportunities`);
  console.log(`    • AUTONOMOUS_EXECUTION  : ${isFullyOperational ? 'ACTIVE' : 'BLOCKED_PENDING_CONSENT'}`);
  console.log('═══════════════════════════════════════════════════════════════════════\n');

  return {
    sourceCert,
    transport,
    payoutCheck,
    claimCheck,
    liveCandidatesCount,
    isFullyOperational,
  };
}

if (require.main === module) {
  runAlgoraCanary()
    .then(() => process.exit(0))
    .catch((err) => {
      console.error('Algora canary error:', err.message);
      process.exit(1);
    });
}
