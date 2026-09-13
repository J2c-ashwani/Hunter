import { NextRequest } from 'next/server';
import { runSuperteamMonitor } from '@/lib/workers/superteam-monitor';

export const dynamic = 'force-dynamic';
export const maxDuration = 60;

export async function GET(req: NextRequest) {
  try {
    const summary = await runSuperteamMonitor();
    return Response.json({
      success: true,
      timestamp: new Date().toISOString(),
      summary,
    });
  } catch (err: any) {
    console.error('[Superteam Monitor Error]', err);
    return Response.json(
      { success: false, error: err.message, stack: err.stack },
      { status: 500 }
    );
  }
}

export async function POST(req: NextRequest) {
  return GET(req);
}
