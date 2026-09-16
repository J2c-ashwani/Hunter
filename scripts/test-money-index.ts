import * as dotenv from 'dotenv';
dotenv.config({ path: '.env.local' });
import { AlgoraMoneyIndexAdapter } from '../src/lib/adapters/algora-money-index';

async function main() {
  console.log('Testing AlgoraMoneyIndexAdapter.discoverCandidates()...');
  const adapter = new AlgoraMoneyIndexAdapter();
  const candidates = await adapter.discoverCandidates();
  console.log(`Discovered ${candidates.length} candidates:`);
  for (const c of candidates) {
    console.log(`- ${c.rawTitle}`);
    console.log(`  URL: ${c.sourceUrl}`);
    console.log(`  Reward: $${c.claimedRewardAmount} ${c.rewardCurrency}`);
    console.log(`  Funding Class: ${c.fundingClass}`);
    console.log(`  Provider Bounty ID: ${c.providerBountyId}`);
    console.log(`  Authoritative: ${c.authoritativeEvidenceUrl}`);
  }
}

main().catch(console.error);
