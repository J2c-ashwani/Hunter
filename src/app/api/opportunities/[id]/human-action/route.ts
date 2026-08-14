import { NextRequest, NextResponse } from 'next/server';
import { getDb } from '@/lib/db';
import { ExecutionWorker } from '@/lib/workers/execution';
import { validateApiAuth } from '@/lib/auth/session';
import { randomUUID } from 'crypto';

export const dynamic = 'force-dynamic';

export async function POST(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const auth = validateApiAuth(req);
  if (!auth.authenticated) {
    return NextResponse.json({ error: auth.error || 'Unauthorized to submit human verification.' }, { status: 401 });
  }

  const { id } = await context.params;
  const body = await req.json().catch(() => ({}));
  const db = getDb();
  const now = new Date().toISOString();

  const opp = await db.queryOne('SELECT * FROM opportunities WHERE id = ?', [id]);
  if (!opp) {
    return NextResponse.json({ error: 'Opportunity not found' }, { status: 404 });
  }

  if (opp.status !== 'HUMAN_REQUIRED') {
    return NextResponse.json({ error: 'Opportunity does not require human action. Current status: ' + opp.status }, { status: 400 });
  }

  // Record audit log for human intervention
  await db.execute(`
    INSERT INTO audit_logs (
      id, timestamp, worker_name, action, target_id, actor, policy_check_result, reason, metadata
    ) VALUES (?, ?, 'HumanInTheLoop', 'OWNER_VERIFICATION_SUBMITTED', ?, 'OWNER', 'PASS', ?, ?)
  `, [
    `audit-${randomUUID().slice(0, 8)}`,
    now,
    id,
    'Owner verified identity declaration and authorized execution.',
    JSON.stringify({ ...body, authenticatedActor: auth.actor })
  ]);

  // Transition opportunity state from HUMAN_REQUIRED -> READY (with automation approved for this action)
  await db.execute(`
    UPDATE opportunities
    SET status = 'READY',
        automation_status = 'AUTOMATION_ALLOWED',
        status_reason = 'Owner verified identity declaration manually. Ready for claim execution.',
        human_action_required_reason = NULL,
        updated_at = ?
    WHERE id = ?
  `, [now, id]);

  // Automatically execute claim now that human verification is provided
  const executionWorker = new ExecutionWorker();
  const claimResult = await executionWorker.executeClaim(id);

  return NextResponse.json({
    success: true,
    message: 'Human verification received. Claim submitted successfully.',
    claimResult,
  });
}
