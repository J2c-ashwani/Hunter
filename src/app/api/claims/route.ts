import { NextRequest, NextResponse } from 'next/server';
import { getDb } from '@/lib/db';

export const dynamic = 'force-dynamic';

export async function GET() {
  const db = getDb();
  try {
    const claims = await db.query(`
      SELECT 
        oc.id, 
        oc.opportunity_id, 
        oc.execution_status, 
        oc.github_pr_url, 
        oc.github_pr_number, 
        oc.commit_sha, 
        oc.executed_at, 
        oc.error_message, 
        oc.revision_count,
        o.title, 
        o.reward_amount, 
        o.category, 
        o.source_domain, 
        o.source_url, 
        o.payout_method
      FROM opportunity_claims oc
      JOIN opportunities o ON oc.opportunity_id = o.id
      ORDER BY oc.executed_at DESC
    `);

    return NextResponse.json({ success: true, claims });
  } catch (err: any) {
    return NextResponse.json({ success: false, error: err.message, claims: [] }, { status: 500 });
  }
}
