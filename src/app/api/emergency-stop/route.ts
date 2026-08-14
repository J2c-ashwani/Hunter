import { NextRequest, NextResponse } from 'next/server';
import { EmergencyStopManager } from '@/lib/engine/emergency';
import { validateApiAuth } from '@/lib/auth/session';

export const dynamic = 'force-dynamic';

export async function GET() {
  const active = EmergencyStopManager.isEmergencyStopActive();
  return NextResponse.json({ emergencyStop: active });
}

export async function POST(req: NextRequest) {
  const auth = validateApiAuth(req, { allowEmergencyKey: true });
  if (!auth.authenticated) {
    return NextResponse.json({ error: auth.error || 'Unauthorized to modify emergency stop state.' }, { status: 401 });
  }

  const body = await req.json().catch(() => ({}));
  const active = Boolean(body.active);
  const reason = body.reason || `Emergency stop state change triggered by ${auth.actor}`;

  const result = EmergencyStopManager.setEmergencyStop(active, reason, 'OWNER');
  return NextResponse.json({ success: true, emergencyStop: result, actor: auth.actor });
}
