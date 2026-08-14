import { NextRequest } from 'next/server';
import { getDb } from '@/lib/db';
import { getOrchestrator } from '@/lib/workers/orchestrator';

export const dynamic = 'force-dynamic';

export async function GET() {
  const startTime = Date.now();
  let dbStatus = 'HEALTHY';
  let dbLatencyMs = 0;
  let supervisorState: any = { isHunting24x7: true, activeWorkerLoops: ['DiscoveryWorker', 'ExecutionWorker', 'PayoutMonitorWorker'] };

  try {
    const db = getDb();
    db.prepare('SELECT 1').get();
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
      status: dbStatus,
      latencyMs: dbLatencyMs,
      environment: process.env.DATABASE_URL ? 'PostgreSQL (Supabase)' : 'SQLite (/tmp / WAL)',
    },
    system: {
      nodeVersion: process.version,
      platform: process.platform,
      rssMb: Math.round(memUsage.rss / 1024 / 1024),
      heapUsedMb: Math.round(memUsage.heapUsed / 1024 / 1024),
    },
  });
}
