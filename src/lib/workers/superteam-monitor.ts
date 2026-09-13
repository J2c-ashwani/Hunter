/**
 * Superteam Agent-Accessible Listing Monitor
 * Automatically discovers and submits to new AGENT_ALLOWED listings on Superteam Earn.
 */

import { getDb } from '@/lib/db';
import { SuperteamEarnAdapter } from '@/lib/adapters/superteam';
import { Opportunity } from '@/types';

export async function runSuperteamMonitor() {
  const db = getDb();
  
  // Create DB table if not exists
  await db.exec(`
    CREATE TABLE IF NOT EXISTS superteam_monitor_seen_listings (
      id VARCHAR(255) PRIMARY KEY,
      slug VARCHAR(255),
      title TEXT,
      agent_access VARCHAR(50),
      seen_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    )
  `);

  // Fetch listings directly from Superteam Earn API
  const res = await fetch('https://earn.superteam.fun/api/listings/?isWinnersAnnounced=false&take=50', {
    headers: {
      'Accept': 'application/json',
    }
  });

  if (!res.ok) {
    throw new Error(`Failed to fetch Superteam API: ${res.status} ${await res.text()}`);
  }

  const data = await res.json();
  const listings = Array.isArray(data) ? data : (data.listings || []);

  // Filter for listings where agentAccess !== 'HUMAN_ONLY'
  const agentListings = listings.filter((l: any) => l.agentAccess !== 'HUMAN_ONLY');
  
  const summary = {
    totalFound: listings.length,
    agentAllowedFound: agentListings.length,
    newAgentAllowed: 0,
    actionsTaken: [] as any[],
  };

  const adapter = new SuperteamEarnAdapter();

  for (const listing of agentListings) {
    // Check if seen to avoid re-processing
    const existing = await db.queryOne('SELECT id FROM superteam_monitor_seen_listings WHERE id = ?', [listing.id]);
    if (existing) {
      continue;
    }

    summary.newAgentAllowed++;
    // Log prominently
    console.log(`[Superteam Monitor] 🔥 NEW AGENT-ACCESSIBLE LISTING FOUND: ${listing.title} (${listing.agentAccess}) - ${listing.slug}`);

    // Store in DB to avoid re-processing
    await db.execute(
      'INSERT INTO superteam_monitor_seen_listings (id, slug, title, agent_access) VALUES (?, ?, ?, ?) ON CONFLICT (id) DO NOTHING',
      [listing.id, listing.slug, listing.title, listing.agentAccess]
    );

    // Construct an Opportunity object to trigger the adapter execution
    const opp: Partial<Opportunity> = {
      id: `auto-${listing.id}`,
      title: listing.title,
      category: 'BOUNTY_SECURITY',
      sourceUrl: `https://superteam.fun/earn/listing/${listing.slug}`,
      sourceDomain: 'superteam.fun',
      sourceType: 'API',
      rewardAmount: listing.rewardAmount || 0,
      rewardCurrency: listing.rewardCurrency || 'USDC',
      payoutMethod: 'CRYPTO' as const,
      status: 'READY',
      automationStatus: 'AUTOMATION_ALLOWED',
      providerBountyId: listing.id,
      deadline: listing.deadline,
      estimatedTimeSeconds: 7200,
      cashRequired: 0,
      purchaseRequired: false,
      negotiationRequired: false,
    };

    try {
      // Trigger execution directly via SuperteamEarnAdapter
      const result = await adapter.executePermittedClaim(opp as Opportunity, 'LIVE');
      console.log(`[Superteam Monitor] Execution Result for ${listing.slug}:`, result);
      summary.actionsTaken.push({
        listingId: listing.id,
        slug: listing.slug,
        success: result.success,
        result: result
      });
    } catch (err: any) {
      console.error(`[Superteam Monitor] Execution Error for ${listing.slug}:`, err);
      summary.actionsTaken.push({
        listingId: listing.id,
        slug: listing.slug,
        success: false,
        error: err.message
      });
    }
  }

  return summary;
}
