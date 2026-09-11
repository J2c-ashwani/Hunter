/**
 * GET /api/sales/analytics
 * Dashboard analytics data including metrics, revenue, and recent events
 */
import { NextRequest, NextResponse } from 'next/server';
import { getDb } from '@/lib/db';
import { validateApiAuth } from '@/lib/auth/session';

export async function GET(req: NextRequest) {
  try {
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
        COALESCE(SUM(amount), 0) as gross_revenue,
        COALESCE(SUM(fees), 0) as fees,
        COALESCE(SUM(net_amount), 0) as net_revenue
      FROM sales_revenue_events 
      WHERE event_type = 'CONFIRMED_REVENUE'
    `);

    // Cost (Stub for AI cost)
    let costSummary = { ai_cost: 0 };
    try {
      costSummary = await db.queryOne(`
        SELECT COALESCE(SUM(cost_usd), 0) as ai_cost 
        FROM sales_ai_operations_log 
        WHERE DATE(timestamp) = ?
      `, [today]) || { ai_cost: 0 };
    } catch {
      // Table may not be initialized yet
    }

    // Recent events
    const recentEvents = await db.query(`
      SELECT id, order_id, product_id, provider, event_type, amount, fees, net_amount, currency, created_at, created_at as timestamp 
      FROM sales_revenue_events 
      ORDER BY created_at DESC 
      LIMIT 10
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
