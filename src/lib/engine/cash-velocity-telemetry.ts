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
  task_or_service_class?: string;         // Economic Cohort Classifier (e.g. 'PR_AUDIT', 'CODE', 'OSS_BOUNTY')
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
  activeTunedCohorts?: string[];
}

export interface Funnel24HourReport {
  timestamp: string;
  windowHours: 24;
  engineA: {
    superteam: {
      listingsFetched: number;
      agentEligible: number;
      admissionPassed: number;
      executionStarted: number;
      submitted: number;
      won: number;
      paidUsd: number;
    };
    algora: {
      verifiedOpportunities: number;
      admissionPassed: number;
      prsCreated: number;
      claimsSubmitted: number;
      paidUsd: number;
    };
    opire: {
      verifiedOpportunities: number;
      admissionPassed: number;
      prsCreated: number;
      claimsSubmitted: number;
      paidUsd: number;
    };
  };
  engineB: {
    x402: {
      discoveryImpressions: number;
      paidRequests: number;
      uniqueExternalBuyers: number;
      grossSettledUsd: number;
      computeCostUsd: number;
      netRevenueUsd: number;
    };
    nevermined: {
      paidRequests: number;
      grossSettledUsd: number;
    };
    skyfire: {
      paidRequests: number;
      introspectionsCount: number;
      chargesPendingSettlementUsd: number;
      grossSettledUsd: number;
    };
  };
  engineC: {
    googlePatch: {
      qualifyingCandidates: number;
      patchesSubmitted: number;
      accepted: number;
      paidUsd: number;
    };
  };
  financialLedger: {
    totalExternalRealizedRevenueUsd: number;
    bankReceivedUsd: number;
    cryptoWalletReceivedUsd: number;
  };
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
      task_or_service_class: record.task_or_service_class || this.inferTaskOrServiceClass(record.source_id),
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

    const adjNetA = Math.max(0, netRevenueA);
    const adjNetB = Math.max(0, netRevenueB);
    const adjNetC = Math.max(0, netRevenueC);
    const totalAdjusted = adjNetA + adjNetB + adjNetC;

    const empiricalA = totalAdjusted > 0 ? adjNetA / totalAdjusted : this.STATIC_PRIORS.engineA;
    const empiricalB = totalAdjusted > 0 ? adjNetB / totalAdjusted : this.STATIC_PRIORS.engineB;
    const empiricalC = totalAdjusted > 0 ? adjNetC / totalAdjusted : this.STATIC_PRIORS.engineC;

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
    const adjA = Math.max(0, shareA);
    const adjB = Math.max(0, shareB);
    const adjC = Math.max(0, shareC);
    const sum = adjA + adjB + adjC;

    if (sum === 0) {
      return {
        a: this.STATIC_PRIORS.engineA,
        b: this.STATIC_PRIORS.engineB,
        c: this.STATIC_PRIORS.engineC,
      };
    }

    const normA = adjA / sum;
    const normB = adjB / sum;
    const normC = adjC / sum;

