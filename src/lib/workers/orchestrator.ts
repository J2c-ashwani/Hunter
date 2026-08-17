/**
 * 24/7 Background Worker Supervisor & Orchestrator
 * System: Autonomous Zero-Cash Internet Opportunity Hunter & Cash Capture Agent
 */

import { DiscoveryWorker } from './discovery';
import { ExecutionWorker } from './execution';
import { PayoutMonitorWorker } from './payout-monitor';
import { getDb } from '../db';

export interface TelemetryLog {
  id: string;
  timestamp: string;
  worker: string;
  message: string;
  type: 'INFO' | 'SUCCESS' | 'WARN' | 'ERROR' | 'ALERT';
}

class WorkerOrchestrator {
  private discoveryWorker = new DiscoveryWorker();
  private executionWorker = new ExecutionWorker();
  private payoutWorker = new PayoutMonitorWorker();
  
  private isRunning = false;
  private timer: NodeJS.Timeout | null = null;
  private telemetryLogs: TelemetryLog[] = [];
  private eventListeners: ((log: TelemetryLog) => void)[] = [];

  constructor() {
    this.addLog('Orchestrator', '24/7 Autonomous Opportunity Hunter supervisor initialized.', 'INFO');
  }

  public addLog(worker: string, message: string, type: 'INFO' | 'SUCCESS' | 'WARN' | 'ERROR' | 'ALERT' = 'INFO') {
    const log: TelemetryLog = {
      id: Math.random().toString(36).substring(2, 9),
      timestamp: new Date().toISOString(),
      worker,
      message,
      type,
    };
    this.telemetryLogs.unshift(log);
    if (this.telemetryLogs.length > 200) {
      this.telemetryLogs.pop();
    }
    this.notifyListeners(log);
  }

  public subscribe(listener: (log: TelemetryLog) => void): () => void {
    this.eventListeners.push(listener);
    return () => {
      this.eventListeners = this.eventListeners.filter((l) => l !== listener);
    };
  }

  private notifyListeners(log: TelemetryLog) {
    for (const listener of this.eventListeners) {
      try {
        listener(log);
      } catch (err) {
        // Ignore detached client errors
      }
    }
  }

  public getRecentLogs(): TelemetryLog[] {
    return [...this.telemetryLogs];
  }

  public start() {
    if (this.isRunning) return;
    this.isRunning = true;
    this.addLog('Orchestrator', 'Autonomous Hunting Loop started (24/7 Active State).', 'INFO');

    // Run immediate initial cycle
    this.runFullCycle().catch(console.error);

    // Schedule regular cycle every 60 seconds
    this.timer = setInterval(() => {
      this.runFullCycle().catch(console.error);
    }, 60000);
  }

  public stop() {
    if (this.timer) {
      clearInterval(this.timer);
      this.timer = null;
    }
    this.isRunning = false;
    this.addLog('Orchestrator', 'Autonomous Hunting Loop paused.', 'WARN');
  }

  private isCycleRunning = false;

  public isHunting(): boolean {
    return this.isRunning;
  }

