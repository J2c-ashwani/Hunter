import { NextRequest } from 'next/server';
import { getDb } from '@/lib/db';
import { EmpiricalMetricsEngine } from '@/lib/engine/empirical-metrics';

export const dynamic = 'force-dynamic';

export async function GET() {
  const db = getDb();
  const funnelStats = await EmpiricalMetricsEngine.calculateFunnel();

  // Fetch 30 days of metrics
  const dailyMetrics = await db.query(`
    SELECT * FROM daily_metrics
    ORDER BY date DESC
    LIMIT 30
  `);

  // Category yield breakdown
  const categoryStats = await db.query(`
    SELECT category, COUNT(*) as count, SUM(reward_amount) as total_value, AVG(money_per_minute) as avg_rate
    FROM opportunities
    WHERE status IN ('READY', 'COMPLETED', 'PAYOUT_PENDING', 'PAYOUT_CONFIRMED')
    GROUP BY category
  `);

  // Rejection reasons breakdown
  const rejectionStats = await db.query(`
    SELECT status, COUNT(*) as count
    FROM opportunities
    WHERE status IN ('REJECTED', 'SCAM_SUSPECTED', 'INELIGIBLE', 'CASH_REQUIRED', 'EXPIRED')
    GROUP BY status
  `);

  // Calculate totals
  let totalCaptured30d = 0;
  let totalOpportunitiesFound = 0;
  let totalScamsRejected = 0;
  let nonZeroDays = 0;

  for (const d of dailyMetrics) {
    const cash = Number(d.cash_captured_today_usd) || 0;
    totalCaptured30d += cash;
    totalOpportunitiesFound += Number(d.opportunities_found) || 0;
    totalScamsRejected += Number(d.scams_rejected) || 0;
    if (cash > 0) nonZeroDays += 1;
  }

  const avgDailyYield = Number((totalCaptured30d / Math.max(1, dailyMetrics.length)).toFixed(2));

  return Response.json({
    metrics: dailyMetrics.reverse(), // Ascending date order for charts
    categoryStats,
    rejectionStats,
    funnelStats,
    summary: {
      totalCaptured30d: Number(totalCaptured30d.toFixed(2)),
      avgDailyYield,
      benchmarkTarget: 100.0,
      totalOpportunitiesFound,
      totalScamsRejected,
      activeDays: dailyMetrics.length,
      profitableDaysCount: nonZeroDays,
      economicViabilityStatus: totalCaptured30d > 0 ? 'VALIDATED_PROFITABLE' : 'ZERO_YIELD',
    },
  });
}
