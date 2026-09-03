/**
 * One-Time Reclassification Script: Phantom Queue Cleanup (v2)
 * 
 * Searches by source_url patterns instead of assumed IDs.
 * Uses correct opportunity_claims column names.
 * 
 * Run with: npx tsx --env-file=.env.local scripts/reclassify-phantom-queue.ts
 */

import { getDb } from '../src/lib/db';

async function reclassifyPhantomQueue() {
  const db = getDb();
  const now = new Date().toISOString();

  console.log('=== PHANTOM QUEUE RECLASSIFICATION v2 ===\n');

  const reclassifications = [
    {
      urlPattern: '%demigod-ops%issues/108%',
      name: 'demigod-ops#108 (PR#115)',
      newOppStatus: 'FALSE_POSITIVE_BOUNTY',
      newClaimStatus: 'VOIDED_FALSE_POSITIVE',
      reason: 'Regex captured $20 from "$20M Solana Fund" grant text. No bounty exists.',
    },
    {
      urlPattern: '%pcb-viewer%issues/163%',
      name: 'pcb-viewer#163 (PR#977)',
      newOppStatus: 'AMOUNT_MISMATCH',
      newClaimStatus: 'VOIDED_FALSE_POSITIVE',
      reason: 'Algora authoritative amount is $3.00, not $25.00. 152 competing PRs. Below $25 minimum.',
    },
    {
      urlPattern: '%Roxonn-Platform%issues/96%',
      name: 'Roxonn-Platform#96 (PR#119)',
      newOppStatus: 'FALSE_POSITIVE_BOUNTY',
      newClaimStatus: 'VOIDED_FALSE_POSITIVE',
      reason: 'Regex captured $100 USDC from bot help template example. No escrow deposited. Issue solved Jan 2026.',
    },
    {
      urlPattern: '%kafka-go%issues/2%',
      name: 'kafka-go#2 (PR#7)',
      newOppStatus: 'REJECTED_PROVIDER_REWARD',
      newClaimStatus: 'VOIDED_REJECTED_REWARD',
      reason: 'Opire bot rejected /reward 10: minimum is $20. No bounty exists.',
    },
    {
      urlPattern: '%kafka-go%issues/1%',
      name: 'kafka-go#1 (PR#6)',
      newOppStatus: 'REJECTED_PROVIDER_REWARD',
      newClaimStatus: 'VOIDED_REJECTED_REWARD',
      reason: 'Opire bot rejected /reward 10: minimum is $20. No bounty exists.',
    },
  ];

  for (const r of reclassifications) {
    console.log(`Reclassifying ${r.name}...`);

    // Find opportunity by source_url pattern
    const opps = await db.query(
      `SELECT id, title, status, reward_amount FROM opportunities WHERE source_url LIKE $1`,
      [r.urlPattern]
    ) as any[];

    if (opps.length === 0) {
      console.log(`  ⚠ No opportunity found matching '${r.urlPattern}'. Skipping.`);
      continue;
    }

    for (const opp of opps) {
      console.log(`  Found: ${opp.id} | ${opp.status} | $${opp.reward_amount}`);

      // Update opportunity — set reward to $0, preserve history
      await db.execute(`
        UPDATE opportunities 
        SET status = $1,
            reward_amount = 0,
            net_usd_equivalent = 0,
            expected_net_value = 0,
            money_per_minute = 0,
            priority_score = 0,
            priority_tier = 'P5',
            status_reason = $2,
            updated_at = $3
        WHERE id = $4
      `, [r.newOppStatus, r.reason, now, opp.id]);
      console.log(`  ✓ Opportunity → ${r.newOppStatus}, reward = $0`);

      // Update claims for this opportunity (founder correction #6)
      const claims = await db.query(
        `SELECT id FROM opportunity_claims WHERE opportunity_id = $1`,
        [opp.id]
      ) as any[];

      for (const claim of claims) {
        await db.execute(`
          UPDATE opportunity_claims
          SET execution_status = $1,
              reconciliation_status = 'VOIDED'
          WHERE id = $2
        `, [r.newClaimStatus, claim.id]);
        console.log(`  ✓ Claim ${claim.id} → ${r.newClaimStatus}`);
      }

      if (claims.length === 0) {
        console.log(`  ℹ No claims found for this opportunity.`);
      }
    }
  }

  // Also zero out any SCAM_SUSPECTED opportunities
  await db.execute(`
    UPDATE opportunities
    SET reward_amount = 0,
        net_usd_equivalent = 0,
        expected_net_value = 0,
        money_per_minute = 0,
        priority_score = 0,
        updated_at = $1
    WHERE status = 'SCAM_SUSPECTED'
  `, [now]);
  console.log('\n✓ Zeroed SCAM_SUSPECTED opportunities.');

  // Verification
  console.log('\n=== VERIFICATION ===');
  const results = await db.query(`
    SELECT id, title, status, reward_amount, status_reason 
    FROM opportunities 
    WHERE status IN ('FALSE_POSITIVE_BOUNTY', 'AMOUNT_MISMATCH', 'REJECTED_PROVIDER_REWARD', 'STALE_ALREADY_SOLVED', 'PAYOUT_RAIL_UNAVAILABLE')
    ORDER BY updated_at DESC
  `) as any[];

  for (const o of results) {
    console.log(`  ${o.id} | ${o.status} | $${o.reward_amount} | ${(o.title || '').slice(0, 40)}`);
  }

  console.log('\n=== RECLASSIFICATION COMPLETE ===');
  console.log('History preserved. Phantom claims voided. $0 payable value.');
}

reclassifyPhantomQueue().catch(console.error);
