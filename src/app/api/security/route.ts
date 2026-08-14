import { NextRequest } from 'next/server';
import { getDb } from '@/lib/db';

export const dynamic = 'force-dynamic';

export async function GET() {
  const db = getDb();
  const events = await db.query(`
    SELECT * FROM security_events
    ORDER BY timestamp DESC
    LIMIT 100
  `) as any[];

  return Response.json({
    events: events.map((e) => ({
      id: e.id,
      timestamp: e.timestamp,
      severity: e.severity,
      eventType: e.event_type,
      sourceDomain: e.source_domain,
      details: e.details,
      sanitizedPayloadSummary: e.sanitized_payload_summary,
    })),
  });
}