  public async runFullCycle(): Promise<{
    discovery: any;
    execution: any;
    payout: any;
  }> {
    if (this.isCycleRunning) {
      return { discovery: null, execution: null, payout: null };
    }
    this.isCycleRunning = true;

    try {
      // Load system settings for phase gating
      const db = getDb();
      const settings = await db.queryOne('SELECT research_enabled, execution_emergency_stop, auto_execution_enabled FROM system_settings LIMIT 1') as any;
      const executionHalted = Boolean(settings?.execution_emergency_stop);
      const researchEnabled = settings?.research_enabled !== false; // default true
      const isAutoExecutionActive = Boolean(settings?.auto_execution_enabled);

    // Phase 1: DISCOVERY — runs even when execution emergency stop is active
    let discovery = { discoveredCount: 0, verifiedCount: 0, eligibleCount: 0, scamsRejectedCount: 0 };
    if (researchEnabled) {
      this.addLog('DiscoveryWorker', 'Scanning all active source adapters (RESEARCH mode)...', 'INFO');
      discovery = await this.discoveryWorker.runDiscoveryCycle();
    } else {
      this.addLog('DiscoveryWorker', 'Research is disabled (research_enabled=false). Skipping discovery.', 'WARN');
    }
    if (discovery.discoveredCount > 0) {
      this.addLog(
        'DiscoveryWorker',
        `Discovered ${discovery.discoveredCount} candidates, verified ${discovery.verifiedCount} legitimate zero-cash opportunities.`,
        'SUCCESS'
      );
    }

    if (discovery.scamsRejectedCount > 0) {
      this.addLog(
        'AntiScamGuard',
        `Intercepted and blocked ${discovery.scamsRejectedCount} advance-fee/scam traps.`,
        'ALERT'
      );
    }

    // Phase 2: EXECUTION — blocked by execution_emergency_stop
    if (executionHalted) {
      this.addLog('ExecutionGuard', 'Execution emergency stop is active. Skipping execution and payout. Discovery completed.', 'WARN');
      // Still write audit log for the discovery phase
      const now2 = new Date().toISOString();
      try {
        await db.execute(`
          INSERT INTO audit_logs (
            id, timestamp, worker_name, action, target_id, actor, policy_check_result, reason, metadata
          ) VALUES (?, ?, 'WorkerOrchestrator', 'SCAN_CYCLE_COMPLETED', 'system-adapters', 'AUTONOMOUS_AGENT', 'PASS', ?, ?)
        `, [
          `audit-${Math.random().toString(36).slice(2, 9)}`,
          now2,
          `Research-only cycle. Discovered ${discovery.discoveredCount} candidates, verified ${discovery.verifiedCount}. Execution halted by emergency stop.`,
          JSON.stringify({ discovered: discovery.discoveredCount, verified: discovery.verifiedCount, executionHalted: true })
        ]);
      } catch (e) { /* ignore */ }
      return { discovery, execution: null, payout: null };
    }

    // Autonomous-First Execution: Execute all permitted READY opportunities (P0, P1, P2)

    let executionResults: any[] = [];
    if (isAutoExecutionActive) {
      const readyOpps = await db.query(`
        SELECT id, title, reward_amount, priority_score, priority_tier, payout_method, payout_purpose_code
        FROM opportunities
        WHERE status = 'READY'
          AND automation_status = 'AUTOMATION_ALLOWED'
          AND cash_required = 0
        ORDER BY priority_score DESC
        LIMIT 5
      `) as any[];

      for (const opp of readyOpps) {
        this.addLog(
          'ExecutionWorker',
          `[Autonomous-First] Auto-executing claim for: "${opp.title}" ($${opp.reward_amount}) [Rail: ${opp.payout_method}, Purpose: ${opp.payout_purpose_code || 'P0802'}]`,
          'INFO'
        );
        const res = await this.executionWorker.executeClaim(opp.id);
        executionResults.push(res);
        if (res.success) {
          this.addLog(
            'ExecutionWorker',
            `[Autonomous Capture] Successfully submitted claim for "${opp.title}". External Ref: ${res.externalReference || 'N/A'} (Status: SUBMITTED)`,
            'SUCCESS'
          );
        } else {
          this.addLog('ExecutionWorker', `Execution skipped/blocked: ${res.error}`, 'WARN');
        }
      }
    }

    // Payout reconciliation
    const payout = await this.payoutWorker.runReconciliationCycle();
    if (payout.reconciledCount > 0) {
      this.addLog(
        'PayoutWorker',
        `Reconciled ${payout.reconciledCount} cleared payments! Net cash captured: +$${payout.totalClearedUsd}`,
        'SUCCESS'
      );
    }

    // Audit log scan cycle in database
    const now = new Date().toISOString();
    try {
      await db.execute(`
        INSERT INTO audit_logs (
          id, timestamp, worker_name, action, target_id, actor, policy_check_result, reason, metadata
        ) VALUES (?, ?, 'WorkerOrchestrator', 'SCAN_CYCLE_COMPLETED', 'system-adapters', 'AUTONOMOUS_AGENT', 'PASS', ?, ?)
      `, [
        `audit-${Math.random().toString(36).slice(2, 9)}`,
        now,
        `Polled all live adapters. Discovered ${discovery.discoveredCount} candidates, verified ${discovery.verifiedCount} zero-cash opportunities.`,
        JSON.stringify({ discovered: discovery.discoveredCount, verified: discovery.verifiedCount })
      ]);
    } catch (e) {
      // Ignore
    }

      return { discovery, execution: executionResults, payout };
    } finally {
      this.isCycleRunning = false;
    }
  }
}

// Global singleton orchestrator
declare global {
  var __orchestrator: WorkerOrchestrator | undefined;
}

export function getOrchestrator(): WorkerOrchestrator {
  if (!global.__orchestrator) {
    global.__orchestrator = new WorkerOrchestrator();
    // Auto-start hunting on server init
    global.__orchestrator.start();
  }
  return global.__orchestrator;
}
