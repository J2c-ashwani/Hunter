import { NextRequest } from 'next/server';
import { getDb } from '@/lib/db';

export const dynamic = 'force-dynamic';

export async function GET(req: NextRequest) {
  const db = getDb();
  const { searchParams } = new URL(req.url);
  const limit = parseInt(searchParams.get('limit') || '100', 10);

  const logs = db.prepare(`
    SELECT * FROM audit_logs
    ORDER BY timestamp DESC
    LIMIT ?
  `).all(limit) as any[];

  return Response.json({
    logs: logs.map((l) => ({
      id: l.id,
      timestamp: l.timestamp,
      workerName: l.worker_name,
      action: l.action,
      targetId: l.target_id,
      actor: l.actor,
      policyCheckResult: l.policy_check_result,
      reason: l.reason,
      metadata: JSON.parse(l.metadata || '{}'),
    })),
  });
}
