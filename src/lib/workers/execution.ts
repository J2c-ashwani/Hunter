/**
 * Autonomous Claim Execution Worker
 * System: Autonomous Zero-Cash Internet Opportunity Hunter & Cash Capture Agent
 * Enforces: Zero mock receipts in LIVE mode, tripartite ID separation, and Human Action routing
 */

import { getDb } from '../db';
import { Opportunity, PayoutMethodType } from '@/types';
import { SettlementAdapter } from '../adapters/settlement';
import { BountyAdapter } from '../adapters/bounty';
import { RebateAdapter } from '../adapters/rebate';
import { CompetitionAdapter } from '../adapters/competition';
import { MicroTaskAdapter } from '../adapters/microtask';
import { EmergencyStopManager } from '../engine/emergency';
import { LedgerEngine } from '../engine/ledger';
import { createHash, randomUUID } from 'crypto';

export interface ExecutionResult {
  success: boolean;
  claimId?: string;
  externalReference?: string;
  mode: 'DRY_RUN' | 'LIVE';
  error?: string;
  requiresHumanAction?: boolean;
}

export class ExecutionWorker {
  private adapters = new Map<string, any>();

  constructor() {
    this.adapters.set('SETTLEMENT_UNCLAIMED', new SettlementAdapter());
    this.adapters.set('BOUNTY_SECURITY', new BountyAdapter());
    this.adapters.set('REBATE_PROMOTION', new RebateAdapter());
    this.adapters.set('COMPETITION_PRIZE', new CompetitionAdapter());
    this.adapters.set('MICRO_TASK', new MicroTaskAdapter());
  }

