/**
 * Opportunity Lifecycle Telemetry & Empirical Conversion Learning Engine
 * System: Autonomous Zero-Cash Internet Opportunity Hunter & Cash Capture Agent
 *
 * Tracks the factual end-to-end lifecycle of every execution attempt:
 *   OPPORTUNITY
 *   → solver started
 *   → AI cost
 *   → autonomous minutes
 *   → PR created?
 *   → merged?
 *   → paid?
 *   → cash received?
 *
 * Provides empirical data to replace initial priors:
 *   actual P(solver)
 *   actual P(merge)
 *   actual P(pay)
 *   actual time-to-cash
 *   actual cash/autonomous-hour
 */

import { getDb } from '../db';

export interface LifecycleTelemetryEntry {
  id: string;
  opportunityId: string;
  claimId?: string;
  provider: string;
  rewardAmount: number;
  solverStartedAt: string;
  solverCompletedAt?: string;
  solverSucceeded: boolean;
  aiCostUsd: number;
  autonomousMinutes: number;
  prCreated: boolean;
  githubPrUrl?: string;
  merged: boolean;
  mergedAt?: string;
  paid: boolean;
  paidAt?: string;
  cashReceivedUsd: number;
  timeToCashHours?: number;
  cashPerAutonomousHour?: number;
}

export interface EmpiricalConversionMetrics {
  sampleCount: number;
  observedPSolver: number;
  observedPMerge: number;
  observedPPay: number;
  avgTimeToCashHours: number;
  realCashPerAutonomousHour: number;
  isStatisticallySignificant: boolean; // true if sampleCount >= 5
}

export class LifecycleTelemetryEngine {
  private static tableInitialized = false;

  /**
   * Initializes the lifecycle telemetry table if not exists.
   */
  public static async ensureTable(): Promise<void> {
    if (this.tableInitialized) return;
    const db = getDb();
    try {
      await db.execute(`
        CREATE TABLE IF NOT EXISTS opportunity_lifecycle_telemetry (
          id VARCHAR(64) PRIMARY KEY,
          opportunity_id VARCHAR(64) NOT NULL,
          claim_id VARCHAR(64),
          provider VARCHAR(64) NOT NULL,
          reward_amount NUMERIC(10, 2) NOT NULL,
          solver_started_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
          solver_completed_at TIMESTAMPTZ,
          solver_succeeded BOOLEAN NOT NULL DEFAULT FALSE,
          ai_cost_usd NUMERIC(10, 4) NOT NULL DEFAULT 0,
          autonomous_minutes NUMERIC(10, 2) NOT NULL DEFAULT 0,
          pr_created BOOLEAN NOT NULL DEFAULT FALSE,
          github_pr_url TEXT,
          merged BOOLEAN NOT NULL DEFAULT FALSE,
          merged_at TIMESTAMPTZ,
          paid BOOLEAN NOT NULL DEFAULT FALSE,
          paid_at TIMESTAMPTZ,
          cash_received_usd NUMERIC(10, 2) NOT NULL DEFAULT 0,
          time_to_cash_hours NUMERIC(10, 2),
          cash_per_autonomous_hour NUMERIC(10, 2)
        )
      `);
      this.tableInitialized = true;
    } catch {
      // Safe fallback if DDL permissions restricted in sandbox
    }
  }

  /**
   * Records solver start for an opportunity.
   */
  public static async recordSolverStart(params: {
    opportunityId: string;
    claimId: string;
    provider: string;
    rewardAmount: number;
  }): Promise<void> {
    await this.ensureTable();
    const db = getDb();
    const now = new Date().toISOString();
    const id = `telem-${params.opportunityId.slice(-8)}-${Date.now()}`;

    try {
      await db.execute(`
        INSERT INTO opportunity_lifecycle_telemetry (
          id, opportunity_id, claim_id, provider, reward_amount, solver_started_at
        ) VALUES (?, ?, ?, ?, ?, ?)
        ON CONFLICT (id) DO NOTHING
      `, [id, params.opportunityId, params.claimId, params.provider, params.rewardAmount, now]);
    } catch {}
  }

  /**
   * Records solver outcome, AI cost, and execution duration.
   */
  public static async recordSolverComplete(params: {
    opportunityId: string;
    succeeded: boolean;
    aiCostUsd: number;
    autonomousMinutes: number;
  }): Promise<void> {
    await this.ensureTable();
    const db = getDb();
    const now = new Date().toISOString();

    try {
      await db.execute(`
        UPDATE opportunity_lifecycle_telemetry
        SET solver_completed_at = ?,
            solver_succeeded = ?,
            ai_cost_usd = ?,
            autonomous_minutes = ?
        WHERE opportunity_id = ?
      `, [now, params.succeeded, params.aiCostUsd, params.autonomousMinutes, params.opportunityId]);
    } catch {}
  }

