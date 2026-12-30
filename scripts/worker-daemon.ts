/**
 * Standalone 24/7 Background Worker Supervisor Daemon
 * Runs continuously in cloud VMs / Docker containers independent of the Next.js UI
 * Strategy: AUTONOMOUS-FIRST CASH CAPTURE (Zero-Touch Normal Operation)
 */

import fs from 'fs';
import path from 'path';

// Auto-load .env.local if present
const envLocalPath = path.join(process.cwd(), '.env.local');
if (fs.existsSync(envLocalPath)) {
  const lines = fs.readFileSync(envLocalPath, 'utf8').split('\n');
  for (const line of lines) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith('#')) continue;
    const eqIdx = trimmed.indexOf('=');
    if (eqIdx !== -1) {
      const key = trimmed.slice(0, eqIdx).trim();
      const val = trimmed.slice(eqIdx + 1).trim();
      if (!process.env[key]) process.env[key] = val;
    }
  }
}

import { DiscoveryWorker } from '../src/lib/workers/discovery';
import { ExecutionWorker } from '../src/lib/workers/execution';
import { PayoutMonitorWorker } from '../src/lib/workers/payout-monitor';
import { QueueResilienceManager } from '../src/lib/workers/queue-resilience';
import { PostPRWorker } from '../src/lib/executor/post-pr-worker';
import { PayoutReconciler } from '../src/lib/executor/payout-reconciler';
import { PreSolveGate } from '../src/lib/engine/pre-solve-gate';
import { ProviderReadinessMonitor } from '../src/lib/engine/provider-readiness-monitor';
import { CostGovernor } from '../src/lib/engine/cost-governor';
import { getDb, closeDb } from '../src/lib/db';

console.log('================================================================');
console.log('  RESILIENT PASTEUR: AUTONOMOUS-FIRST CASH CAPTURE DAEMON');
console.log('  Mode: Headless 24/7 Cloud Supervisor (LIVE Experiment Mode)');
console.log('  Primary Path: DISCOVER -> 10-GATE VERIFY -> AUTO-EXECUTE -> AUTO-PAYOUT');
console.log('  Zero-Cash Hard Policy: ACTIVE ($0 Authorized Spending)');
console.log('  Settlement Truth: CONFIRMED_RECEIVED only upon verified rail deposit');
console.log('================================================================');

// Startup Provider Readiness Check (ACTIVE_EXECUTABLE_REVENUE_PROVIDERS >= 1)
ProviderReadinessMonitor.printDashboard();

const discoveryWorker = new DiscoveryWorker();
const executionWorker = new ExecutionWorker();
const payoutWorker = new PayoutMonitorWorker();

let cycleCount = 0;
let lastCycleFailed = false;

