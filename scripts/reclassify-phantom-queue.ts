/**
 * One-Time Reclassification Script: Phantom Queue Cleanup
 * 
 * Reclassifies the 5 phantom claims from the CEO Zero-Trust Audit.
 * 
 * Founder correction #6:
 * - Updates BOTH opportunities AND opportunity_claims
 * - Preserves history (no deletions)
 * - Marks claims with VOIDED_* statuses
 * - Sets payable value to $0
 * 
 * Run with: npx tsx --env-file=.env.local scripts/reclassify-phantom-queue.ts
 */

import { getDb } from '../src/lib/db';

async function reclassifyPhantomQueue() {
  const db = getDb();
  const now = new Date().toISOString();

  console.log('=== PHANTOM QUEUE RECLASSIFICATION ===\n');

  const reclassifications = [
    {
      oppId: 'opp-e66df568',
      claimId: 'claim-e66df568',
      name: 'demigod-ops#115',
      newOppStatus: 'FALSE_POSITIVE_BOUNTY',
      newClaimStatus: 'VOIDED_FALSE_POSITIVE',
      reason: 'Regex captured $20 from "$20M Solana Fund" grant text. No bounty exists.',
    },
    {
      oppId: 'opp-28cb57c9',
      claimId: 'claim-28cb57c9',
      name: 'pcb-viewer#977',
      newOppStatus: 'AMOUNT_MISMATCH',
      newClaimStatus: 'VOIDED_FALSE_POSITIVE',
      reason: 'Algora authoritative amount is $3.00, not $25.00. 152 competing PRs. CI type-check failed. Below $25 minimum.',
    },
    {
      oppId: 'opp-8f70f8cb',
      claimId: 'claim-8f70f8cb',
      name: 'Roxonn-Platform#119',
      newOppStatus: 'FALSE_POSITIVE_BOUNTY',
      newClaimStatus: 'VOIDED_FALSE_POSITIVE',
      reason: 'Regex captured $100 USDC from bot help template example. No escrow deposited. Issue solved Jan 2026.',
    },
    {
      oppId: 'opp-abec4bba',
      claimId: 'claim-abec4bba',
      name: 'kafka-go#7',
      newOppStatus: 'REJECTED_PROVIDER_REWARD',
      newClaimStatus: 'VOIDED_REJECTED_REWARD',
      reason: 'Opire bot rejected /reward 10: minimum is $20. No bounty exists.',
    },
    {
      oppId: 'opp-6ed3ac0f',
      claimId: 'claim-6ed3ac0f',
      name: 'kafka-go#6',
      newOppStatus: 'REJECTED_PROVIDER_REWARD',
      newClaimStatus: 'VOIDED_REJECTED_REWARD',
      reason: 'Opire bot rejected /reward 10: minimum is $20. No bounty exists.',
    },
  ];

  for (const r of reclassifications) {
    console.log(`Reclassifying ${r.name} (${r.oppId})...`);

    // Update opportunity — set reward to $0, preserve history
    await db.execute(`
      UPDATE opportunities 
      SET status = ?,
          reward_amount = 0,
          net_usd_equivalent = 0,
          expected_net_value = 0,
          money_per_minute = 0,
          priority_score = 0,
          priority_tier = 'P5',
          status_reason = ?,
          updated_at = ?
      WHERE id = ?
    `, [r.newOppStatus, r.reason, now, r.oppId]);

    // Update claim — mark as voided, preserve history (founder correction #6)
    await db.execute(`
      UPDATE opportunity_claims
      SET execution_status = ?,
          reconciliation_status = 'VOIDED',
          updated_at = ?
      WHERE id = ?
    `, [r.newClaimStatus, now, r.claimId]);

    console.log(`  ✓ Opportunity: ${r.newOppStatus}, Claim: ${r.newClaimStatus}`);
  }

  // Also zero out any SCAM_SUSPECTED opportunities
  const scamResult = await db.execute(`
    UPDATE opportunities
    SET reward_amount = 0,
        net_usd_equivalent = 0,
        expected_net_value = 0,
        money_per_minute = 0,
        priority_score = 0,
        updated_at = ?
    WHERE status = 'SCAM_SUSPECTED'
  `, [now]);
  console.log(`\n✓ Zeroed SCAM_SUSPECTED opportunities.`);

  // Verify results
  const opps = await db.query(`
    SELECT id, title, status, reward_amount, status_reason
    FROM opportunities
    WHERE id IN ('opp-e66df568', 'opp-28cb57c9', 'opp-8f70f8cb', 'opp-abec4bba', 'opp-6ed3ac0f')
  `) as any[];

  console.log('\n=== VERIFICATION ===');
  for (const o of opps) {
    console.log(`  ${o.id}: status=${o.status}, reward=$${o.reward_amount}`);
  }

  const claims = await db.query(`
    SELECT id, execution_status, reconciliation_status
    FROM opportunity_claims
    WHERE id IN ('claim-e66df568', 'claim-28cb57c9', 'claim-8f70f8cb', 'claim-abec4bba', 'claim-6ed3ac0f')
  `) as any[];

  for (const c of claims) {
    console.log(`  ${c.id}: exec=${c.execution_status}, recon=${c.reconciliation_status}`);
  }

  console.log('\n=== RECLASSIFICATION COMPLETE ===');
  console.log('History preserved. Phantom claims voided. $0 payable value.');
}

reclassifyPhantomQueue().catch(console.error);