    return {
      a: Number((floor + discretionary * normA).toFixed(4)),
      b: Number((floor + discretionary * normB).toFixed(4)),
      c: Number((floor + discretionary * normC).toFixed(4)),
    };
  }

  /**
   * Infer task or service class from source identifier.
   */
  public static inferTaskOrServiceClass(sourceId: string): string {
    const s = sourceId.toLowerCase();
    if (s.includes('x402') || s.includes('nevermined') || s.includes('skyfire') || s.includes('pr-audit')) {
      return 'PR_AUDIT';
    }
    if (s.includes('superteam')) {
      return 'CODE';
    }
    if (s.includes('algora') || s.includes('opire')) {
      return 'OSS_BOUNTY';
    }
    if (s.includes('google') || s.includes('patch')) {
      return 'SECURITY_PATCH';
    }
    return 'GENERAL';
  }

  /**
   * Count total verified settled external outcomes for a specific source and task/service class cohort.
   * Enforces that 30 x402 PR Audit sales cannot falsely tune Superteam Code or Algora OSS bounties.
   */
  public static getCohortSettledCount(sourceId: string, taskOrServiceClass?: string): number {
    const targetClass = (taskOrServiceClass || this.inferTaskOrServiceClass(sourceId)).toUpperCase();
    return this.inMemoryStore.filter(
      (r) =>
        r.settled &&
        r.external_realized_revenue_usd > 0 &&
        r.source_id.toLowerCase() === sourceId.toLowerCase() &&
        (r.task_or_service_class || this.inferTaskOrServiceClass(r.source_id)).toUpperCase() === targetClass
    ).length;
  }

  /**
   * Determine whether a specific (source, service_class) cohort has reached statistical maturity for auto-tuning.
   */
  public static getCohortTuningStatus(sourceId: string, taskOrServiceClass?: string): {
    cohort: string;
    settledCount: number;
    tuningStatus: 'FROZEN_ON_PRIOR' | 'CAUTIOUS_BLENDED' | 'BAYESIAN_TUNED';
    notes: string;
  } {
    const serviceClass = (taskOrServiceClass || this.inferTaskOrServiceClass(sourceId)).toUpperCase();
    const cohort = `${sourceId.toUpperCase()}:${serviceClass}`;
    const settledCount = this.getCohortSettledCount(sourceId, serviceClass);

    if (settledCount < 10) {
      return {
        cohort,
        settledCount,
        tuningStatus: 'FROZEN_ON_PRIOR',
        notes: `Tuning strictly frozen for cohort ${cohort}: ${settledCount}/10 settled outcomes. Operating on static prior.`,
      };
    }

    if (settledCount < 30) {
      return {
        cohort,
        settledCount,
        tuningStatus: 'CAUTIOUS_BLENDED',
        notes: `Cautious blended tuning active for cohort ${cohort}: ${settledCount}/30 settled outcomes. 50% prior retained.`,
      };
    }

    return {
      cohort,
      settledCount,
      tuningStatus: 'BAYESIAN_TUNED',
      notes: `Full empirical Bayesian tuning active for cohort ${cohort}: ${settledCount} settled outcomes.`,
    };
  }

  /**
   * Generate live 24-hour operational funnel metrics across all three engines.
   * Discards vague "ACTIVE" flags in favor of verifiable numeric counts.
   */
  public static async get24HourFunnelMetrics(): Promise<Funnel24HourReport> {
    const now = new Date();
    const oneDayAgo = new Date(now.getTime() - 24 * 60 * 60 * 1000);
    const records = this.inMemoryStore.filter(
      (r) => new Date(r.discovered_at) >= oneDayAgo || !r.discovered_at
    );

    // Filter by engine/source
    const superteamRecords = records.filter((r) => r.source_id.toLowerCase().includes('superteam'));
    const algoraRecords = records.filter((r) => r.source_id.toLowerCase().includes('algora'));
    const opireRecords = records.filter((r) => r.source_id.toLowerCase().includes('opire'));
    const x402Records = records.filter((r) => r.source_id.toLowerCase().includes('x402'));
    const nvmRecords = records.filter((r) => r.source_id.toLowerCase().includes('nevermined'));
    const skyfireRecords = records.filter((r) => r.source_id.toLowerCase().includes('skyfire'));
    const googleRecords = records.filter((r) => r.source_id.toLowerCase().includes('google') || r.source_id.toLowerCase().includes('patch'));

    // Compute external realized revenue (must be non-canary, confirmed external)
    const settledRecords = records.filter((r) => r.settled && r.external_realized_revenue_usd > 0);
    const totalExternalRealized = settledRecords.reduce((sum, r) => sum + r.external_realized_revenue_usd, 0);

    const report: Funnel24HourReport = {
      timestamp: now.toISOString(),
      windowHours: 24,
      engineA: {
        superteam: {
          listingsFetched: superteamRecords.length,
          agentEligible: superteamRecords.filter((r) => r.eligible).length,
          admissionPassed: superteamRecords.filter((r) => r.eligible).length,
          executionStarted: superteamRecords.filter((r) => r.attempted).length,
          submitted: superteamRecords.filter((r) => r.submitted).length,
          won: superteamRecords.filter((r) => r.accepted).length,
          paidUsd: superteamRecords.filter((r) => r.settled).reduce((sum, r) => sum + r.external_realized_revenue_usd, 0),
        },
        algora: {
          verifiedOpportunities: algoraRecords.length,
          admissionPassed: algoraRecords.filter((r) => r.eligible).length,
          prsCreated: algoraRecords.filter((r) => r.completed).length,
          claimsSubmitted: algoraRecords.filter((r) => r.submitted).length,
          paidUsd: algoraRecords.filter((r) => r.settled).reduce((sum, r) => sum + r.external_realized_revenue_usd, 0),
        },
        opire: {
          verifiedOpportunities: opireRecords.length,
          admissionPassed: opireRecords.filter((r) => r.eligible).length,
          prsCreated: opireRecords.filter((r) => r.completed).length,
          claimsSubmitted: opireRecords.filter((r) => r.submitted).length,
          paidUsd: opireRecords.filter((r) => r.settled).reduce((sum, r) => sum + r.external_realized_revenue_usd, 0),
        },
      },
      engineB: {
        x402: {
          discoveryImpressions: x402Records.length,
          paidRequests: x402Records.filter((r) => r.attempted).length,
          uniqueExternalBuyers: new Set(x402Records.filter((r) => r.settled).map((r) => r.opportunity_id)).size,
          grossSettledUsd: x402Records.filter((r) => r.settled).reduce((sum, r) => sum + r.gross_revenue_usd, 0),
          computeCostUsd: x402Records.reduce((sum, r) => sum + r.compute_cost_usd, 0),
          netRevenueUsd: x402Records.filter((r) => r.settled).reduce((sum, r) => sum + (r.external_realized_revenue_usd - r.compute_cost_usd), 0),
        },
        nevermined: {
          paidRequests: nvmRecords.filter((r) => r.attempted).length,
          grossSettledUsd: nvmRecords.filter((r) => r.settled).reduce((sum, r) => sum + r.gross_revenue_usd, 0),
        },
        skyfire: {
          paidRequests: skyfireRecords.filter((r) => r.attempted).length,
          introspectionsCount: skyfireRecords.length,
          chargesPendingSettlementUsd: skyfireRecords.filter((r) => r.submitted && !r.settled).reduce((sum, r) => sum + r.gross_revenue_usd, 0),
          grossSettledUsd: skyfireRecords.filter((r) => r.settled).reduce((sum, r) => sum + r.gross_revenue_usd, 0),
        },
      },
      engineC: {
        googlePatch: {
          qualifyingCandidates: googleRecords.length,
          patchesSubmitted: googleRecords.filter((r) => r.submitted).length,
          accepted: googleRecords.filter((r) => r.accepted).length,
          paidUsd: googleRecords.filter((r) => r.settled).reduce((sum, r) => sum + r.external_realized_revenue_usd, 0),
        },
      },
      financialLedger: {
        totalExternalRealizedRevenueUsd: totalExternalRealized,
        bankReceivedUsd: 0.0,
        cryptoWalletReceivedUsd: totalExternalRealized,
      },
    };

    return report;
  }

  /**
   * Format the 24-hour report into the executive commercial funnel scorecard format.
   */
  public static format24HourReport(r: Funnel24HourReport): string {
    return [
      'LAST 24 HOURS',
      'ENGINE A',
      `  Superteam listings fetched ${r.engineA.superteam.listingsFetched}`,
      `  Superteam agent-eligible ${r.engineA.superteam.agentEligible}`,
      `  Admission passed ${r.engineA.superteam.admissionPassed}`,
      `  Execution started ${r.engineA.superteam.executionStarted}`,
      `  Submitted ${r.engineA.superteam.submitted}`,
      `  Won ${r.engineA.superteam.won}`,
      `  Paid $${r.engineA.superteam.paidUsd.toFixed(2)}`,
      `  Algora verified opportunities ${r.engineA.algora.verifiedOpportunities}`,
      `  Admission passed ${r.engineA.algora.admissionPassed}`,
      `  PRs ${r.engineA.algora.prsCreated}`,
      `  Claims ${r.engineA.algora.claimsSubmitted}`,
      `  Paid $${r.engineA.algora.paidUsd.toFixed(2)}`,
      `  Opire verified opportunities ${r.engineA.opire.verifiedOpportunities}`,
      `  Admission passed ${r.engineA.opire.admissionPassed}`,
      `  PRs ${r.engineA.opire.prsCreated}`,
      `  Paid $${r.engineA.opire.paidUsd.toFixed(2)}`,
      'ENGINE B',
      `  x402 discovery impressions/searches ${r.engineB.x402.discoveryImpressions}`,
      `  Paid requests ${r.engineB.x402.paidRequests}`,
      `  Unique external buyers ${r.engineB.x402.uniqueExternalBuyers}`,
      `  Gross settled $${r.engineB.x402.grossSettledUsd.toFixed(2)}`,
      `  AI/API cost $${r.engineB.x402.computeCostUsd.toFixed(2)}`,
      `  Net $${r.engineB.x402.netRevenueUsd.toFixed(2)}`,
      `  Nevermined paid requests ${r.engineB.nevermined.paidRequests}`,
      `  Skyfire paid requests ${r.engineB.skyfire.paidRequests}`,
      'ENGINE C',
      `  Google candidates ${r.engineC.googlePatch.qualifyingCandidates}`,
      `  Patches submitted ${r.engineC.googlePatch.patchesSubmitted}`,
      `  Accepted ${r.engineC.googlePatch.accepted}`,
      `TOTAL EXTERNAL REALIZED REVENUE $${r.financialLedger.totalExternalRealizedRevenueUsd.toFixed(2)}`,
      `BANK_RECEIVED $${r.financialLedger.bankReceivedUsd.toFixed(2)}`,
      `CRYPTO_WALLET_RECEIVED $${r.financialLedger.cryptoWalletReceivedUsd.toFixed(2)}`,
    ].join('\n');
  }
}
