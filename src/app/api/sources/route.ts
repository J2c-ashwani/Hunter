import { NextRequest, NextResponse } from 'next/server';
import { getDb } from '@/lib/db';
import { getOrchestrator } from '@/lib/workers/orchestrator';
import { validateApiAuth } from '@/lib/auth/session';

export const dynamic = 'force-dynamic';

export async function GET() {
  const db = getDb();
  const adapters = db.prepare('SELECT * FROM source_adapters ORDER BY name ASC').all() as any[];

  return NextResponse.json({ adapters });
}

export async function POST(req: NextRequest) {
  const auth = validateApiAuth(req, { allowWorkerSecret: true });
  if (!auth.authenticated) {
    return NextResponse.json({ error: auth.error || 'Unauthorized to trigger manual source adapter scan.' }, { status: 401 });
  }

  const orchestrator = getOrchestrator();
  const result = await orchestrator.runFullCycle();

  return NextResponse.json({
    success: true,
    message: 'Manual scan completed across all active adapters.',
    result,
    triggeredBy: auth.actor,
  });
}
