import { NextRequest, NextResponse } from 'next/server';
import { EmergencyStopManager } from '@/lib/engine/emergency';
import { validateApiAuth } from '@/lib/auth/session';

export const dynamic = 'force-dynamic';

export async function GET() {
  const active = await EmergencyStopManager.isExecutionEmergencyStopActive();
  return NextResponse.json({ executionEmergencyStop: active });
}

export async function POST(req: NextRequest) {
  const auth = validateApiAuth(req, { allowEmergencyKey: true });
  if (!auth.authenticated) {
    return NextResponse.json({ error: auth.error || 'Unauthorized to modify emergency stop state.' }, { status: 401 });
  }

  const body = await req.json().catch(() => ({}));
  
  if (body.active === undefined || body.active === null) {
    return NextResponse.json({ error: 'active field is required (true or false)' }, { status: 400 });
  }
  
  const active = Boolean(body.active);
  const reason = body.reason || `Emergency stop state change triggered by ${auth.actor}`;

  const result = await EmergencyStopManager.setEmergencyStop(active, reason, 'OWNER');
  return NextResponse.json({ success: true, executionEmergencyStop: result, actor: auth.actor });
}
