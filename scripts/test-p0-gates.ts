/**
 * Comprehensive Verification Suite for 6 CEO Mandatory P0 Changes
 */

import { EpicSubtaskResolver } from '../src/lib/engine/epic-subtask-resolver';
import { AcceptanceCriteriaGate } from '../src/lib/engine/acceptance-criteria-gate';
import { PreSolveGate } from '../src/lib/engine/pre-solve-gate';
import { ProviderReadinessMonitor } from '../src/lib/engine/provider-readiness-monitor';
import { ClaimProtocolGate } from '../src/lib/engine/claim-protocol-gate';

async function runTests() {
  console.log('================================================================');
  console.log('  CEO MANDATORY P0 GATES VERIFICATION SUITE');
  console.log('================================================================\n');

  let passes = 0;
  let failures = 0;

  function assert(condition: boolean, testName: string) {
    if (condition) {
      console.log(`  ✓ PASS: ${testName}`);
      passes++;
    } else {
      console.error(`  ✗ FAIL: ${testName}`);
      failures++;
    }
  }

  // ────────────────────────────────────────────────────────────────
  // Test 1: Epic & Subtask Resolver + Hard PAYMENT_SCOPE_CONFIRMED Gate
  // ────────────────────────────────────────────────────────────────
  console.log('--- Test Group 1: EpicSubtaskResolver ---');
  const epicBody = `
Goal: Ship native Android + iOS apps for BAWES Universe.
Current status
✅ In progress PR #9 — Capacitor scaffold
🔴 Ready to start now (no dependencies)
#3 — PWA manifest + Universe branding ( play/public/ )
admin#6 — Orbit auth deep-link
#10 — CI/CD pipeline audit + docs
  `;

  const epicRes = EpicSubtaskResolver.resolve({
    issueNumber: 1,
    issueTitle: '📱 Epic: BAWES Universe Mobile App (Android + iOS)',
    issueBody: epicBody,
    bountyAmount: 150,
    intendedTargetScope: '#3 play/public/manifest.webmanifest',
  });

  assert(epicRes.isEpic === true, 'Correctly identifies issue as an Epic');
  assert(epicRes.subtasks.length >= 3, `Extracted ${epicRes.subtasks.length} child subtasks`);
  assert(epicRes.targetedSubtask?.subtaskNumber === 3, 'Identified targeted subtask #3');
  assert(epicRes.paymentScope === 'EPIC-ANCHORED / SUBTASK ALLOCATION UNCONFIRMED', 'Classified payment scope as EPIC-ANCHORED / SUBTASK ALLOCATION UNCONFIRMED');
  assert(epicRes.paymentScopeConfirmed === false, 'Hard gate PAYMENT_SCOPE_CONFIRMED evaluated to FALSE');
  assert(epicRes.blockerReason?.includes('PAYMENT_SCOPE_UNCONFIRMED') === true, 'Blocker reason contains PAYMENT_SCOPE_UNCONFIRMED');

  // Single task without epic
  const singleRes = EpicSubtaskResolver.resolve({
    issueNumber: 42,
    issueTitle: 'Fix button color on login page',
    issueBody: 'The login button is blue but should be green.',
    bountyAmount: 50,
  });
  assert(singleRes.isEpic === false, 'Single issue correctly identified as not an epic');
  assert(singleRes.paymentScopeConfirmed === true, 'Single issue has paymentScopeConfirmed = true');

  // ────────────────────────────────────────────────────────────────
  // Test 2: AcceptanceCriteriaGate — Stage 1 (Pre-Solve Feasibility)
  // ────────────────────────────────────────────────────────────────
  console.log('\n--- Test Group 2: AcceptanceCriteriaGate Stage 1 ---');
  const videoIssue = {
    title: 'Add animated tutorial screen',
    body: 'Create the onboarding tutorial. A walkthrough video / screen recording demo is required for acceptance.',
  };
  const feasVideo = AcceptanceCriteriaGate.extractAndValidateFeasibility(videoIssue);
  assert(feasVideo.feasible === false, 'Rejects issue requiring video demo autonomously');
  assert(feasVideo.nonCodeDeliverablesDetected === true, 'Detected non-code deliverable flag');

  const codeIssue = {
    title: 'Universe PWA branding: manifest + icons in play/public/',
    body: `
Update play/public/manifest.webmanifest.
Add universe-icon-192.png and universe-icon-512.png to play/public/static/.
Verify entry file has <link rel="manifest" href="/manifest.webmanifest">.
No changes outside play/public/ and the HTML entry file.
    `,
  };
  const feasCode = AcceptanceCriteriaGate.extractAndValidateFeasibility(codeIssue);
  assert(feasCode.feasible === true, 'Accepts pure code task with clear file deliverables');
  assert(feasCode.requiredBinaries.length >= 2, `Extracted ${feasCode.requiredBinaries.length} required binary assets`);
  assert(feasCode.requiredStringsInFiles.length >= 1, 'Extracted required HTML link strings');

  // ────────────────────────────────────────────────────────────────
  // Test 3: AcceptanceCriteriaGate — Stage 2 (Post-Solve Verification)
  // ────────────────────────────────────────────────────────────────
  console.log('\n--- Test Group 3: AcceptanceCriteriaGate Stage 2 ---');
  // Evaluate PR #393 failure conditions (missing PNGs, missing manifest link, truncated JSON)
  const postSolveProof = AcceptanceCriteriaGate.verifyPostSolveDeliverables({
    workspaceDir: '/tmp', // dummy workspace
    preSolveFeasibility: feasCode,
    gitDiffText: '- line 1\n- line 2\n- line 3\n- line 4\n- line 5\n- line 6\n- line 7\n- line 8\n- line 9\n- line 10\n- line 11\n- line 12\n- line 13\n- line 14\n- line 15\n- line 16\n- line 17\n- line 18\n- line 19\n- line 20\n- line 21\n+ small line',
    modifiedFiles: ['play/public/static/images/favicons/manifest.json'],
  });
  assert(postSolveProof.passed === false, 'Stage 2 catches incomplete PR #393 deliverables');
  assert(postSolveProof.failedCriteria.some(c => c.includes('universe-icon-192.png')), 'Catches missing universe-icon-192.png');
  assert(postSolveProof.failedCriteria.some(c => c.includes('universe-icon-512.png')), 'Catches missing universe-icon-512.png');
  assert(postSolveProof.failedCriteria.some(c => c.includes('DESTRUCTIVE_TRUNCATION')), 'Catches destructive truncation in manifest.json');

  // ────────────────────────────────────────────────────────────────
  // Test 4: Algora Policy Enforcement
  // ────────────────────────────────────────────────────────────────
  console.log('\n--- Test Group 4: Algora Policy Restoration ---');
  // Test with permission ref unset
  const oldRef = process.env.ALGORA_DOCUMENTED_PERMISSION_REF;
  delete process.env.ALGORA_DOCUMENTED_PERMISSION_REF;
  const algoraCheckNoPerm = ClaimProtocolGate.checkClaimProtocol('algora.io');
  assert(algoraCheckNoPerm.claimExecutable === false, 'Algora blocked when ALGORA_DOCUMENTED_PERMISSION_REF is unset');
  assert(algoraCheckNoPerm.blockerReason?.includes('documented provider permission') === true, 'Blocker explicitly cites documented permission requirement');

  // Restore env if it was set
  if (oldRef) process.env.ALGORA_DOCUMENTED_PERMISSION_REF = oldRef;

  // ────────────────────────────────────────────────────────────────
  // Test 5: ProviderReadinessMonitor
  // ────────────────────────────────────────────────────────────────
  console.log('\n--- Test Group 5: ProviderReadinessMonitor ---');
  const readiness = ProviderReadinessMonitor.checkAll();
  console.log(readiness.summaryText);
  assert(readiness.providers['ALGORA'].status === 'BLOCKED', 'Algora accurately reported as BLOCKED without written permission');
  assert(typeof readiness.totalExecutableProviders === 'number', 'Executable provider count computed');

  // ────────────────────────────────────────────────────────────────
  // Test 6: PreSolveGate Full Evaluation on workadventure-universe#1
  // ────────────────────────────────────────────────────────────────
  console.log('\n--- Test Group 6: PreSolveGate on Epic #1 / Subtask #3 ---');
  const preSolveEval = await PreSolveGate.evaluate({
    id: 'test-opp-01',
    source_url: 'https://github.com/BAWES-Universe/workadventure-universe/issues/1',
    source_domain: 'algora.io',
    reward_amount: 150,
    reward_currency: 'USD',
    payout_method: 'STRIPE_CONNECT',
    estimated_time_seconds: 3600,
    legitimacy_score: 80,
    eligibility_score: 80,
    payout_certainty: 80,
    risk_score: 20,
    funding_class: 'PREFUNDED_VERIFIED',
    description: 'Subtask #3: play/public/manifest.webmanifest',
  });

  assert(preSolveEval.spendAI === false, 'PreSolveGate cleanly BLOCKS AI spend on unconfirmed/competing subtask #3');
  assert(preSolveEval.checklist.paymentScopeConfirmed === false, 'checklist.paymentScopeConfirmed is FALSE');
  assert(preSolveEval.blockers.some(b => b.includes('PAYMENT_SCOPE_UNCONFIRMED')), 'Blockers contain PAYMENT_SCOPE_UNCONFIRMED');
  assert(preSolveEval.authoritativeAmount === 150, 'Authoritative amount ($150) preserved without corrupting to $0');

  console.log('\n================================================================');
  console.log(`  RESULTS: ${passes} PASSED, ${failures} FAILED`);
  console.log('================================================================');

  if (failures > 0) {
    process.exit(1);
  } else {
    process.exit(0);
  }
}

runTests().catch(err => {
  console.error('Fatal test runner error:', err);
  process.exit(1);
});
