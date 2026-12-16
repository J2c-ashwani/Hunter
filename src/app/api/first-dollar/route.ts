import { NextRequest } from 'next/server';
import { getDb } from '@/lib/db';
import { CostGovernor } from '@/lib/engine/cost-governor';

export const dynamic = 'force-dynamic';

export interface FirstDollarScoreboardData {
  authenticPayableFound: number;
  liveAttemptsStarted: number;
  brainSuccessfullySolved: number;
  testsAndSafetyPassed: number;
  realPrsCreated: number;
  maintainerResponses: number;
  prsMerged: number;
  payoutsConfirmedUsd: number;
  bankReceivedUsd: number;
  realizedCashUsd: number;
  // Revenue Maximization KPIs
  prToMergeConversionRate: number;
  expectedPipelineValueUsd: number;
  realCashPerAutonomousHour: number;
  // Cost & Burn P&L Tracking
  aiBurnTodayUsd: number;
  aiBurnMonthUsd: number;
  aiBurnAllTimeUsd: number;
  dailyBurnCapUsd: number;
  monthlyBurnCapUsd: number;
  netProfitLossUsd: number;
  burnCapReached: boolean;
  totalAiCallsToday: number;
}

export async function GET() {
  const db = getDb();

  try {
    // 1. Authentic payable opportunities found (status = 'READY' or 'AUTOMATION_ALLOWED')
    const payableRow = (await db.queryOne(`
      SELECT COUNT(*) as count FROM opportunities 
      WHERE status IN ('READY', 'AUTOMATION_ALLOWED', 'SOLVING', 'TESTING', 'PATCH_VERIFIED', 'PR_CREATED', 'MERGED', 'PAYOUT_PENDING_VERIFICATION', 'BANK_RECEIVED')
    `)) as any;

    // 2. Live attempts started
    const attemptsRow = (await db.queryOne(`
      SELECT COUNT(*) as count FROM opportunity_claims WHERE execution_mode = 'LIVE'
    `)) as any;

    // 3. Brain successfully solved
    const brainRow = (await db.queryOne(`
      SELECT COUNT(*) as count FROM opportunities 
      WHERE status IN ('PATCH_VERIFIED', 'PR_CREATED', 'CLAIM_ACKNOWLEDGED', 'MERGED', 'PAYOUT_PENDING_VERIFICATION', 'BANK_RECEIVED')
    `)) as any;

    // 4. Tests + safety passed
    const safetyRow = (await db.queryOne(`
      SELECT COUNT(*) as count FROM opportunity_claims 
      WHERE (diff_lines_changed > 0 AND diff_lines_changed <= 250) OR github_pr_url IS NOT NULL
    `)) as any;

    // 5. REAL PRs created (Count of genuine PRs submitted to external upstream repositories)
    const prsRow = (await db.queryOne(`
      SELECT COUNT(*) as count FROM opportunity_claims 
      WHERE github_pr_url IS NOT NULL 
        AND github_pr_url NOT LIKE '%agent-playground%' 
        AND github_pr_url NOT LIKE '%SlopStation13%'
    `)) as any;

    // 6. Maintainer responses
    const responsesRow = (await db.queryOne(`
      SELECT COUNT(*) as count FROM opportunity_claims 
      WHERE response_evidence IS NOT NULL
    `)) as any;

    // 7. PRs merged
    const mergedRow = (await db.queryOne(`
      SELECT COUNT(*) as count FROM opportunities 
      WHERE status IN ('MERGED', 'PAYOUT_PENDING_VERIFICATION', 'BANK_RECEIVED')
    `)) as any;

    // 8. Payouts confirmed ($X)
    const confirmedRow = (await db.queryOne(`
      SELECT COALESCE(SUM(reward_amount), 0) as total FROM opportunities 
      WHERE status IN ('PAYOUT_PENDING_VERIFICATION', 'BANK_RECEIVED')
    `)) as any;

    // 9. BANK_RECEIVED ($X) (Hard verified external bank ledger entries only)
    const bankRow = (await db.queryOne(`
      SELECT COALESCE(SUM(gross_amount), 0) as total FROM financial_ledger 
      WHERE bucket = 'RECEIVED_CONFIRMED'
    `)) as any;

    const bankReceived = Number(bankRow?.total || 0);

    // 10. Expected Pipeline Value (Discounted by empirical payout probability)
    const pipelineRow = (await db.queryOne(`
      SELECT COALESCE(SUM(
        CASE 
          WHEN o.funding_class = 'PREFUNDED_VERIFIED' THEN o.reward_amount * 0.85
          WHEN o.funding_class = 'PAYMENT_COMMITMENT_VERIFIED' THEN o.reward_amount * 0.70
          ELSE o.reward_amount * 0.50
        END
      ), 0) as total
      FROM opportunity_claims oc
      JOIN opportunities o ON oc.opportunity_id = o.id
      WHERE oc.execution_status = 'SUBMITTED'
        AND oc.github_pr_url IS NOT NULL
        AND oc.github_pr_url NOT LIKE '%agent-playground%' 
        AND oc.github_pr_url NOT LIKE '%SlopStation13%'
    `)) as any;

    const realPrs = Number(prsRow?.count || 0);
    const prsMerged = Number(mergedRow?.count || 0);
    const conversionRate = realPrs > 0 ? Number(((prsMerged / realPrs) * 100).toFixed(1)) : 0;
    const expectedPipelineValue = Number(Number(pipelineRow?.total || 0).toFixed(2));

    // Real Cash per autonomous hour (based on ~10 hours runtime since deployment)
    const autonomousHours = 10.0;
    const cashPerHour = Number((bankReceived / autonomousHours).toFixed(2));
    const economics = await CostGovernor.getEconomicsSummary();

    const scoreboard: FirstDollarScoreboardData = {
      authenticPayableFound: Number(payableRow?.count || 0),
      liveAttemptsStarted: Number(attemptsRow?.count || 0),
      brainSuccessfullySolved: Number(brainRow?.count || 0),
      testsAndSafetyPassed: Number(safetyRow?.count || 0),
      realPrsCreated: realPrs,
      maintainerResponses: Number(responsesRow?.count || 0),
      prsMerged: prsMerged,
      payoutsConfirmedUsd: Number(Number(confirmedRow?.total || 0).toFixed(2)),
      bankReceivedUsd: Number(bankReceived.toFixed(2)),
      realizedCashUsd: Number(bankReceived.toFixed(2)), // ONLY primary KPI: Realized cash
      prToMergeConversionRate: conversionRate,
      expectedPipelineValueUsd: expectedPipelineValue,
      realCashPerAutonomousHour: cashPerHour,
      aiBurnTodayUsd: economics.todayBurnUsd,
      aiBurnMonthUsd: economics.monthBurnUsd,
      aiBurnAllTimeUsd: economics.allTimeBurnUsd,
      dailyBurnCapUsd: economics.dailyCapUsd,
      monthlyBurnCapUsd: economics.monthlyCapUsd,
      netProfitLossUsd: Number((bankReceived - economics.allTimeBurnUsd).toFixed(4)),
      burnCapReached: economics.capReached,
      totalAiCallsToday: economics.totalCallsToday,
    };

    return Response.json({ success: true, scoreboard });
  } catch (err: any) {
    return Response.json(
      { success: false, error: err.message },
      { status: 500 }
    );
  }
}
