import { NextRequest } from 'next/server';
import { getOrchestrator } from '@/lib/workers/orchestrator';
import { getDb } from '@/lib/db';

export const dynamic = 'force-dynamic';

export async function GET(req: NextRequest) {
  const orchestrator = getOrchestrator();
  const db = getDb();

  // Combine memory orchestrator logs with database audit logs
  let dbLogs: any[] = [];
  try {
    const rawAudit = db.prepare(`
      SELECT id, timestamp, worker_name as worker, action || ': ' || COALESCE(reason, '') as message,
             CASE WHEN policy_check_result = 'PASS' THEN 'SUCCESS' ELSE 'WARN' END as type
      FROM audit_logs
      ORDER BY timestamp DESC
      LIMIT 20
    `).all() as any[];
    dbLogs = rawAudit;
  } catch (err) {
    // Ignore db fallback error
  }

  const memoryLogs = orchestrator.getRecentLogs();
  const combinedLogs = [...memoryLogs, ...dbLogs].slice(0, 50);

  // If regular JSON request, return recent logs
  if (req.headers.get('accept') !== 'text/event-stream') {
    return Response.json({
      isHunting: orchestrator.isHunting(),
      logs: combinedLogs,
    });
  }

  // Otherwise stream SSE
  const stream = new ReadableStream({
    start(controller) {
      const encoder = new TextEncoder();

      // Send initial connection packet
      controller.enqueue(
        encoder.encode(`data: ${JSON.stringify({
          id: 'init',
          timestamp: new Date().toISOString(),
          worker: 'System',
          message: 'Real-time telemetry stream connected. 24/7 scanning active.',
          type: 'INFO',
        })}\n\n`)
      );

      // Send latest database logs if available
      for (const log of dbLogs.slice(0, 5)) {
        controller.enqueue(encoder.encode(`data: ${JSON.stringify(log)}\n\n`));
      }

      // Subscribe to live logs
      const unsubscribe = orchestrator.subscribe((log) => {
        try {
          controller.enqueue(encoder.encode(`data: ${JSON.stringify(log)}\n\n`));
        } catch (err) {
          // Client disconnected
        }
      });

      req.signal.addEventListener('abort', () => {
        unsubscribe();
      });
    },
  });

  return new Response(stream, {
    headers: {
      'Content-Type': 'text/event-stream',
      'Cache-Control': 'no-cache, no-transform',
      Connection: 'keep-alive',
    },
  });
}
