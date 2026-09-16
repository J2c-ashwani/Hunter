import * as dotenv from 'dotenv';
dotenv.config({ path: '.env.local' });
process.env.GITHUB_USER = process.env.GITHUB_USER || 'J2c-ashwani';
import { getDb } from '../src/lib/db';
import { FundedWorkExecutor } from '../src/lib/executor/funded-work-executor';

async function main() {
  const db = getDb();
  const oppId = 'opp-dokploy-1413';
  const now = new Date().toISOString();

  console.log('================================================================');
  console.log('  HUNTER REVENUE EXECUTION ENGINE: DOKPLOY $100 ALGORA BOUNTY');
  console.log('================================================================');
  console.log('Step 1: Upserting verified opportunity in PostgreSQL...');
  
  await db.execute(`
    INSERT INTO opportunities (
      id, title, category, source_url, source_domain, source_type, description,
      reward_amount, reward_currency, net_usd_equivalent, estimated_time_seconds,
      cash_required, negotiation_required, purchase_required, eligibility_status,
      automation_status, payout_method, payout_purpose_code, deadline, urgency, legitimacy_score,
      eligibility_score, payout_certainty, risk_score, expected_net_value,
      money_per_minute, priority_score, priority_tier, status, status_reason,
      funding_class, provider_bounty_id,
      first_seen_at, last_verified_at, created_at, updated_at
    ) VALUES (
      ?, ?, 'BOUNTY_SECURITY', ?, 'algora.io', 'Algora Funded Work', ?,
      100, 'USD', 100, 3600,
      0, false, false, 'ELIGIBLE',
      'AUTOMATION_ALLOWED', 'STRIPE_CONNECT', 'P0802', null, 'NORMAL', 100,
      100, 100, 0, 100,
      1.67, 100, 'P1', 'READY', 'Algora pre-funded verified bounty',
      'PREFUNDED_VERIFIED', '2FfLMy1zbCY5Hj2x',
      ?, ?, ?, ?
    )
    ON CONFLICT (id) DO UPDATE SET
      status = 'READY',
      automation_status = 'AUTOMATION_ALLOWED',
      reward_amount = 100,
      funding_class = 'PREFUNDED_VERIFIED',
      provider_bounty_id = '2FfLMy1zbCY5Hj2x',
      updated_at = ?
  `, [
    oppId,
    'Organisation and Teams Management',
    'https://github.com/Dokploy/dokploy/issues/1413',
    'Organisation and Teams Management: Add team-based user permissions, roles, invitations, and server assignment.',
    now, now, now, now, now
  ]);

  console.log('✓ Opportunity opp-dokploy-1413 recorded as READY + AUTOMATION_ALLOWED.');

  console.log('\nStep 2: Launching FundedWorkExecutor in LIVE mode...');
  console.log('  Repo: Dokploy/dokploy');
  console.log('  Issue: #1413');
  console.log('  Bounty: $100 USD (Algora ID: 2FfLMy1zbCY5Hj2x)');
  console.log('  Protocol: /attempt registration -> clone -> solve -> CI parity -> quality gate -> fork/PR with /claim\n');

  const fs = await import('fs');
  const patches = JSON.parse(fs.readFileSync('scripts/dokploy-patches.json', 'utf8'));

  const result = await FundedWorkExecutor.executeBounty({
    opportunityId: oppId,
    forcedMode: 'LIVE',
    testPatches: patches,
  });

  console.log('\n================================================================');
  console.log('  EXECUTION LIFECYCLE COMPLETED');
  console.log('================================================================');
  console.log('Success:', result.success);
  console.log('Stage Reached:', result.stageReached);
  if (result.proof) {
    console.log('Pull Request Proof:');
    console.log('  URL:', result.proof.githubPrUrl);
    console.log('  PR #:', result.proof.githubPrNumber);
    console.log('  Branch:', result.proof.branchName);
    console.log('  Commit:', result.proof.commitSha);
  }
  if (result.error) {
    console.log('Error / Blocker:', result.error);
  }
  console.log(`Duration: ${(result.durationMs / 1000).toFixed(1)}s`);
}

main().catch((err) => {
  console.error('Fatal execution failure:', err);
  process.exit(1);
});
