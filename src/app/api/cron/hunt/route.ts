import { NextRequest } from 'next/server';
import { getOrchestrator } from '@/lib/workers/orchestrator';

export const dynamic = 'force-dynamic';
export const maxDuration = 60;

export async function GET(req: NextRequest) {
  try {
    const orchestrator = getOrchestrator();
    const result = await orchestrator.runFullCycle();
    return Response.json({
      success: true,
      timestamp: new Date().toISOString(),
      result,
    });
  } catch (err: any) {
    return Response.json(
      { success: false, error: err.message },
      { status: 500 }
    );
  }
}

export async function POST(req: NextRequest) {
  return GET(req);
}
