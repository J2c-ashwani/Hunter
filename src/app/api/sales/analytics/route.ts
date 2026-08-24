/**
 * GET /api/sales/analytics
 * Dashboard analytics data including metrics, revenue, and recent events
 */
import { NextRequest, NextResponse } from 'next/server';
import { getDb } from '@/lib/db';
import { validateApiAuth } from '@/lib/auth/session';

export async function GET(req: NextRequest) {
  try {
    const auth = await validateApiAuth(req);
    if (!auth.authenticated) {
      return NextResponse.json({ error: auth.error }, { status: 401 });
    }

    const db = getDb();
    const today = new Date().toISOString().slice(0, 10);
    
    // Fetch daily metrics
    const metrics = await db.queryOne(
      'SELECT * FROM sales_daily_metrics WHERE date = ?',
      [today]
    ) || {
      prospects_discovered: 0,
      prospects_qualified: 0,
      active_conversations: 0,
      checkout_starts: 0,
      confirmed_sales: 0
    };

    // Derived Revenue summary
    const revenueSummary = await db.queryOne(`
      SELECT 
        COALESCE(SUM(amount_usd), 0) as gross_revenue,
        COALESCE(SUM(fee_usd), 0) as fees,
        COALESCE(SUM(net_usd), 0) as net_revenue
      FROM sales_revenue_events 
      WHERE event_type = 'CONFIRMED_REVENUE'
    `);

    // Cost (Stub for AI cost)
    const costSummary = await db.queryOne(`
      SELECT COALESCE(SUM(cost_usd), 0) as ai_cost 
      FROM sales_ai_operations_log 
      WHERE DATE(timestamp) = ?
    `, [today]) || { ai_cost: 0 };

    // Recent events
    const recentEvents = await db.query(`
      SELECT * FROM sales_revenue_events 
      ORDER BY timestamp DESC 
      LIMIT 5
    `);

    return NextResponse.json({
      metrics,
      revenue: {
        ...revenueSummary,
        ai_cost: costSummary.ai_cost,
        net_contribution: (revenueSummary?.net_revenue || 0) - (costSummary.ai_cost || 0)
      },
      recentEvents
    });
  } catch (error: any) {
    console.error('[Sales Analytics API]', error);
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
}
