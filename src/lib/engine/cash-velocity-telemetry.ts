/**
 * Dynamic Cash Velocity Telemetry (P1 Refinement & Multi-Engine Capital Allocation)
 * System: Autonomous Revenue Operating System
 *
 * Implements 13-field lifecycle logging and empirical outcome gating:
 * - Tracks end-to-end task progression across Engine A (Bounties), Engine B (Selling Services), and Engine C (Security)
 * - Gates auto-tuning strictly on SOURCE_SETTLED_EXTERNAL_OUTCOMES:
 *   * 0–9 settled outcomes: Static prior allocations (A: 50%, B: 35%, C: 15%). Auto-tuning FROZEN.
 *   * 10–29 settled outcomes: Cautious blended scoring.
 *   * 30+ settled outcomes: Full Bayesian allocation with 15% exploration floor per engine.
 */

import { getDb } from '@/lib/db';

export interface CashVelocityRecord {
  source_id: string;                      // 1. Source / Platform ID (e.g. 'superteam', 'cdp_x402_base', 'google_patch')
  opportunity_id: string;                 // 2. Unique task / opportunity identifier
  discovered_at: string;                  // 3. Discovery timestamp (ISO string)
  eligible: boolean;                      // 4. Passed eligibility & certification gates
  attempted: boolean;                     // 5. Worker execution started
  completed: boolean;                     // 6. Execution completed (patch generated / audit completed)
  submitted: boolean;                     // 7. Submitted to external party (PR opened / HTTP response delivered)
  accepted: boolean;                      // 8. PR merged / client verified / bounty accepted
  settled: boolean;                       // 9. Payment confirmed on-chain or platform rail
  gross_revenue_usd: number;              // 10. Gross face value in USD
  compute_cost_usd: number;               // 11. AI tokens / compute cost incurred
  time_to_settlement_seconds: number;     // 12. End-to-end time from discovery to settlement
  external_realized_revenue_usd: number;  // 13. Cash actually settled and available in external account
}

export type AllocationMode = 'STATIC_PRIOR' | 'CAUTIOUS_BLENDED' | 'BAYESIAN_AUTO_TUNED';

export interface EngineAllocations {
  mode: AllocationMode;
  settledCount: number;
  engineA: number; // Daily Cashflow Bounties (Superteam, Algora, Opire, g0)
  engineB: number; // Hunter Sells Services (CDP x402 Base, Nevermined, Skyfire)
  engineC: number; // High-Upside Security Lane (Google OSS Patch Rewards)
  isAutoTuningFrozen: boolean;
  notes: string;
}

export class CashVelocityTelemetry {
  // Static priors approved by governance
  public static readonly STATIC_PRIORS = {
    engineA: 0.50, // 50%
    engineB: 0.35, // 35%
    engineC: 0.15, // 15%
  };

  public static readonly EXPLORATION_FLOOR = 0.15; // 15% floor per engine

  // In-memory ledger buffer for low-latency retrieval & testing
  private static inMemoryStore: CashVelocityRecord[] = [];

