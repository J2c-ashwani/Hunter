import { NextRequest } from 'next/server';
import { getOrchestrator } from '@/lib/workers/orchestrator';

export const dynamic = 'force-dynamic';

export async function GET(req: NextRequest) {
  const orchestrator = getOrchestrator();

  // If regular JSON request, return recent logs
  if (req.headers.get('accept') !== 'text/event-stream') {
    return Response.json({
      isHunting: orchestrator.isHunting(),
      logs: orchestrator.getRecentLogs(),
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
          message: 'Real-time telemetry stream connected.',
          type: 'INFO',
        })}\n\n`)
      );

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