async function executeDaemonCycle() {
  lastCycleFailed = false;
  cycleCount++;
  const timestamp = new Date().toISOString();
  const now = timestamp;
  const db = getDb();

  console.log(`\n[${timestamp}] --- Autonomous Cycle #${cycleCount} ---`);

  // Load settings for phase gating
  const settings = await db.queryOne('SELECT research_enabled, execution_emergency_stop, auto_execution_enabled FROM system_settings LIMIT 1') as any;
  const researchEnabled = settings?.research_enabled !== false;
  const executionHalted = Boolean(settings?.execution_emergency_stop);

  try {
    console.log('[Daemon] 0. Running Queue Resilience Check...');
    const recovery = await QueueResilienceManager.recoverStrandedClaims();
    if (recovery.recoveredClaimsCount > 0) {
      console.log(`[Daemon]    Recovered ${recovery.recoveredClaimsCount} stranded claims.`);
    }

    // ── P0: CONVERT EXISTING PRs FIRST ─────────────────────────────
    // Fastest path to cash: converting already-submitted PRs into merges/payouts
    // BEFORE spending time/compute on new discovery.
    console.log('[Daemon] 1. [P0] Monitoring submitted PRs, CI checks, maintainer feedback...');
    const postPrResult = await PostPRWorker.processOpenClaims();
    if (postPrResult.revisionsPushed > 0) {
      console.log(`[Daemon] -> Revisions Pushed to GitHub: ${postPrResult.revisionsPushed}`);
    }
    if (postPrResult.claimsSubmitted > 0) {
      console.log(`[Daemon] -> Provider Claims Submitted: ${postPrResult.claimsSubmitted}`);
    }
    if (postPrResult.mergedCount > 0) {
      console.log(`[Daemon] -> PRs Merged Upstream: ${postPrResult.mergedCount} (advanced to MERGED status)`);
    }

    // ── P0: PAYOUT RECONCILIATION ──────────────────────────────────
    console.log('[Daemon] 2. [P0] Reconciling payment rails...');
    const payoutSettlement = await PayoutReconciler.reconcilePayouts();
    if (payoutSettlement.reconciledCount > 0) {
      console.log(`[Daemon] -> Realized Bank Cash Captured: +$${payoutSettlement.totalBankReceivedUsd.toFixed(2)} USD (BANK_RECEIVED)`);
    }

    const payouts = await payoutWorker.runReconciliationCycle();
    if (payouts.reconciledCount > 0) {
      console.log(`[Daemon] -> Verified Cleared Payouts: ${payouts.reconciledCount} (+$${payouts.totalClearedUsd} USD)`);
    }

    // Phase 2: EXECUTION EMERGENCY STOP — check before discovery & execution
    if (executionHalted) {
      console.warn('[EXECUTION EMERGENCY STOP ACTIVE] PR monitoring completed. Discovery and execution halted.');
      return;
    }

    // ── P1/P2: DISCOVERY — find new opportunities ──────────────────
    if (researchEnabled) {
      console.log('[Daemon] 3. [P1] Ingesting & Verifying live source candidates against 10 gates...');
      const discovery = await discoveryWorker.runDiscoveryCycle();
      console.log(`[Daemon] -> Discovered: ${discovery.discoveredCount} | Verified Legitimate: ${discovery.verifiedCount} | Scams Blocked: ${discovery.scamsRejectedCount}`);
    } else {
      console.log('[Daemon] 3. Research disabled. Skipping discovery.');
    }

    // ── P1.5: QUALIFICATION & GATE EVALUATION ────────────────────────
    // Authoritatively evaluate unpromoted RESEARCH_DISCOVERED opportunities
    // using the 4 Pre-Solve Hard Gates.
    // If ALL gates pass: automatically promote to READY + AUTOMATION_ALLOWED!
    // No manual approval. No SQL query. No founder click.
    const candidatesToQualify = await db.query(`
      SELECT id, title, source_url, source_domain, reward_amount, reward_currency,
             payout_method, estimated_time_seconds, legitimacy_score,
             eligibility_score, payout_certainty, risk_score, funding_class,
             description, status_reason
      FROM opportunities
      WHERE status = 'RESEARCH_DISCOVERED'
        AND reward_amount >= 25
      ORDER BY priority_score DESC
      LIMIT 10
    `) as any[];

    if (candidatesToQualify.length > 0) {
      console.log(`[Daemon] 3.5. [P1.5] Qualifying ${candidatesToQualify.length} research candidate(s) against 4 Pre-Solve Gates...`);
      for (const cand of candidatesToQualify) {
        const evalResult = await PreSolveGate.evaluate({
          id: cand.id,
          source_url: cand.source_url,
          source_domain: cand.source_domain,
          reward_amount: cand.reward_amount,
          reward_currency: cand.reward_currency || 'USD',
          payout_method: cand.payout_method,
          estimated_time_seconds: cand.estimated_time_seconds || 3600,
          legitimacy_score: cand.legitimacy_score || 70,
          eligibility_score: cand.eligibility_score || 80,
          payout_certainty: cand.payout_certainty || 70,
          risk_score: cand.risk_score || 20,
          funding_class: cand.funding_class || 'UNVERIFIED_BOUNTY',
          title: cand.title,
          description: cand.description || cand.status_reason || '',
        });

        if (evalResult.spendAI) {
          console.log(`[Daemon]    ✓ ALL GATES PASSED! Auto-promoting to READY: ${cand.id} ($${evalResult.authoritativeAmount} USD)`);
          await db.execute(`
            UPDATE opportunities
            SET status = 'READY',
                automation_status = 'AUTOMATION_ALLOWED',
                reward_amount = ?,
                reward_currency = ?,
                funding_class = ?,
                status_reason = 'Verified: All 4 pre-solve gates passed authoritatively.',
                updated_at = ?
            WHERE id = ?
          `, [
            evalResult.authoritativeAmount,
            evalResult.authoritativeCurrency,
            evalResult.bountyResult?.fundingClass || cand.funding_class,
            now,
            cand.id
          ]);
        } else {
          if (!evalResult.checklist.realBountyActive && evalResult.bountyResult?.rejectionCategory) {
            console.log(`[Daemon]    ✗ Voiding false positive ${cand.id}: ${evalResult.bountyResult.rejectionCategory}`);
            const preservedAmount = evalResult.authoritativeAmount > 0 ? evalResult.authoritativeAmount : (cand.reward_amount || 0);
            await db.execute(`
              UPDATE opportunities SET status = ?, status_reason = ?, reward_amount = ?, updated_at = ? WHERE id = ?
            `, [evalResult.bountyResult.rejectionCategory, evalResult.blockers.join('; '), preservedAmount, now, cand.id]);
          } else if (!evalResult.checklist.payoutRailReady) {
            console.log(`[Daemon]    ✗ Payout rail blocked for ${cand.id}: ${evalResult.blockers[0]}`);
            await db.execute(`
              UPDATE opportunities SET status = 'PAYOUT_RAIL_UNAVAILABLE', status_reason = ?, updated_at = ? WHERE id = ?
            `, [evalResult.blockers.join('; '), now, cand.id]);
          } else if (!evalResult.checklist.amountAboveMinimum) {
            console.log(`[Daemon]    ✗ Below minimum for ${cand.id}: $${evalResult.authoritativeAmount}`);
            await db.execute(`
              UPDATE opportunities SET status = 'AMOUNT_MISMATCH', status_reason = ?, reward_amount = ?, updated_at = ? WHERE id = ?
            `, [evalResult.blockers.join('; '), evalResult.authoritativeAmount, now, cand.id]);
          }
        }
      }
    }

    // ── P2: AUTONOMOUS EXECUTION — execute by Expected Cash/Min rank ──
    console.log('[Daemon] 4. [P2] Auto-executing permitted READY opportunities...');
    if (settings?.auto_execution_enabled) {
      const providerReadiness = ProviderReadinessMonitor.checkAll();
      if (!providerReadiness.readyForLiveExecution) {
        console.warn(`[Daemon] ⚠ Auto-execution halted: 0 active executable revenue providers (ACTIVE_EXECUTABLE_REVENUE_PROVIDERS < 1).`);
      } else {
        const readyOpps = await db.query(`
          SELECT id, title, reward_amount, payout_method, payout_purpose_code, priority_tier
          FROM opportunities
          WHERE status = 'READY'
            AND automation_status = 'AUTOMATION_ALLOWED'
            AND cash_required = 0
          ORDER BY priority_score DESC
          LIMIT 10
        `) as any[];

      let autoExecutedCount = 0;
      for (const opp of readyOpps) {
        console.log(`[Daemon] -> Auto-claiming: "${opp.title}" ($${opp.reward_amount}) [Rail: ${opp.payout_method}, Purpose: ${opp.payout_purpose_code}]`);
        const claimResult = await executionWorker.executeClaim(opp.id);
        if (claimResult.success) {
          autoExecutedCount++;
          console.log(`[Daemon]    ✓ Claim Accepted! External Ref: ${claimResult.externalReference}`);
        } else {
          console.warn(`[Daemon]    ✗ Skipped: ${claimResult.error}`);
        }
      }
      }
    } else {
      console.log('[Daemon] 4. Auto-execution disabled in settings. Skipping execution.');
    }

    // 4. PRINT LIVE SYSTEM METRICS
    const today = timestamp.slice(0, 10);
    const metric = await db.queryOne('SELECT * FROM daily_metrics WHERE date = ?', [today]) as any;
    if (metric) {
      console.log('----------------------------------------------------------------');
      console.log(`  TODAY METRICS (${today}):`);
      console.log(`  Opportunities Found:      ${metric.opportunities_found}`);
      console.log(`  Automatically Completed:  ${metric.autonomous_completed_count || metric.successful_claims}`);
      console.log(`  Autonomous Capture Rate:  ${metric.autonomous_completion_rate || 100}%`);
      console.log(`  Cash Captured Today:      $${metric.cash_captured_today_usd.toFixed(2)} USD (Benchmark: $${metric.target_benchmark_usd})`);
      console.log(`  Pending Payouts:          $${metric.pending_payouts_usd.toFixed(2)} USD`);
      console.log(`  PayPal Rail:              $${(metric.paypal_cleared_usd || 0).toFixed(2)} USD`);
      console.log(`  Bank / Other Rails:       $${(metric.bank_cleared_usd || 0).toFixed(2)} USD`);
      console.log('----------------------------------------------------------------');
    }

    const econ = await CostGovernor.getEconomicsSummary();
    console.log('----------------------------------------------------------------');
    console.log(`  BURN vs. REVENUE GUARDRAIL:`);
    console.log(`  Generated (Realized):     +$${econ.realizedCashUsd.toFixed(2)} USD`);
    console.log(`  AI Burn Today / Cap:      $${econ.todayBurnUsd.toFixed(4)} / $${econ.dailyCapUsd.toFixed(2)} USD (${econ.totalCallsToday} calls)`);
    console.log(`  AI Burn Month / Cap:      $${econ.monthBurnUsd.toFixed(4)} / $${econ.monthlyCapUsd.toFixed(2)} USD`);
    console.log(`  Net P&L (All-Time):       ${econ.netProfitLossUsd >= 0 ? '+' : '-'}$${Math.abs(econ.netProfitLossUsd).toFixed(4)} USD`);
    console.log('----------------------------------------------------------------');
  } catch (err: any) {
    lastCycleFailed = true;
    console.error('[Daemon Error] Cycle exception (auto-recovering):', err.message);
  }
}

