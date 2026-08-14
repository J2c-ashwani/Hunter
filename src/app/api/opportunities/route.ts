import { NextRequest, NextResponse } from 'next/server';
import { getDb } from '@/lib/db';

export const dynamic = 'force-dynamic';

export async function GET(req: NextRequest) {
  const db = getDb();
  const { searchParams } = new URL(req.url);

  const status = searchParams.get('status');
  const category = searchParams.get('category');
  const tier = searchParams.get('tier');
  const search = searchParams.get('search');
  const sortBy = searchParams.get('sortBy') || 'priority_score';

  let sql = 'SELECT * FROM opportunities WHERE 1=1';
  const params: any[] = [];

  if (status) {
    if (status === 'HUMAN_REQUIRED') {
      sql += " AND (status = 'HUMAN_REQUIRED' OR automation_status = 'AUTOMATION_PROHIBITED')";
    } else if (status === 'READY') {
      sql += " AND status = 'READY' AND automation_status = 'AUTOMATION_ALLOWED'";
    } else {
      sql += ' AND status = ?';
      params.push(status);
    }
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
    rewardAmount: Number(r.reward_amount),
    rewardCurrency: r.reward_currency,
    netUsdEquivalent: Number(r.net_usd_equivalent),
    estimatedTimeSeconds: r.estimated_time_seconds,
    cashRequired: Number(r.cash_required),
    negotiationRequired: Boolean(r.negotiation_required),
    purchaseRequired: Boolean(r.purchase_required),
    eligibilityStatus: r.eligibility_status,
    automationStatus: r.automation_status,
    payoutMethod: r.payout_method,
    payoutPurposeCode: r.payout_purpose_code || 'P0802',
    externalSubmissionEndpoint: r.external_submission_endpoint,
    externalReference: r.external_reference,
    payoutTransactionId: r.payout_transaction_id,
    deadline: r.deadline,
    urgency: r.urgency,
    legitimacyScore: Number(r.legitimacy_score),
    eligibilityScore: Number(r.eligibility_score),
    payoutCertainty: Number(r.payout_certainty),
    riskScore: Number(r.risk_score),
    expectedNetValue: Number(r.expected_net_value),
    moneyPerMinute: Number(r.money_per_minute),
    priorityScore: Number(r.priority_score),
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

  return NextResponse.json({
    count: opportunities.length,
    opportunities,
  });
}
