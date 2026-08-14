import { NextRequest } from 'next/server';
import { getDb } from '@/lib/db';

export const dynamic = 'force-dynamic';

export async function GET(req: NextRequest) {
  const db = getDb();
  const { searchParams } = new URL(req.url);

  const status = searchParams.get('status');
  const category = searchParams.get('category');
  const tier = searchParams.get('tier');
  const search = searchParams.get('search');
  const sortBy = searchParams.get('sortBy') || 'priority_score'; // 'money_per_minute', 'reward_amount', 'priority_score', 'created_at'

  let sql = 'SELECT * FROM opportunities WHERE 1=1';
  const params: any[] = [];

  if (status) {
    sql += ' AND status = ?';
    params.push(status);
  }

  if (category) {
    sql += ' AND category = ?';
    params.push(category);
  }

  if (tier) {
    sql += ' AND priority_tier = ?';
    params.push(tier);
  }

  if (search) {
    sql += ' AND (title LIKE ? OR description LIKE ? OR source_domain LIKE ?)';
    const query = `%${search}%`;
    params.push(query, query, query);
  }

  // Sorting
  switch (sortBy) {
    case 'money_per_minute':
      sql += ' ORDER BY money_per_minute DESC';
      break;
    case 'reward_amount':
      sql += ' ORDER BY reward_amount DESC';
      break;
    case 'created_at':
      sql += ' ORDER BY created_at DESC';
      break;
    case 'priority_score':
    default:
      sql += ' ORDER BY priority_score DESC, money_per_minute DESC';
      break;
  }

  const rows = db.prepare(sql).all(...params) as any[];

  // Convert snake_case to camelCase
  const opportunities = rows.map((r) => ({
    id: r.id,
    title: r.title,
    category: r.category,
    sourceUrl: r.source_url,
    sourceDomain: r.source_domain,
    sourceType: r.source_type,
    description: r.description,
    rewardAmount: r.reward_amount,
    rewardCurrency: r.reward_currency,
    netUsdEquivalent: r.net_usd_equivalent,
    estimatedTimeSeconds: r.estimated_time_seconds,
    cashRequired: r.cash_required,
    negotiationRequired: Boolean(r.negotiation_required),
    purchaseRequired: Boolean(r.purchase_required),
    eligibilityStatus: r.eligibility_status,
    automationStatus: r.automation_status,
    payoutMethod: r.payout_method,
    deadline: r.deadline,
    urgency: r.urgency,
    legitimacyScore: r.legitimacy_score,
    eligibilityScore: r.eligibility_score,
    payoutCertainty: r.payout_certainty,
    riskScore: r.risk_score,
    expectedNetValue: r.expected_net_value,
    moneyPerMinute: r.money_per_minute,
    priorityScore: r.priority_score,
    priorityTier: r.priority_tier,
    status: r.status,
    statusReason: r.status_reason,
    humanActionRequiredReason: r.human_action_required_reason,
    humanActionInstructions: r.human_action_instructions,
    firstSeenAt: r.first_seen_at,
    lastVerifiedAt: r.last_verified_at,
    expiresAt: r.expires_at,
    createdAt: r.created_at,
    updatedAt: r.updated_at,
  }));

  return Response.json({ opportunities, count: opportunities.length });
}