// Crash-proof: Never let the daemon die from unhandled errors
process.on('uncaughtException', (err) => {
  console.error('[Daemon] Uncaught exception (survived):', err.message);
});
process.on('unhandledRejection', (reason) => {
  console.error('[Daemon] Unhandled rejection (survived):', reason);
});

const isOnce = process.argv.includes('--once');

// Initial cycle (wrapped to prevent crash on first run)
executeDaemonCycle().catch((err) => {
  lastCycleFailed = true;
  console.error('[Daemon] Initial cycle failed (will retry on next interval):', err.message);
}).finally(async () => {
  if (isOnce) {
    console.log(`[Daemon] Single-cycle run (--once) completed (failed=${lastCycleFailed}). Exiting.`);
    await closeDb();
    process.exit(lastCycleFailed ? 1 : 0);
  }
});

if (!isOnce) {
  // Continuous 24/7 background interval (every 90s — longer interval to avoid Supabase rate limits)
  const INTERVAL_MS = 90 * 1000;
  setInterval(() => {
    executeDaemonCycle().catch((err) => {
      console.error('[Daemon] Cycle failed (will retry):', err.message);
    });
  }, INTERVAL_MS);
}

process.on('SIGINT', async () => {
  console.log('\n[Daemon] Received SIGINT. Gracefully shutting down worker supervisor...');
  await closeDb();
  process.exit(0);
});

process.on('SIGTERM', async () => {
  console.log('\n[Daemon] Received SIGTERM. Terminating workers...');
  await closeDb();
  process.exit(0);
});
