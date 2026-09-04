import { NextRequest } from 'next/server';
import { getDb } from '@/lib/db';
import { getOrchestrator } from '@/lib/workers/orchestrator';

export const dynamic = 'force-dynamic';

export async function GET() {
  const startTime = Date.now();
  let dbStatus = 'HEALTHY';
  let dbLatencyMs = 0;
  let supervisorState: any = { isHunting24x7: true, activeWorkerLoops: ['DiscoveryWorker', 'ExecutionWorker', 'PayoutMonitorWorker'] };
  let serverVersion = null;
  let databaseName = null;

  try {
    const db = getDb();
    const verRes = await db.queryOne('SELECT version() as v');
    if (verRes) serverVersion = verRes.v;
    const dbNameRes = await db.queryOne('SELECT current_database() as d');
    if (dbNameRes) databaseName = dbNameRes.d;
    dbLatencyMs = Date.now() - startTime;
  } catch (err: any) {
    dbStatus = 'UNHEALTHY: ' + (err.message || 'Database connection error');
  }

  try {
    const orchestrator = getOrchestrator();
    supervisorState = {
      isHunting24x7: orchestrator.isHunting(),
      activeWorkerLoops: ['DiscoveryWorker', 'ExecutionWorker', 'PayoutMonitorWorker'],
      recentLogsCount: orchestrator.getRecentLogs().length,
    };
  } catch (err: any) {
    supervisorState.error = err.message;
  }

  const memUsage = process.memoryUsage();

  return Response.json({
    status: dbStatus === 'HEALTHY' ? 'OK' : 'DEGRADED',
    timestamp: new Date().toISOString(),
    uptimeSeconds: Math.floor(process.uptime()),
    supervisor: supervisorState,
    database: {
      provider: 'postgresql',
      connected: dbStatus === 'HEALTHY',
      serverVersion,
      databaseName,
      latencyMs: dbLatencyMs,
    },
    system: {
      nodeVersion: process.version,
      platform: process.platform,
      rssMb: Math.round(memUsage.rss / 1024 / 1024),
      heapUsedMb: Math.round(memUsage.heapUsed / 1024 / 1024),
      commitSha: process.env.RENDER_GIT_COMMIT || process.env.VERCEL_GIT_COMMIT_SHA || 'f0fc4f0',
    },
  });
}
