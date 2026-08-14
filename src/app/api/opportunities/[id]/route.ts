import { NextRequest } from 'next/server';
import { getDb } from '@/lib/db';

export const dynamic = 'force-dynamic';

export async function GET(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const { id } = await context.params;
  const db = getDb();

  const opp = db.prepare('SELECT * FROM opportunities WHERE id = ?').get(id) as any;
  if (!opp) {
    return Response.json({ error: 'Opportunity not found' }, { status: 404 });
  }

  // Fetch Evidence
  const evidence = db.prepare('SELECT * FROM opportunity_evidence WHERE opportunity_id = ?').get(id) as any;

  // Fetch Claims History
  const claims = db.prepare('SELECT * FROM opportunity_claims WHERE opportunity_id = ? ORDER BY executed_at DESC').all(id) as any[];

  // Fetch Audit Logs
  const auditLogs = db.prepare('SELECT * FROM audit_logs WHERE target_id = ? ORDER BY timestamp DESC').all(id) as any[];

  return Response.json({
    opportunity: {
      id: opp.id,
      title: opp.title,
      category: opp.category,
      sourceUrl: opp.source_url,
      sourceDomain: opp.source_domain,
      sourceType: opp.source_type,
      description: opp.description,
      rewardAmount: opp.reward_amount,
      rewardCurrency: opp.reward_currency,
      netUsdEquivalent: opp.net_usd_equivalent,
      estimatedTimeSeconds: opp.estimated_time_seconds,
      cashRequired: opp.cash_required,
      negotiationRequired: Boolean(opp.negotiation_required),
      purchaseRequired: Boolean(opp.purchase_required),
      eligibilityStatus: opp.eligibility_status,
      automationStatus: opp.automation_status,
      payoutMethod: opp.payout_method,
      deadline: opp.deadline,
      urgency: opp.urgency,
      legitimacyScore: opp.legitimacy_score,
      eligibilityScore: opp.eligibility_score,
      payoutCertainty: opp.payout_certainty,
      riskScore: opp.risk_score,
      expectedNetValue: opp.expected_net_value,
      moneyPerMinute: opp.money_per_minute,
      priorityScore: opp.priority_score,
      priorityTier: opp.priority_tier,
      status: opp.status,
      statusReason: opp.status_reason,
      humanActionRequiredReason: opp.human_action_required_reason,
      humanActionInstructions: opp.human_action_instructions,
      firstSeenAt: opp.first_seen_at,
      lastVerifiedAt: opp.last_verified_at,
      expiresAt: opp.expires_at,
      createdAt: opp.created_at,
      updatedAt: opp.updated_at,
    },
    evidence: evidence
      ? {
          id: evidence.id,
          sourceUrl: evidence.source_url,
          termsSnapshotText: evidence.terms_snapshot_text,
          rewardProofText: evidence.reward_proof_text,
          eligibilityCitations: JSON.parse(evidence.eligibility_citations || '[]'),
          automationPermissionCitations: JSON.parse(evidence.automation_permission_citations || '[]'),
          sha256Hash: evidence.sha256_hash,
          capturedAt: evidence.captured_at,
        }
      : null,
    claims,
    auditLogs,
  });
}
