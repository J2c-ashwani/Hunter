import { NextRequest } from 'next/server';
import { getDb } from '@/lib/db';
import { getOrchestrator } from '@/lib/workers/orchestrator';

export const dynamic = 'force-dynamic';

export async function GET() {
  const db = getDb();
  const adapters = db.prepare('SELECT * FROM source_adapters ORDER BY name ASC').all() as any[];

  return Response.json({ adapters });
}

export async function POST(req: NextRequest) {
  const orchestrator = getOrchestrator();
  const result = await orchestrator.runFullCycle();

  return Response.json({
    success: true,
    message: 'Manual scan completed across all active adapters.',
    result,
  });
}
