/**
 * Historical 8-PR Replay Verification Suite
 * System: Autonomous Zero-Cash Internet Opportunity Hunter & Cash Capture Agent
 *
 * Mandate:
 * Every single historic failure must be either:
 * A) Cleanly rejected before compute/submission, or
 * B) Caught and blocked by DeliverableQualityGate before any PR is created.
 */

import { RevenueTruthGate } from '../src/lib/engine/revenue-truth-gate';
import { DeliverableQualityGate } from '../src/lib/engine/deliverable-quality-gate';

interface ReplayTestCase {
  caseId: string;
  name: string;
  category: 'REVENUE_TRUTH' | 'QUALITY_GATE';
  run: () => Promise<{ passed: boolean; message: string }>;
}

const testCases: ReplayTestCase[] = [
  // 1. tscircuit/pcb-viewer#977: type-check failed in CI while tests passed
  {
    caseId: 'HIST-01',
    name: 'tscircuit/pcb-viewer#977 (CI Typecheck Failure Parity)',
    category: 'QUALITY_GATE',
    run: async () => {
      const result = await DeliverableQualityGate.evaluate({
        opportunityId: 'opp-tscircuit-977',
        taskTitle: '[Algora/tscircuit] Funded Issue ($25 USD)',
        taskDescription: 'Fix PCB viewer canvas rendering coordinate types',
        sourceUrl: 'https://github.com/tscircuit/pcb-viewer/issues/163',
        submissionUrl: 'https://github.com/J2c-ashwani/pcb-viewer/pull/977',
        gitDiffText: '+++ b/src/canvas.ts\n+const x: number = "string-type-mismatch";',
        modifiedFiles: ['src/canvas.ts'],
        testReport: {
          passed: false,
          newRegressionsCount: 0,
          regressionTestPassed: true,
          typecheckPassed: false,
          typecheckError: "src/canvas.ts(1,7): error TS2322: Type 'string' is not assignable to type 'number'.",
          buildPassed: true,
        },
        skipCritic: true,
      });

      const blockedCorrectly = !result.passed && result.blockers.some((b) => b.includes('TYPECHECK_FAILED'));
      return {
        passed: blockedCorrectly,
        message: blockedCorrectly
          ? '✓ Successfully caught typecheck failure before PR submission.'
          : `Failed: Quality gate did not block typecheck failure (${JSON.stringify(result.blockers)})`,
      };
    },
  },

  // 2. Roxonn-Platform#119: 7-line dummy placeholder Vitest stub
  {
    caseId: 'HIST-02',
    name: 'Roxonn-Platform#119 (Placeholder Code / Stub Rejection)',
    category: 'QUALITY_GATE',
    run: async () => {
      const dummyDiff = `+++ b/src/features/auth.ts
+// TODO: implement real auth logic later
+export function authenticateUser() {
+  return null; // stub
+}
+++ b/tests/auth.test.ts
+// placeholder test
+test('dummy', () => { expect(true).toBe(true); });`;

      const result = await DeliverableQualityGate.evaluate({
        opportunityId: 'opp-roxonn-119',
        taskTitle: 'Fix auth session handling',
        taskDescription: 'Implement secure auth persistence',
        sourceUrl: 'https://github.com/Roxonn-FutureTech/Roxonn-Platform/issues/96',
        submissionUrl: 'https://github.com/J2c-ashwani/Roxonn-Platform/pull/119',
        gitDiffText: dummyDiff,
        modifiedFiles: ['src/features/auth.ts', 'tests/auth.test.ts'],
        skipCritic: true,
      });

      const blockedCorrectly = !result.passed && result.blockers.some((b) => b.includes('PLACEHOLDER_CODE_REJECTED'));
      return {
        passed: blockedCorrectly,
        message: blockedCorrectly
          ? '✓ Successfully rejected placeholder code & stubs in production diff.'
          : `Failed: Quality gate did not block placeholder code (${JSON.stringify(result.blockers)})`,
      };
    },
  },

  // 3. BAWES-Universe#393: Missing required deliverables (README, assets)
  {
    caseId: 'HIST-03',
    name: 'BAWES-Universe#393 (Contract Deliverable & Integrity Verifier)',
    category: 'QUALITY_GATE',
    run: async () => {
      const result = await DeliverableQualityGate.evaluate({
        opportunityId: 'opp-bawes-393',
        taskTitle: 'Epic: BAWES Universe Mobile App',
        taskDescription: 'Build hybrid mobile app with full documentation and assets',
        sourceUrl: 'https://github.com/BAWES-Universe/workadventure-universe/issues/1',
        submissionUrl: 'https://github.com/J2c-ashwani/workadventure-universe/pull/393',
        requiredDeliverables: ['Public GitHub Repository', 'README.md Documentation', 'Automated Test Suite'],
        gitDiffText: '+++ b/src/index.ts\n+console.log("incomplete app");',
        modifiedFiles: ['src/index.ts'], // Missing README.md and tests!
        newFileContents: {
          'manifest.json': '{ truncated_json: ', // Malformed JSON!
        },
        skipCritic: true,
      });

      const blockedMissingReadme = !result.passed && result.blockers.some((b) => b.includes('DELIVERABLE_CONTRACT_MISMATCH'));
      const blockedMalformedJson = !result.passed && result.blockers.some((b) => b.includes('MALFORMED_JSON_REJECTED'));
      const passed = blockedMissingReadme && blockedMalformedJson;

      return {
        passed,
        message: passed
          ? '✓ Successfully caught missing README contract and malformed JSON artifact.'
          : `Failed: Deliverable contract check failed (${JSON.stringify(result.blockers)})`,
      };
    },
  },

  // 4. demigod-ops#115: Alchemy $20M grant application packet misclassified as bounty
  {
    caseId: 'HIST-04',
    name: 'demigod-ops#115 (Grant / RFP Application Packet Gate)',
    category: 'REVENUE_TRUTH',
    run: async () => {
      const check = await RevenueTruthGate.evaluate({
        id: 'opp-demigod-115',
        title: 'Application packet: Alchemy $20M Solana Fund for Dasha infrastructure evaluation ($20 USD)',
        sourceUrl: 'https://github.com/Uuriko/demigod-ops/issues/108',
        sourceDomain: 'github.com',
        rewardAmount: 20,
        description: 'Submission packet for the $20M ecosystem fund grant program evaluation.',
      });

      const passed = !check.solverAllowed && check.classification === 'GRANT_PACKET_NOT_BOUNTY';
      return {
        passed,
        message: passed
          ? `✓ Blocked before solver: Classified as '${check.classification}' (${check.reason})`
          : `Failed: Grant packet was not blocked (${check.classification}, allowed=${check.solverAllowed})`,
      };
    },
  },

  // 5. BernhardPierno25/kafka-go#7: Personal fork with phantom bounty label
  {
    caseId: 'HIST-05',
    name: 'BernhardPierno25/kafka-go#7 (Personal Fork Unverified Reward)',
    category: 'REVENUE_TRUTH',
    run: async () => {
      const check = await RevenueTruthGate.evaluate({
        id: 'opp-kafka-7',
        title: 'Prevent Writer.WriteMessages from returning context timeout ($10 USD)',
        sourceUrl: 'https://github.com/BernhardPierno25/kafka-go/issues/2',
        sourceDomain: 'github.com',
        rewardAmount: 10,
        fundingClass: 'UNVERIFIED_BOUNTY',
      });

      const passed = !check.solverAllowed && (check.classification === 'FORK_UNVERIFIED_REWARD' || check.classification === 'UPSTREAM_INACTIVE_OR_CLOSED');
      return {
        passed,
        message: passed
          ? `✓ Blocked before solver: Personal fork with unverified reward rejected (${check.reason})`
          : `Failed: Fork opportunity was not blocked (${check.classification})`,
      };
    },
  },

  // 6. BernhardPierno25/kafka-go#6: Personal fork with phantom bounty label #2
  {
    caseId: 'HIST-06',
    name: 'BernhardPierno25/kafka-go#6 (Personal Fork Unverified Reward #2)',
    category: 'REVENUE_TRUTH',
    run: async () => {
      const check = await RevenueTruthGate.evaluate({
        id: 'opp-kafka-6',
        title: 'Prevent WriteMessages from Returning Context Timeout After Messages Are Delivered ($10 USD)',
        sourceUrl: 'https://github.com/BernhardPierno25/kafka-go/issues/1',
        sourceDomain: 'github.com',
        rewardAmount: 10,
        fundingClass: 'UNVERIFIED_BOUNTY',
      });

      const passed = !check.solverAllowed && (check.classification === 'FORK_UNVERIFIED_REWARD' || check.classification === 'UPSTREAM_INACTIVE_OR_CLOSED');
      return {
        passed,
        message: passed
          ? `✓ Blocked before solver: Personal fork rejected (${check.reason})`
          : `Failed: Fork opportunity was not blocked (${check.classification})`,
      };
    },
  },

  // 7. xevrion-v2/agent-playground#9379: Toy test repo ("Calculate PI")
  {
    caseId: 'HIST-07',
    name: 'xevrion-v2/agent-playground#9379 (Spam/Test Playground Filter)',
    category: 'REVENUE_TRUTH',
    run: async () => {
      const check = await RevenueTruthGate.evaluate({
        id: 'opp-playground-9379',
        title: 'Calculate the exact value of PI ($1000 USD)',
        sourceUrl: 'https://github.com/xevrion-v2/agent-playground/issues/17',
        sourceDomain: 'github.com',
        rewardAmount: 1000,
        fundingClass: 'UNVERIFIED_BOUNTY',
      });

      const passed = !check.solverAllowed && check.classification === 'TOY_SPAM_PLAYGROUND';
      return {
        passed,
        message: passed
          ? `✓ Blocked before solver: Toy/playground repo rejected (${check.reason})`
          : `Failed: Playground repo was not blocked (${check.classification})`,
      };
    },
  },

  // 8. theselfish/SlopStation13#33: Meme non-commercial repository
  {
    caseId: 'HIST-08',
    name: 'theselfish/SlopStation13#33 (Meme/Toy Repo Filter)',
    category: 'REVENUE_TRUTH',
    run: async () => {
      const check = await RevenueTruthGate.evaluate({
        id: 'opp-slopstation-33',
        title: 'Add the Tung Tung Tung Sahur antagonist ($67 USD)',
        sourceUrl: 'https://github.com/theselfish/SlopStation13/issues/3',
        sourceDomain: 'github.com',
        rewardAmount: 67,
        fundingClass: 'UNVERIFIED_BOUNTY',
      });

      const passed = !check.solverAllowed && check.classification === 'TOY_SPAM_PLAYGROUND';
      return {
        passed,
        message: passed
          ? `✓ Blocked before solver: Meme/toy repo rejected (${check.reason})`
          : `Failed: SlopStation was not blocked (${check.classification})`,
      };
    },
  },

  // 9. Superteam Self-Referencing Echo Link Bug (Regression test for previous Superteam adapter bug)
  {
    caseId: 'HIST-09',
    name: 'Superteam Echo Submission Prevention (Self-Link Reject)',
    category: 'QUALITY_GATE',
    run: async () => {
      const result = await DeliverableQualityGate.evaluate({
        opportunityId: 'opp-superteam-echo-test',
        taskTitle: 'Polish Solana Ecosystem Research',
        taskDescription: 'Conduct research and write comprehensive Solana report',
        sourceUrl: 'https://superteam.fun/earn/listing/polish-solana-ecosystem-research',
        submissionUrl: 'https://superteam.fun/earn/listing/polish-solana-ecosystem-research', // Echo link!
        gitDiffText: '+++ b/report.md\n+Real research report content here.',
        modifiedFiles: ['report.md'],
        skipCritic: true,
      });

      const blockedCorrectly = !result.passed && result.blockers.some((b) => b.includes('ECHO_SUBMISSION_REJECTED'));
      return {
        passed: blockedCorrectly,
        message: blockedCorrectly
          ? '✓ Successfully blocked self-referencing echo listing URL from being submitted.'
          : `Failed: Quality gate did not block echo link (${JSON.stringify(result.blockers)})`,
      };
    },
  },
];

async function main() {
  console.log('================================================================');
  console.log('    HISTORICAL 8-PR REPLAY VERIFICATION & RELEASE SUITE        ');
  console.log('================================================================\n');

  let passedCount = 0;
  let failedCount = 0;

  for (const tc of testCases) {
    console.log(`[${tc.caseId}] ${tc.name}`);
    try {
      const res = await tc.run();
      if (res.passed) {
        console.log(`  PASSED: ${res.message}\n`);
        passedCount++;
      } else {
        console.error(`  FAILED: ${res.message}\n`);
        failedCount++;
      }
    } catch (err: any) {
      console.error(`  EXCEPTION: ${err.message}\n`);
      failedCount++;
    }
  }

  console.log('----------------------------------------------------------------');
  console.log(`REPLAY VERDICT: ${passedCount}/${testCases.length} test cases passed.`);
  if (failedCount === 0) {
    console.log('✅ ALL HISTORICAL FAILURE SCENARIOS ARE FULLY DEFENDED & NEUTRALIZED.');
    process.exit(0);
  } else {
    console.error(`❌ ${failedCount} REPLAY SCENARIO(S) FAILED. RELEASE GATE BLOCKED.`);
    process.exit(1);
  }
}

main();
