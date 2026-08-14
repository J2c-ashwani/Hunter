import { NextRequest } from 'next/server';
import { EmergencyStopManager } from '@/lib/engine/emergency';

export const dynamic = 'force-dynamic';

export async function GET() {
  const active = EmergencyStopManager.isEmergencyStopActive();
  return Response.json({ emergencyStop: active });
}

export async function POST(req: NextRequest) {
  const body = await req.json().catch(() => ({}));
  const active = Boolean(body.active);
  const reason = body.reason || 'Owner triggered emergency stop state change';

  const result = EmergencyStopManager.setEmergencyStop(active, reason, 'OWNER');
  return Response.json({ success: true, emergencyStop: result });
}
