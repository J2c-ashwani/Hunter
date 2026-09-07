/**
 * Source Admission & Capability Gate Test Suite
 * Tests Phase 1, Phase 2, and Phase 3 components against CEO Mandates.
 */

import { DeliverableCapabilityGate, EligibilityAnswerGate } from '../src/lib/engine/deliverable-capability-gate';
import { SourceCertificationGate } from '../src/lib/engine/source-certification-gate';
import { OpportunityAdmissionGate } from '../src/lib/engine/opportunity-admission-gate';
import { CredentialVault } from '../src/lib/security/credential-vault';

if (!process.env.CREDENTIAL_VAULT_MASTER_KEY && !process.env.AUTH_SECRET) {
  process.env.CREDENTIAL_VAULT_MASTER_KEY = 'test-master-key-32-chars-long-abc!';
}

let passed = 0;
let failed = 0;

function assert(condition: boolean, message: string) {
  if (condition) {
    console.log(`  ✓ PASS: ${message}`);
    passed++;
  } else {
    console.error(`  ✗ FAIL: ${message}`);
    failed++;
  }
}

async function runSuite() {
  console.log('================================================================');
  console.log('  MULTI-SOURCE ADMISSION & CAPABILITY VERIFICATION SUITE');
  console.log('================================================================');

  // --- Group 1: DeliverableCapabilityGate ---
  console.log('\n--- Test Group 1: DeliverableCapabilityGate ---');
  const videoListing = DeliverableCapabilityGate.evaluate({
    title: 'Create a 10m hype video for launch',
    description: 'Please record a high quality video demo on YouTube and Loom.',
  });
  assert(!videoListing.feasible, 'Rejects tasks requiring video recording or demo videos');
  assert(videoListing.prohibitedFactors.includes('MANUAL_VIDEO_REQUIRED'), 'Identifies MANUAL_VIDEO_REQUIRED factor');

  const interviewListing = DeliverableCapabilityGate.evaluate({
    title: 'Senior Engineer Consult',
    description: 'Schedule a Google Meet call and complete a 45-min live interview.',
  });
  assert(!interviewListing.feasible, 'Rejects tasks requiring live phone calls or interviews');
  assert(interviewListing.prohibitedFactors.includes('LIVE_INTERVIEW_OR_CALL_REQUIRED'), 'Identifies LIVE_INTERVIEW_OR_CALL_REQUIRED factor');

  const hardwareListing = DeliverableCapabilityGate.evaluate({
    title: 'Flash firmware on device',
    description: 'We will ship physical hardware to your address for testing.',
  });
  assert(!hardwareListing.feasible, 'Rejects tasks requiring physical hardware');

  const codeListing = DeliverableCapabilityGate.evaluate({
    title: 'Implement Solana Token Swap RPC Client',
    description: 'Build a TypeScript client with Jest unit tests and documentation.',
    deliverables: ['Pull Request', 'Unit Tests', 'README.md'],
  });
  assert(codeListing.feasible, 'Accepts pure code, test, and documentation deliverables');
  assert(codeListing.detectedDeliverables.includes('CODE_IMPLEMENTATION'), 'Detects CODE_IMPLEMENTATION deliverable');
  assert(codeListing.detectedDeliverables.includes('TEST_GENERATION'), 'Detects TEST_GENERATION deliverable');

  // --- Group 2: EligibilityAnswerGate ---
  console.log('\n--- Test Group 2: EligibilityAnswerGate ---');
  const validEval = EligibilityAnswerGate.evaluateAndFormulate(
    [
      { question: 'Project Title', required: true },
      { question: 'GitHub Submission Link', required: true },
    ],
    {
      projectTitle: 'Solana RPC Engine',
      submissionLink: 'https://github.com/org/repo/pull/1',
      technicalSummary: 'Production tested client.',
    }
  );
  assert(validEval.satisfiable, 'Answers factual submission questions cleanly');

  const invalidEval = EligibilityAnswerGate.evaluateAndFormulate(
    [
      { question: 'How many years of corporate experience do you have?', required: true },
    ],
    {
      projectTitle: 'Solana RPC Engine',
      submissionLink: 'https://github.com/org/repo/pull/1',
    }
  );
  assert(!invalidEval.satisfiable, 'Refuses to hallucinate personal credentials or experience');

  // --- Group 3: SourceCertificationGate (Level 1) ---
  console.log('\n--- Test Group 3: SourceCertificationGate ---');
  const stCert = SourceCertificationGate.certifySource('superteam.fun');
  assert(stCert.checklist.officialProtocolAvailable, 'Superteam has official protocol verified');

  const opireCert = SourceCertificationGate.certifySource('opire.dev');
  assert(opireCert.provider === 'opire.dev', 'Opire source registered in certification gate');

  const issuehuntCert = SourceCertificationGate.certifySource('issuehunt.io');
  assert(!issuehuntCert.certified, 'IssueHunt marked uncertified (P0-9: SOURCE_CERTIFICATION_REQUIRED)');
  assert(issuehuntCert.status === 'SOURCE_CERTIFICATION_REQUIRED', 'IssueHunt status is SOURCE_CERTIFICATION_REQUIRED');

  const ghCert = SourceCertificationGate.certifySource('github.com');
  assert(!ghCert.certified, 'GitHub rejected as payment source (code host only)');

  // --- Group 4: OpportunityAdmissionGate (Level 2) ---
  console.log('\n--- Test Group 4: OpportunityAdmissionGate ---');
  const validAdmission = OpportunityAdmissionGate.evaluate({
    providerDomain: 'superteam.fun',
    externalId: 'st-bounty-101',
    title: 'Implement Smart Contract Test Suite',
    description: 'Write unit tests in TypeScript with Jest.',
    rewardAmount: 150,
    rewardCurrency: 'USDC',
    lane: 'BOUNTY',
    isActive: true,
    isAgentOnly: true,
    competingSubmissionsCount: 1,
    expectedWorkHours: 2,
    expectedDaysToCash: 5,
  });
  // Note: if process.env.SUPERTEAM_API_KEY is not set yet in this test run, sourceCert will flag credentialsWorking
  assert(validAdmission.checklist.authoritativeCompensation, 'Compensation ($150) meets bounty floor ($20)');
  assert(validAdmission.cashVelocity > 0, 'Computes positive Cash Velocity with effective hours unit');

  const lowCompBounty = OpportunityAdmissionGate.evaluate({
    providerDomain: 'superteam.fun',
    externalId: 'st-bounty-102',
    title: 'Fix typo in comment',
    description: 'Fix spelling in readme',
    rewardAmount: 5,
    rewardCurrency: 'USDC',
    lane: 'BOUNTY',
    isActive: true,
  });
  assert(!lowCompBounty.checklist.authoritativeCompensation, 'Rejects bounty with reward ($5) below lane floor ($20)');

  const agentServiceAdmission = OpportunityAdmissionGate.evaluate({
    providerDomain: 'superteam.fun',
    externalId: 'svc-call-001',
    title: 'Automated PR Security Audit',
    description: 'Analyze PR for injection vulnerabilities',
    rewardAmount: 2.0,
    rewardCurrency: 'USDC',
    lane: 'AGENT_SERVICE',
    isActive: true,
  });
  assert(agentServiceAdmission.checklist.authoritativeCompensation, 'Permits micro-transaction ($2.00) for AGENT_SERVICE lane');

  // --- Group 5: CredentialVault (P0-1) ---
  console.log('\n--- Test Group 5: CredentialVault ---');
  const secret = 'sk_live_superteam_secret_token_1234567890';
  const encrypted = CredentialVault.encrypt(secret);
  assert(encrypted.ciphertext !== secret, 'Ciphertext is strongly encrypted');
  assert(!encrypted.ciphertext.includes('1234567890'), 'Zero plaintext in ciphertext');

  const decrypted = CredentialVault.decrypt(encrypted);
  assert(decrypted === secret, 'Decrypts successfully back to original secret');

  const masked = CredentialVault.maskSecret(secret);
  assert(masked.startsWith('sk_l') && masked.endsWith('7890') && masked.includes('...'), 'Safely masks secret for audit logging');

  console.log('\n================================================================');
  console.log(`  RESULTS: ${passed} PASSED, ${failed} FAILED`);
  console.log('================================================================');

  if (failed > 0) {
    process.exit(1);
  }
}

runSuite().catch(console.error);