  /**
   * Record a lifecycle progression event.
   */
  public static async recordEvent(record: CashVelocityRecord): Promise<void> {
    // Validate required 13 fields
    if (!record.source_id || !record.opportunity_id || !record.discovered_at) {
      throw new Error('CashVelocityRecord requires source_id, opportunity_id, and discovered_at.');
    }

    const sanitized: CashVelocityRecord = {
      source_id: String(record.source_id).trim(),
      opportunity_id: String(record.opportunity_id).trim(),
      discovered_at: record.discovered_at,
      eligible: Boolean(record.eligible),
      attempted: Boolean(record.attempted),
      completed: Boolean(record.completed),
      submitted: Boolean(record.submitted),
      accepted: Boolean(record.accepted),
      settled: Boolean(record.settled),
      gross_revenue_usd: Math.max(0, Number(record.gross_revenue_usd) || 0),
      compute_cost_usd: Math.max(0, Number(record.compute_cost_usd) || 0),
      time_to_settlement_seconds: Math.max(0, Number(record.time_to_settlement_seconds) || 0),
      external_realized_revenue_usd: Math.max(0, Number(record.external_realized_revenue_usd) || 0),
    };

    // Store in memory buffer
    this.inMemoryStore.push(sanitized);

    // Persist to database if available
    try {
      const db = getDb();
      await db.query(
        `INSERT INTO audit_logs (id, timestamp, worker_name, action, target_id, actor, policy_check_result, reason, metadata)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          `cvr-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
          new Date().toISOString(),
          'CashVelocityTelemetry',
          'LIFECYCLE_EVENT',
          sanitized.opportunity_id,
          'SYSTEM',
          sanitized.settled ? 'SETTLED' : sanitized.submitted ? 'SUBMITTED' : 'IN_PROGRESS',
          `source=${sanitized.source_id}, settled=${sanitized.settled}, realized=$${sanitized.external_realized_revenue_usd.toFixed(2)}`,
          JSON.stringify(sanitized),
        ]
      );
    } catch {
      // Non-fatal if DB is in mock/test environment
    }
  }

  /**
   * Retrieve all recorded lifecycle records.
   */
  public static getRecords(sourceId?: string): CashVelocityRecord[] {
    if (!sourceId) {
      return [...this.inMemoryStore];
    }
    return this.inMemoryStore.filter((r) => r.source_id.toLowerCase() === sourceId.toLowerCase());
  }

  /**
   * Count total verified settled external outcomes across all sources (or for a specific source).
   */
  public static getSettledCount(sourceId?: string): number {
    const records = this.getRecords(sourceId);
    return records.filter((r) => r.settled && r.external_realized_revenue_usd > 0).length;
  }

  /**
   * Determine compute allocation across Engines A, B, and C based strictly on empirical settled outcomes.
   */
  public static getEngineAllocations(): EngineAllocations {
    const settledCount = this.getSettledCount();

    // Condition 1: 0–9 settled outcomes -> Static prior allocations, Auto-tuning strictly FROZEN
    if (settledCount < 10) {
      return {
        mode: 'STATIC_PRIOR',
        settledCount,
        engineA: this.STATIC_PRIORS.engineA,
        engineB: this.STATIC_PRIORS.engineB,
        engineC: this.STATIC_PRIORS.engineC,
        isAutoTuningFrozen: true,
        notes: `Auto-tuning frozen: ${settledCount}/10 settled external outcomes observed. Operating on approved static priors.`,
      };
    }

    // Classify settled records by engine
    const records = this.getRecords();
    const settled = records.filter((r) => r.settled && r.external_realized_revenue_usd > 0);

    let netRevenueA = 0;
    let netRevenueB = 0;
    let netRevenueC = 0;

    for (const r of settled) {
      const net = r.external_realized_revenue_usd - r.compute_cost_usd;
      const sid = r.source_id.toLowerCase();

      if (sid.includes('superteam') || sid.includes('algora') || sid.includes('opire') || sid.includes('g0')) {
        netRevenueA += Math.max(0, net);
      } else if (sid.includes('x402') || sid.includes('nevermined') || sid.includes('skyfire') || sid.includes('pr-audit')) {
        netRevenueB += Math.max(0, net);
      } else if (sid.includes('patch') || sid.includes('google') || sid.includes('security')) {
        netRevenueC += Math.max(0, net);
      } else {
        netRevenueA += Math.max(0, net);
      }
    }

    const totalNetRevenue = netRevenueA + netRevenueB + netRevenueC;
    const empiricalA = totalNetRevenue > 0 ? netRevenueA / totalNetRevenue : this.STATIC_PRIORS.engineA;
    const empiricalB = totalNetRevenue > 0 ? netRevenueB / totalNetRevenue : this.STATIC_PRIORS.engineB;
    const empiricalC = totalNetRevenue > 0 ? netRevenueC / totalNetRevenue : this.STATIC_PRIORS.engineC;

    // Condition 2: 10–29 settled outcomes -> Cautious blended scoring
    if (settledCount < 30) {
      // 50% prior, 50% empirical blend
      const shareA = 0.50 * this.STATIC_PRIORS.engineA + 0.50 * empiricalA;
      const shareB = 0.50 * this.STATIC_PRIORS.engineB + 0.50 * empiricalB;
      const shareC = 0.50 * this.STATIC_PRIORS.engineC + 0.50 * empiricalC;

      const normalized = this.allocateWithFloor(shareA, shareB, shareC, this.EXPLORATION_FLOOR);

      return {
        mode: 'CAUTIOUS_BLENDED',
        settledCount,
        engineA: normalized.a,
        engineB: normalized.b,
        engineC: normalized.c,
        isAutoTuningFrozen: false,
        notes: `Cautious blended tuning active: ${settledCount}/30 settled external outcomes observed. 50% prior weighting retained.`,
      };
    }

    // Condition 3: 30+ settled outcomes -> Full Bayesian allocation with 15% exploration floor
    const normalized = this.allocateWithFloor(empiricalA, empiricalB, empiricalC, this.EXPLORATION_FLOOR);

    return {
      mode: 'BAYESIAN_AUTO_TUNED',
      settledCount,
      engineA: normalized.a,
      engineB: normalized.b,
      engineC: normalized.c,
      isAutoTuningFrozen: false,
      notes: `Full Bayesian auto-tuning active: ${settledCount} settled external outcomes observed. 15% exploration floor enforced.`,
    };
  }

  /**
   * Reset store (used for test isolation).
   */
  public static clearRecords(): void {
    this.inMemoryStore = [];
  }

  /**
   * Allocates budget shares with guaranteed minimum exploration floor per engine.
   * Total exploration floor = floor * 3 (e.g. 0.45).
   * Remaining discretionary budget (e.g. 0.55) is allocated proportionally to performance.
   */
  private static allocateWithFloor(
    shareA: number,
    shareB: number,
    shareC: number,
    floor: number = 0.15
  ): { a: number; b: number; c: number } {
    const totalFloor = floor * 3;
    const discretionary = Math.max(0, 1.0 - totalFloor);
    const sum = shareA + shareB + shareC;
    const normA = sum > 0 ? shareA / sum : 1 / 3;
    const normB = sum > 0 ? shareB / sum : 1 / 3;
    const normC = sum > 0 ? shareC / sum : 1 / 3;

    return {
      a: Number((floor + discretionary * normA).toFixed(4)),
      b: Number((floor + discretionary * normB).toFixed(4)),
      c: Number((floor + discretionary * normC).toFixed(4)),
    };
  }
}