  /**
   * Records PR creation event.
   */
  public static async recordPrCreated(params: {
    opportunityId: string;
    githubPrUrl: string;
  }): Promise<void> {
    await this.ensureTable();
    const db = getDb();

    try {
      await db.execute(`
        UPDATE opportunity_lifecycle_telemetry
        SET pr_created = TRUE,
            github_pr_url = ?
        WHERE opportunity_id = ?
      `, [params.githubPrUrl, params.opportunityId]);
    } catch {}
  }

  /**
   * Records terminal upstream PR merge.
   */
  public static async recordPrMerged(opportunityId: string): Promise<void> {
    await this.ensureTable();
    const db = getDb();
    const now = new Date().toISOString();

    try {
      await db.execute(`
        UPDATE opportunity_lifecycle_telemetry
        SET merged = TRUE,
            merged_at = ?
        WHERE opportunity_id = ?
      `, [now, opportunityId]);
    } catch {}
  }

  /**
   * Records payment received (BANK_RECEIVED) and computes time-to-cash & cash/hour.
   */
  public static async recordCashReceived(params: {
    opportunityId: string;
    cashReceivedUsd: number;
  }): Promise<void> {
    await this.ensureTable();
    const db = getDb();
    const now = new Date().toISOString();

    try {
      const entry = await db.queryOne(`
        SELECT solver_started_at, autonomous_minutes FROM opportunity_lifecycle_telemetry
        WHERE opportunity_id = ?
        LIMIT 1
      `, [params.opportunityId]) as any;

      let timeToCashHours = 0;
      let cashPerAutonomousHour = 0;

      if (entry?.solver_started_at) {
        const startMs = new Date(entry.solver_started_at).getTime();
        timeToCashHours = Number(((Date.now() - startMs) / 3600000).toFixed(2));
      }

      const autoHours = (Number(entry?.autonomous_minutes || 30)) / 60;
      if (autoHours > 0) {
        cashPerAutonomousHour = Number((params.cashReceivedUsd / autoHours).toFixed(2));
      }

      await db.execute(`
        UPDATE opportunity_lifecycle_telemetry
        SET paid = TRUE,
            paid_at = ?,
            cash_received_usd = ?,
            time_to_cash_hours = ?,
            cash_per_autonomous_hour = ?
        WHERE opportunity_id = ?
      `, [now, params.cashReceivedUsd, timeToCashHours, cashPerAutonomousHour, params.opportunityId]);
    } catch {}
  }

  /**
   * Aggregates observed factual conversion rates across all historical attempts.
   * When sampleCount >= 5, these numbers can replace initial priors.
   */
  public static async getEmpiricalConversionMetrics(provider?: string): Promise<EmpiricalConversionMetrics> {
    await this.ensureTable();
    const db = getDb();

    try {
      const whereClause = provider ? 'WHERE provider = ?' : '';
      const params = provider ? [provider] : [];

      const stats = await db.queryOne(`
        SELECT 
          COUNT(*) as total_attempts,
          COUNT(CASE WHEN solver_succeeded THEN 1 END) as solver_successes,
          COUNT(CASE WHEN pr_created THEN 1 END) as prs_created,
          COUNT(CASE WHEN merged THEN 1 END) as prs_merged,
          COUNT(CASE WHEN paid THEN 1 END) as payments_received,
          COALESCE(SUM(cash_received_usd), 0) as total_cash_received,
          COALESCE(SUM(autonomous_minutes), 0) as total_autonomous_minutes,
          COALESCE(AVG(time_to_cash_hours), 0) as avg_time_to_cash_hours
        FROM opportunity_lifecycle_telemetry
        ${whereClause}
      `, params) as any;

      const total = Number(stats?.total_attempts || 0);
      const solverSuccesses = Number(stats?.solver_successes || 0);
      const prsCreated = Number(stats?.prs_created || 0);
      const prsMerged = Number(stats?.prs_merged || 0);
      const paymentsReceived = Number(stats?.payments_received || 0);
      const totalCash = Number(stats?.total_cash_received || 0);
      const totalAutoMinutes = Number(stats?.total_autonomous_minutes || 0);
      const totalAutoHours = totalAutoMinutes > 0 ? totalAutoMinutes / 60 : 1;

      return {
        sampleCount: total,
        observedPSolver: total > 0 ? Number((solverSuccesses / total).toFixed(2)) : 0.75,
        observedPMerge: prsCreated > 0 ? Number((prsMerged / prsCreated).toFixed(2)) : 0.50,
        observedPPay: prsMerged > 0 ? Number((paymentsReceived / prsMerged).toFixed(2)) : 0.70,
        avgTimeToCashHours: Number(Number(stats?.avg_time_to_cash_hours || 0).toFixed(1)),
        realCashPerAutonomousHour: Number((totalCash / totalAutoHours).toFixed(2)),
        isStatisticallySignificant: total >= 5,
      };
    } catch {
      return {
        sampleCount: 0,
        observedPSolver: 0.75,
        observedPMerge: 0.50,
        observedPPay: 0.70,
        avgTimeToCashHours: 0,
        realCashPerAutonomousHour: 0,
        isStatisticallySignificant: false,
      };
    }
  }
}
