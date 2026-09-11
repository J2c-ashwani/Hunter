/**
 * GET /api/sales/revenue
 * Immutable revenue event log API
 */
import { NextRequest, NextResponse } from 'next/server';
import { getDb } from '@/lib/db';
import { validateApiAuth } from '@/lib/auth/session';

export async function GET(req: NextRequest) {
  try {
    const db = getDb();
    const events = await db.query('SELECT * FROM sales_revenue_events ORDER BY timestamp DESC LIMIT 100');
    
    const summary = await db.queryOne(`
      SELECT 
        COALESCE(SUM(CASE WHEN event_type = 'CONFIRMED_REVENUE' THEN amount_usd ELSE 0 END), 0) as gross_revenue,
        COALESCE(SUM(CASE WHEN event_type = 'REFUND' THEN amount_usd ELSE 0 END), 0) as refunds,
        COALESCE(SUM(CASE WHEN event_type = 'CHARGEBACK' THEN amount_usd ELSE 0 END), 0) as chargebacks,
        COALESCE(SUM(net_usd), 0) as net_revenue
      FROM sales_revenue_events
    `) || {
      gross_revenue: 0,
      refunds: 0,
      chargebacks: 0,
      net_revenue: 0,
    };

    return NextResponse.json({ events: events || [], summary });
  } catch (error: any) {
    console.error('[Sales Revenue API GET]', error);
    return NextResponse.json({
      events: [],
      summary: { gross_revenue: 0, refunds: 0, chargebacks: 0, net_revenue: 0 },
      error: error.message
    }, { status: 500 });
  }
}
