import { NextRequest } from 'next/server';
import { getDb } from '@/lib/db';
import { getOrchestrator } from '@/lib/workers/orchestrator';

export const dynamic = 'force-dynamic';

export async function GET() {
  const startTime = Date.now();
  const db = getDb();
  
  // Database latency check
  let dbStatus = 'HEALTHY';
  try {
    db.prepare('SELECT 1').get();
  } catch (err) {
    dbStatus = 'UNHEALTHY';
  }
  const dbLatencyMs = Date.now() - startTime;

  const orchestrator = getOrchestrator();
  const memUsage = process.memoryUsage();

  return Response.json({
    status: dbStatus === 'HEALTHY' ? 'OK' : 'DEGRADED',
    timestamp: new Date().toISOString(),
    uptimeSeconds: Math.floor(process.uptime()),
    supervisor: {
      isHunting24x7: orchestrator.isHunting(),
      activeWorkerLoops: ['DiscoveryWorker', 'ExecutionWorker', 'PayoutMonitorWorker'],
      recentLogsCount: orchestrator.getRecentLogs().length,
    },
    database: {
      status: dbStatus,
      latencyMs: dbLatencyMs,
      engine: 'better-sqlite3 (WAL Mode)',
    },
    system: {
      nodeVersion: process.version,
      rssMb: Math.round(memUsage.rss / 1024 / 1024),
      heapUsedMb: Math.round(memUsage.heapUsed / 1024 / 1024),
    },
  });
}
