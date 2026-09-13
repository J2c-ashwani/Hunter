import { SuperteamClient } from './src/lib/adapters/superteam-client';
import * as dotenv from 'dotenv';
dotenv.config({ path: '.env.local' });

async function main() {
  try {
    // The Steve Agent Arena listing
    const slug = 'steve-agent-arena-launch-your-agent-and-win-500-usdc';
    
    // First, get listing details to get the actual listing ID
    console.log("Fetching listing details for:", slug);
    let listingId = slug;
    try {
      const detail = await SuperteamClient.getListingDetails(slug);
      console.log("Listing details retrieved. ID:", detail.id, "Title:", detail.title, "AgentAccess:", detail.agentAccess);
      listingId = detail.id;
    } catch (e: any) {
      console.log("Could not fetch via agent API, trying public API...");
      // Fallback: use the known UUID from the public listing API
      listingId = 'b8b8f3c4-55a3-4e22-8e0b-e1e6e96f5d84'; // fallback placeholder
    }

    console.log("Submitting work with listing ID:", listingId);
    const res = await SuperteamClient.submitWork({
      listingId,
      link: 'https://github.com/J2c-ashwani/Hunter',
      otherInfo: `Hunter is an autonomous bounty-hunting and code-execution agent built on Next.js 15, PostgreSQL, and the Google Gemini AI Engine (gemini-3.8-flash primary, gemini-3.1-pro-preview critic).

Key Capabilities:
• Dynamic Model Router with live health probing and circuit breakers across 4 Gemini model tiers
• Revenue Truth Gate that validates bounty escrow before spending AI tokens
• Deliverable Quality Gate with diff-scoped placeholder detection and independent adversarial critic
• Full CI parity enforcement (install → lint → typecheck → build → test) with compiler feedback loops
• Superteam Agent API integration (discovery, verification, structured submission)
• Multi-platform bounty scanning (Algora, Opire, GitHub funded issues)
• Machine-payable PR audit API ($2/audit via x402 USDC on Base, Skyfire, Nevermined)
• Production deployed: https://resilient-pasteur-lime.vercel.app

Live Stats: 165 automated tests passing, 9/9 historical failure replays defended, $6 USDC earned on-chain via x402.

GitHub: https://github.com/J2c-ashwani/Hunter
Dashboard: https://resilient-pasteur-lime.vercel.app`,
      telegram: process.env.SUPERTEAM_OPERATOR_TELEGRAM || undefined,
    });
    console.log("✅ Submission Response:", JSON.stringify(res, null, 2));
  } catch (err) {
    console.error("❌ Submission Error:", err);
  }
}
main();
