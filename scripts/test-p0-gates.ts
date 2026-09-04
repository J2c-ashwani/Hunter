/**
 * Comprehensive Verification Suite for 6 CEO Mandatory P0 Changes
 */

import { EpicSubtaskResolver } from '../src/lib/engine/epic-subtask-resolver';
import { AcceptanceCriteriaGate } from '../src/lib/engine/acceptance-criteria-gate';
import { PreSolveGate } from '../src/lib/engine/pre-solve-gate';
import { ProviderReadinessMonitor } from '../src/lib/engine/provider-readiness-monitor';
import { ClaimProtocolGate } from '../src/lib/engine/claim-protocol-gate';
import { PayoutCertificationRegistry } from '../src/lib/engine/payout-certification-registry';

async function runTests() {
  console.log('================================================================');
  console.log('  CEO MANDATORY P0 GATES VERIFICATION SUITE');
  console.log('================================================================\n');

  let passes = 0;
  let failures = 0;

  // Baseline environment setup
  process.env.ALGORA_ACCOUNT_LINKED = 'true';
  process.env.ALGORA_AUTOMATION_AUTHORIZED = 'true';
  process.env.OPIRE_ACCOUNT_LINKED = 'true';
  process.env.OPIRE_AUTOMATION_AUTHORIZED = 'true';
  process.env.OPIRE_STRIPE_ACCOUNT_ID = 'acct_1UBrw4ALwILou3dU';
  process.env.OPIRE_STRIPE_EXTERNALLY_VERIFIED = 'true';
  process.env.OPIRE_STRIPE_EVIDENCE_REF = 'screenshot://media_1788543478981.png#acct_1UBrw4ALwILou3dU';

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

  // CEO DIRECTIVE 2: SINGLE ISSUE != AUTOMATIC PAYMENT_SCOPE_CONFIRMED
  // A. Single issue without provider verification MUST FAIL paymentScopeConfirmed
  const singleResUnverified = EpicSubtaskResolver.resolve({
    issueNumber: 42,
    issueTitle: 'Fix button color on login page',
    issueBody: 'The login button is blue but should be green.',
    bountyAmount: 50,
    providerBountyVerified: false,
  });
  assert(singleResUnverified.isEpic === false, 'Single issue correctly identified as not an epic');
  assert(singleResUnverified.paymentScopeConfirmed === false, 'SINGLE ISSUE != AUTOMATIC PAYMENT_SCOPE_CONFIRMED (unverified provider fails)');
  assert(singleResUnverified.blockerReason?.includes('PAYMENT_SCOPE_UNCONFIRMED') === true, 'Blocker explicitly flags unconfirmed provider record');

  // B. Single issue with mismatched repository MUST FAIL paymentScopeConfirmed
  const singleResMismatchRepo = EpicSubtaskResolver.resolve({
    issueNumber: 42,
    issueTitle: 'Fix button color on login page',
    issueBody: 'The login button is blue but should be green.',
    bountyAmount: 50,
    providerBountyVerified: true,
    providerRepository: 'OtherOrg/OtherRepo',
    targetRepository: 'TargetOrg/TargetRepo',
    providerIssueNumber: 42,
    authoritativeRewardAmount: 50,
  });
  assert(singleResMismatchRepo.paymentScopeConfirmed === false, 'Single issue with mismatched repository fails paymentScopeConfirmed');

  // C. Single issue with mismatched issue number MUST FAIL paymentScopeConfirmed
  const singleResMismatchIssue = EpicSubtaskResolver.resolve({
    issueNumber: 42,
    issueTitle: 'Fix button color on login page',
    issueBody: 'The login button is blue but should be green.',
    bountyAmount: 50,
    providerBountyVerified: true,
    providerRepository: 'TargetOrg/TargetRepo',
    targetRepository: 'TargetOrg/TargetRepo',
    providerIssueNumber: 99,
    authoritativeRewardAmount: 50,
  });
  assert(singleResMismatchIssue.paymentScopeConfirmed === false, 'Single issue with mismatched issue number fails paymentScopeConfirmed');

  // D. Single issue with EXACT provider mapping PASSES paymentScopeConfirmed
  const singleResVerified = EpicSubtaskResolver.resolve({
    issueNumber: 42,
    issueTitle: 'Fix button color on login page',
    issueBody: 'The login button is blue but should be green.',
    bountyAmount: 50,
    providerBountyVerified: true,
    providerRepository: 'TargetOrg/TargetRepo',
    targetRepository: 'TargetOrg/TargetRepo',
    providerIssueNumber: 42,
    authoritativeRewardAmount: 50,
  });
  assert(singleResVerified.paymentScopeConfirmed === true, 'Single issue with exact provider mapping has paymentScopeConfirmed = true');

  // E. CEO P0-1: Missing providerRepository MUST FAIL CLOSED (no fail-open)
  const singleResMissingRepo = EpicSubtaskResolver.resolve({
    issueNumber: 42,
    issueTitle: 'Fix button color on login page',
    issueBody: 'The login button is blue but should be green.',
    bountyAmount: 50,
    providerBountyVerified: true,
    providerRepository: undefined,
    targetRepository: 'TargetOrg/TargetRepo',
    providerIssueNumber: 42,
    authoritativeRewardAmount: 50,
  });
  assert(singleResMissingRepo.paymentScopeConfirmed === false, 'P0-1: Missing providerRepository fails closed');

  // F. CEO P0-1: Missing providerIssueNumber MUST FAIL CLOSED (no fail-open)
  const singleResMissingIssue = EpicSubtaskResolver.resolve({
    issueNumber: 42,
    issueTitle: 'Fix button color on login page',
    issueBody: 'The login button is blue but should be green.',
    bountyAmount: 50,
    providerBountyVerified: true,
    providerRepository: 'TargetOrg/TargetRepo',
    targetRepository: 'TargetOrg/TargetRepo',
    providerIssueNumber: undefined,
    authoritativeRewardAmount: 50,
  });
  assert(singleResMissingIssue.paymentScopeConfirmed === false, 'P0-1: Missing providerIssueNumber fails closed');

  // G. CEO P0-1: Permissive suffix-only / repo-name-only matching MUST FAIL (no endsWith)
  const singleResSuffixOnly = EpicSubtaskResolver.resolve({
    issueNumber: 42,
    issueTitle: 'Fix button color on login page',
    issueBody: 'The login button is blue but should be green.',
    bountyAmount: 50,
    providerBountyVerified: true,
    providerRepository: 'TargetRepo', // Missing owner segment!
    targetRepository: 'TargetOrg/TargetRepo',
    providerIssueNumber: 42,
    authoritativeRewardAmount: 50,
  });
  assert(singleResSuffixOnly.paymentScopeConfirmed === false, 'P0-1: Single segment / suffix-only repo name fails canonicalization');

  // H. CEO P0-1: Mismatched owner with same repo name MUST FAIL
  const singleResMismatchedOwner = EpicSubtaskResolver.resolve({
    issueNumber: 42,
    issueTitle: 'Fix button color on login page',
    issueBody: 'The login button is blue but should be green.',
    bountyAmount: 50,
    providerBountyVerified: true,
    providerRepository: 'AttackerFork/TargetRepo',
    targetRepository: 'TargetOrg/TargetRepo',
    providerIssueNumber: 42,
    authoritativeRewardAmount: 50,
  });
  assert(singleResMismatchedOwner.paymentScopeConfirmed === false, 'P0-1: Mismatched owner with same repo name strictly fails');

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
  // Test 5: ProviderReadinessMonitor (CEO Directive 1)
  // ────────────────────────────────────────────────────────────────
  console.log('\n--- Test Group 5: ProviderReadinessMonitor & Opire Evidence ---');
  // A. Opire without documented evidence reference reports UNVERIFIED
  const oldOpireEvidence = process.env.OPIRE_STRIPE_EVIDENCE_REF;
  delete process.env.OPIRE_STRIPE_EVIDENCE_REF;
  const readinessNoEvidence = ProviderReadinessMonitor.checkAll();
  assert(readinessNoEvidence.providers['OPIRE'].status === 'UNVERIFIED', 'Opire reported as UNVERIFIED when OPIRE_STRIPE_EVIDENCE_REF is missing');
  assert(readinessNoEvidence.providers['OPIRE'].reason?.includes('UNVERIFIED') === true, 'Reason explicitly explains unverified payout status');

  // B. Opire with arbitrary non-certified evidence reference reports UNVERIFIED (CEO P0-4)
  process.env.OPIRE_STRIPE_EVIDENCE_REF = 'arbitrary_fake_evidence_string_without_certification';
  const readinessFakeEvidence = ProviderReadinessMonitor.checkAll();
  assert(readinessFakeEvidence.providers['OPIRE'].status === 'UNVERIFIED', 'P0-4: Opire rejects arbitrary non-certified evidence string');
  assert(readinessFakeEvidence.providers['OPIRE'].reason?.includes('Provided evidence reference does not match') === true, 'P0-4: Reason cites non-matching evidence reference');

  // C. Opire with documented evidence reference matching certified record reports READY
  process.env.OPIRE_STRIPE_EVIDENCE_REF = 'screenshot://media_1788543478981.png#acct_1UBrw4ALwILou3dU';
  const readinessWithEvidence = ProviderReadinessMonitor.checkAll();
  assert(readinessWithEvidence.providers['OPIRE'].status === 'READY', 'Opire reported as READY when documented evidence matches certified record');
  assert(readinessWithEvidence.totalExecutableProviders >= 1, 'Total executable providers >= 1 when Opire is verified');

  // D. CEO P0-2: Verify honest semantics: PAYOUT_ONBOARDING_CERTIFIED = true (evidence integrity, not live Stripe state)
  const opireCert = PayoutCertificationRegistry.verifyCertification('OPIRE', process.env.OPIRE_STRIPE_EVIDENCE_REF);
  assert(opireCert.valid === true, 'P0-2: Opire onboarding certification is valid');
  assert(opireCert.payoutOnboardingCertified === true, 'P0-2: Honest semantics: payoutOnboardingCertified = true');
  assert(Boolean(opireCert.record?.certifiedAt), 'P0-2: Certified timestamp exists');
  assert(Boolean(opireCert.record?.validUntil), 'P0-2: Expiry validUntil window exists (30-day periodic revalidation)');

  if (oldOpireEvidence) process.env.OPIRE_STRIPE_EVIDENCE_REF = oldOpireEvidence;

  // ────────────────────────────────────────────────────────────────
  // Test 6: PreSolveGate Full Evaluation on workadventure-universe#1 (NO Path)
  // ────────────────────────────────────────────────────────────────
  console.log('\n--- Test Group 6: PreSolveGate on Epic #1 / Subtask #3 (NO Path) ---');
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

  // ────────────────────────────────────────────────────────────────
  // Test 7: Real Opire Positive-Path Canary (YES Path)
  // ────────────────────────────────────────────────────────────────
  console.log('\n--- Test Group 7: Genuine Opire Positive-Path Canary (YES Path) ---');
  // Ensure Opire evidence is active for canary evaluation
  process.env.OPIRE_STRIPE_EVIDENCE_REF = 'screenshot://media_1788543478981.png#acct_1UBrw4ALwILou3dU';

  // Test the end-to-end resolver and gates with a genuine single-task Opire opportunity:
  // CornelParsch21/client-go#1 — Standalone bug fix, Opire provider, exact mapping
  const canaryResolution = EpicSubtaskResolver.resolve({
    issueNumber: 1,
    issueTitle: '🎯 Prevent Indefinite Request Throttling When RateLimiter Burst is Configured Too Low',
    issueBody: 'Sanitize the burst argument inside NewTokenBucketRateLimiter before instantiating the rate limiter.',
    bountyAmount: 50,
    providerBountyVerified: true,
    providerRepository: 'CornelParsch21/client-go',
    targetRepository: 'CornelParsch21/client-go',
    providerIssueNumber: 1,
    authoritativeRewardAmount: 50,
  });

  assert(canaryResolution.isEpic === false, 'Canary correctly identified as single issue (not an epic)');
  assert(canaryResolution.paymentScopeConfirmed === true, 'Canary payment scope confirmed via exact provider mapping');

  const canaryFeasibility = AcceptanceCriteriaGate.extractAndValidateFeasibility({
    title: '🎯 Prevent Indefinite Request Throttling When RateLimiter Burst is Configured Too Low',
    body: 'Sanitize the burst argument inside NewTokenBucketRateLimiter in util/flowcontrol/throttle.go. Add unit tests in throttle_test.go.',
  });
  assert(canaryFeasibility.feasible === true, 'Canary acceptance criteria verified feasible autonomously');
  assert(canaryFeasibility.nonCodeDeliverablesDetected === false, 'Canary contains no non-code deliverable blockers');

  const canaryRail = ClaimProtocolGate.checkClaimProtocol('opire.dev');
  assert(canaryRail.claimExecutable === true, 'Canary claim protocol executable (/claim on PR)');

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
