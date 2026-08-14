import { NextRequest } from 'next/server';
import { getDb } from '@/lib/db';
import { EmpiricalMetricsEngine } from '@/lib/engine/empirical-metrics';

export const dynamic = 'force-dynamic';

export async function GET() {
  const db = getDb();
  const funnelStats = EmpiricalMetricsEngine.calculateFunnel();

  // Fetch 30 days of metrics
  const dailyMetrics = db.prepare(`
    SELECT * FROM daily_metrics
    ORDER BY date DESC
    LIMIT 30
  `).all() as any[];

  // Category yield breakdown
  const categoryStats = db.prepare(`
    SELECT category, COUNT(*) as count, SUM(reward_amount) as total_value, AVG(money_per_minute) as avg_rate
    FROM opportunities
    WHERE status IN ('READY', 'COMPLETED', 'PAYOUT_PENDING', 'PAYOUT_CONFIRMED')
    GROUP BY category
  `).all() as any[];

  // Rejection reasons breakdown
  const rejectionStats = db.prepare(`
    SELECT status, COUNT(*) as count
    FROM opportunities
    WHERE status IN ('REJECTED', 'SCAM_SUSPECTED', 'INELIGIBLE', 'CASH_REQUIRED', 'EXPIRED')
    GROUP BY status
  `).all() as any[];

  // Calculate totals
  let totalCaptured30d = 0;
  let totalOpportunitiesFound = 0;
  let totalScamsRejected = 0;
  let nonZeroDays = 0;

  for (const d of dailyMetrics) {
    totalCaptured30d += d.cash_captured_today_usd;
    totalOpportunitiesFound += d.opportunities_found;
    totalScamsRejected += d.scams_rejected;
    if (d.cash_captured_today_usd > 0) nonZeroDays += 1;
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
