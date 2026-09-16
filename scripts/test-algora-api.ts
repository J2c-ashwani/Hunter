import { AlgoraApiClient } from '../src/lib/engine/algora-api-client';

async function main() {
  console.log('Testing AlgoraApiClient with Dokploy and tscircuit...');
  for (const org of ['dokploy', 'tscircuit', 'calcom']) {
    console.log(`\nFetching bounties for org: ${org}`);
    const bounties = await AlgoraApiClient.listOrgBounties(org);
    console.log(`Found ${bounties.length} bounties for ${org}:`);
    for (const b of bounties.slice(0, 5)) {
      console.log(`  - [${b.status}] $${b.amount} USD | ${b.issueUrl} (bountyId: ${b.bountyId}, claims: ${b.claimCount})`);
    }
  }
}

main().catch(console.error);
