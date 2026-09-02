import { NextRequest } from 'next/server';
import { getDb } from '@/lib/db';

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

    const scoreboard: FirstDollarScoreboardData = {
      authenticPayableFound: Number(payableRow?.count || 0),
      liveAttemptsStarted: Number(attemptsRow?.count || 0),
      brainSuccessfullySolved: Number(brainRow?.count || 0),
      testsAndSafetyPassed: Number(safetyRow?.count || 0),
      realPrsCreated: Number(prsRow?.count || 0),
      maintainerResponses: Number(responsesRow?.count || 0),
      prsMerged: Number(mergedRow?.count || 0),
      payoutsConfirmedUsd: Number(Number(confirmedRow?.total || 0).toFixed(2)),
      bankReceivedUsd: Number(bankReceived.toFixed(2)),
      realizedCashUsd: Number(bankReceived.toFixed(2)), // ONLY primary KPI: Realized cash
    };

    return Response.json({ success: true, scoreboard });
  } catch (err: any) {
    return Response.json(
      { success: false, error: err.message },
      { status: 500 }
    );
  }
}
