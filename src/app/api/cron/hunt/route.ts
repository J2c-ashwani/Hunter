import { NextRequest } from 'next/server';
import { DiscoveryWorker } from '@/lib/workers/discovery';
import { ExecutionWorker } from '@/lib/workers/execution';
import { PayoutMonitorWorker } from '@/lib/workers/payout-monitor';
import { getDb } from '@/lib/db';
import { runSuperteamMonitor } from '@/lib/workers/superteam-monitor';

export const dynamic = 'force-dynamic';
export const maxDuration = 60;

export async function GET(req: NextRequest) {
  try {
    const discoveryWorker = new DiscoveryWorker();
    const executionWorker = new ExecutionWorker();
    const payoutWorker = new PayoutMonitorWorker();

    const db = getDb();
    
    // 0. Superteam Monitor (Fast Track)
    const superteamMonitorSummary = await runSuperteamMonitor().catch(e => {
      console.error('[Cron Hunt] Superteam Monitor failed:', e);
      return { error: e.message };
    });

    // 1. Discovery Phase
    const discovery = await discoveryWorker.runDiscoveryCycle();

    // 2. Execution Phase (Autonomous-first for READY opportunities)
    const settings = await db.queryOne('SELECT research_enabled, execution_emergency_stop, auto_execution_enabled FROM system_settings LIMIT 1') as any;
    const executionHalted = Boolean(settings?.execution_emergency_stop);
    const isAutoExecutionActive = Boolean(settings?.auto_execution_enabled);

    const executionResults: any[] = [];
    if (!executionHalted && isAutoExecutionActive) {
      const readyOpps = await db.query(`
        SELECT id, title, reward_amount, priority_score, priority_tier, payout_method, payout_purpose_code
        FROM opportunities
        WHERE status = 'READY'
          AND automation_status = 'AUTOMATION_ALLOWED'
          AND cash_required = 0
        ORDER BY priority_score DESC
        LIMIT 3
      `) as any[];

      for (const opp of readyOpps) {
        const res = await executionWorker.executeClaim(opp.id);
        executionResults.push({ oppId: opp.id, title: opp.title, res });
      }
    }

    // 3. Payout Reconciliation Phase
    const payout = await payoutWorker.runReconciliationCycle();

    return Response.json({
      success: true,
      timestamp: new Date().toISOString(),
      superteamMonitor: superteamMonitorSummary,
      discovery,
      execution: executionResults,
      payout,
    });
  } catch (err: any) {
    console.error('[Cron Hunt Error]', err);
    return Response.json(
      { success: false, error: err.message, stack: err.stack },
      { status: 500 }
    );
  }
}

export async function POST(req: NextRequest) {
  return GET(req);
}