  /**
   * Executes a verified opportunity claim
   */
  public async executeClaim(opportunityId: string, forcedMode?: 'DRY_RUN' | 'LIVE'): Promise<ExecutionResult> {
    const db = getDb();
    const now = new Date().toISOString();

    // 1. EMERGENCY STOP CHECK
    if (EmergencyStopManager.isEmergencyStopActive()) {
      return {
        success: false,
        mode: 'DRY_RUN',
        error: 'EMERGENCY STOP IS ACTIVE: All execution workers are halted.',
      };
    }

    // 2. Fetch Settings
    const settings = db.prepare('SELECT * FROM system_settings WHERE id = ?').get('settings-global') as any;
    const mode: 'DRY_RUN' | 'LIVE' = forcedMode || (settings?.live_execution_enabled ? 'LIVE' : 'DRY_RUN');

    // 3. Fetch Opportunity
    const opp = db.prepare('SELECT * FROM opportunities WHERE id = ?').get(opportunityId) as any;
    if (!opp) {
      return { success: false, mode, error: `Opportunity ${opportunityId} not found.` };
    }

    // 4. HARD POLICY CHECK: ZERO CASH GUARANTEE
    if (opp.cash_required > 0) {
      return {
        success: false,
        mode,
        error: 'HARD POLICY VIOLATION: Opportunity requires cash investment. Execution prohibited.',
      };
    }

    // 5. HUMAN-IN-THE-LOOP CHECK (Enforced in LIVE mode)
    if (mode === 'LIVE' && (opp.automation_status === 'AUTOMATION_PROHIBITED' || opp.status === 'HUMAN_REQUIRED')) {
      return {
        success: false,
        mode,
        requiresHumanAction: true,
        error: `HUMAN ACTION REQUIRED: ${opp.human_action_required_reason || 'Requires manual identity declaration / verification'}.`,
      };
    }

    // 6. IDEMPOTENCY LOCK
    const ownerRow = db.prepare('SELECT id FROM owner_profile LIMIT 1').get() as { id: string };
    const ownerId = ownerRow?.id || 'owner-pasteur-001';
    const idempotencyKey = createHash('sha256')
      .update(`${ownerId}:${opp.source_domain}:${opp.id}:2026`)
      .digest('hex');

    const existingClaim = db.prepare('SELECT id, execution_status FROM opportunity_claims WHERE idempotency_key = ?').get(idempotencyKey) as any;
    if (existingClaim && (existingClaim.execution_status === 'SUCCESS' || existingClaim.execution_status === 'SUBMITTED')) {
      return {
        success: false,
        mode,
        error: `IDEMPOTENCY DUPLICATE: Opportunity already claimed (Claim ID: ${existingClaim.id}).`,
      };
    }

    // 7. PRE-EXECUTION DECAY CHECK (TTL)
    if (opp.deadline && new Date(opp.deadline).getTime() < Date.now()) {
      db.prepare("UPDATE opportunities SET status = 'EXPIRED', updated_at = ? WHERE id = ?").run(now, opp.id);
      return { success: false, mode, error: 'Opportunity has expired.' };
    }

    // 8. Execute via Source-Specific Adapter
    const adapter = this.adapters.get(opp.category) || new SettlementAdapter();
    const claimId = `claim-${randomUUID().slice(0, 8)}`; // internal_claim_id

    try {
      // Record in-flight claim
      db.prepare(`
        INSERT OR REPLACE INTO opportunity_claims (
          id, opportunity_id, owner_id, idempotency_key, execution_mode,
          execution_status, executed_at, decay_check_passed
        ) VALUES (?, ?, ?, ?, ?, 'EXECUTING', ?, 1)
      `).run(claimId, opp.id, ownerId, idempotencyKey, mode, now);

      const claimResult = await adapter.executePermittedClaim(
        {
          id: opp.id,
          title: opp.title,
          rewardAmount: opp.reward_amount,
          sourceUrl: opp.source_url,
          payoutMethod: opp.payout_method,
          payoutPurposeCode: opp.payout_purpose_code || 'P0802',
          automationStatus: opp.automation_status,
          status: opp.status,
          externalSubmissionEndpoint: opp.official_submission_endpoint || opp.source_url,
        } as Opportunity,
        mode
      );

      // Handle Human Action Required routing
      if (claimResult.requiresHumanAction) {
        db.prepare(`
          UPDATE opportunities
          SET status = 'HUMAN_REQUIRED',
              human_action_required_reason = ?,
              updated_at = ?
          WHERE id = ?
        `).run(claimResult.humanActionReason || 'Manual action required on portal', now, opp.id);

        db.prepare(`
          UPDATE opportunity_claims
          SET execution_status = 'REJECTED',
              error_message = ?
          WHERE id = ?
        `).run(claimResult.humanActionReason, claimId);

        return {
          success: false,
          claimId,
          mode,
          requiresHumanAction: true,
          error: claimResult.humanActionReason,
        };
      }

      // Handle Execution Failure
      if (!claimResult.success || (mode === 'LIVE' && !claimResult.externalReference)) {
        const errorMsg = claimResult.errorMessage || 'External platform did not confirm claim submission.';
        db.prepare(`
          UPDATE opportunity_claims
          SET execution_status = 'FAILED', error_message = ?
          WHERE id = ?
        `).run(errorMsg, claimId);

        return { success: false, claimId, mode, error: errorMsg };
      }

      // Update Claim Success with Real External Reference
      const externalRef = claimResult.externalReference || (mode === 'DRY_RUN' ? `DRYRUN-${Date.now()}` : null);
      db.prepare(`
        UPDATE opportunity_claims
        SET execution_status = 'SUBMITTED',
            external_submission_endpoint = ?,
            external_reference = ?,
            reconciliation_status = 'PENDING_SETTLEMENT',
            submission_payload = ?,
            response_evidence = ?
        WHERE id = ?
      `).run(
        claimResult.externalSubmissionEndpoint || opp.source_url,
        externalRef,
        JSON.stringify({ triggeredBy: 'ExecutionWorker', mode }),
        claimResult.responsePayload || 'OK',
        claimId
      );

      // Update Opportunity State
      const newStatus = mode === 'LIVE' ? 'SUBMITTED' : 'READY';
      db.prepare(`
        UPDATE opportunities
        SET status = ?,
            external_reference = ?,
            status_reason = ?,
            updated_at = ?
        WHERE id = ?
      `).run(
        newStatus,
        externalRef,
        `Claim submitted externally (External Ref: ${externalRef || 'N/A'}).`,
        now,
        opp.id
      );

      // Record in Double-Entry Ledger
      LedgerEngine.recordEntry({
        claimId,
        opportunityId: opp.id,
        bucket: mode === 'LIVE' ? 'SUBMITTED_VALUE' : 'DISCOVERED_VALUE',
        grossAmount: opp.reward_amount,
        fees: opp.reward_amount > 10 ? 0.50 : 0.0,
        currency: opp.reward_currency || 'USD',
        payoutMethod: opp.payout_method as PayoutMethodType,
        purposeCode: opp.payout_purpose_code || 'P0802',
        externalReference: externalRef || undefined,
        transactionReference: externalRef || undefined,
        notes: `Submitted claim in ${mode} mode [Rail: ${opp.payout_method}, Purpose: ${opp.payout_purpose_code || 'P0802'}]`,
      });

      // Audit Log
      db.prepare(`
        INSERT INTO audit_logs (
          id, timestamp, worker_name, action, target_id, actor, policy_check_result, reason, metadata
        ) VALUES (?, ?, 'ExecutionWorker', 'CLAIM_SUBMITTED', ?, 'AUTONOMOUS_AGENT', 'PASS', ?, ?)
      `).run(
        `audit-${randomUUID().slice(0, 8)}`,
        now,
        opp.id,
        `Claim submitted in ${mode} mode (External Ref: ${externalRef || 'N/A'})`,
        JSON.stringify({ claimId, externalReference: externalRef, mode })
      );

      return {
        success: true,
        claimId,
        externalReference: externalRef || undefined,
        mode,
      };
    } catch (err) {
      db.prepare(`
        UPDATE opportunity_claims
        SET execution_status = 'FAILED', error_message = ?
        WHERE id = ?
      `).run((err as Error).message, claimId);

      return { success: false, claimId, mode, error: (err as Error).message };
    }
  }
}
