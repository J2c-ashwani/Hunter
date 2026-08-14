/**
 * Autonomous Execution Worker & HITL Controller
 * System: Autonomous Zero-Cash Internet Opportunity Hunter & Cash Capture Agent
 */

import { getDb } from '../db';
import { EmergencyStopManager } from '../engine/emergency';
import { LedgerEngine } from '../engine/ledger';
import { Opportunity, PayoutMethodType } from '@/types';
import { SettlementAdapter } from '../adapters/settlement';
import { BountyAdapter } from '../adapters/bounty';
import { RebateAdapter } from '../adapters/rebate';
import { MicroTaskAdapter } from '../adapters/microtask';
import { CompetitionAdapter } from '../adapters/competition';
import { randomUUID, createHash } from 'crypto';

export class ExecutionWorker {
  private adapters = new Map<string, any>([
    ['SETTLEMENT_UNCLAIMED', new SettlementAdapter()],
    ['BOUNTY_SECURITY', new BountyAdapter()],
    ['REBATE_PROMOTION', new RebateAdapter()],
    ['MICRO_TASK', new MicroTaskAdapter()],
    ['COMPETITION_PRIZE', new CompetitionAdapter()],
  ]);

  /**
   * Executes an opportunity claim with strict safety, idempotency, and mode checks
   */
  public async executeClaim(
    opportunityId: string,
    forcedMode?: 'DRY_RUN' | 'LIVE'
  ): Promise<{
    success: boolean;
    claimId?: string;
    mode: 'DRY_RUN' | 'LIVE';
    receiptReference?: string;
    error?: string;
  }> {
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

    // 5. HUMAN-IN-THE-LOOP CHECK
    if (opp.automation_status === 'AUTOMATION_PROHIBITED' || opp.status === 'HUMAN_REQUIRED') {
      return {
        success: false,
        mode,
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
    if (existingClaim && existingClaim.execution_status === 'SUCCESS') {
      return {
        success: false,
        mode,
        error: `IDEMPOTENCY DUPLICATE: Opportunity already successfully claimed (Claim ID: ${existingClaim.id}).`,
      };
    }

    // 7. PRE-EXECUTION DECAY CHECK (TTL)
    // Verify that deadline has not passed
    if (opp.deadline && new Date(opp.deadline).getTime() < Date.now()) {
      db.prepare("UPDATE opportunities SET status = 'EXPIRED', updated_at = ? WHERE id = ?").run(now, opp.id);
      return { success: false, mode, error: 'Opportunity has expired.' };
    }

    // 8. Execute via adapter
    const adapter = this.adapters.get(opp.category) || new SettlementAdapter();
    const claimId = `claim-${randomUUID().slice(0, 8)}`;

    try {
      // Record in-flight claim
      db.prepare(`
        INSERT INTO opportunity_claims (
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
        } as Opportunity,
        mode
      );

      if (!claimResult.success) {
        db.prepare(`
          UPDATE opportunity_claims
          SET execution_status = 'FAILED', error_message = ?
          WHERE id = ?
        `).run(claimResult.errorMessage || 'Execution failed', claimId);

        return { success: false, claimId, mode, error: claimResult.errorMessage };
      }

      // Update Claim Success
      const receipt = claimResult.receiptReference || `REC-${Date.now()}`;
      db.prepare(`
        UPDATE opportunity_claims
        SET execution_status = 'SUCCESS', receipt_reference = ?,
            submission_payload = ?, response_evidence = ?
        WHERE id = ?
      `).run(
        receipt,
        JSON.stringify({ triggeredBy: 'ExecutionWorker', mode }),
        claimResult.responsePayload || 'OK',
        claimId
      );

      // Update Opportunity State
      const newStatus = mode === 'LIVE' ? 'PAYOUT_PENDING' : 'COMPLETED';
      db.prepare(`
        UPDATE opportunities
        SET status = ?, status_reason = ?, updated_at = ?
        WHERE id = ?
      `).run(
        newStatus,
        `Claim executed in ${mode} mode (Receipt: ${receipt}).`,
        now,
        opp.id
      );

      // Record in Double-Entry Ledger
      LedgerEngine.recordEntry({
        claimId,
        opportunityId: opp.id,
        bucket: mode === 'LIVE' ? 'PENDING_VALUE' : 'ATTEMPTED_VALUE',
        grossAmount: opp.reward_amount,
        fees: opp.reward_amount > 10 ? 0.50 : 0.0,
        currency: opp.reward_currency || 'USD',
        payoutMethod: opp.payout_method as PayoutMethodType,
        purposeCode: opp.payout_purpose_code || 'P0802',
        transactionReference: receipt,
        notes: `Executed claim in ${mode} mode [Purpose: ${opp.payout_purpose_code || 'P0802'}]`,
      });

      // Audit Log
      db.prepare(`
        INSERT INTO audit_logs (
          id, timestamp, worker_name, action, target_id, actor, policy_check_result, reason, metadata
        ) VALUES (?, ?, 'ExecutionWorker', 'CLAIM_EXECUTED', ?, 'AUTONOMOUS_AGENT', 'PASS', ?, ?)
      `).run(
        `audit-${randomUUID().slice(0, 8)}`,
        now,
        opp.id,
        `Executed ${mode} claim for $${opp.reward_amount} (Receipt: ${receipt})`,
        JSON.stringify({ claimId, mode, receipt })
      );

      return {
        success: true,
        claimId,
        mode,
        receiptReference: receipt,
      };
    } catch (err: any) {
      console.error('[ExecutionWorker] Error executing claim:', err);
      db.prepare(`
        UPDATE opportunity_claims
        SET execution_status = 'FAILED', error_message = ?
        WHERE id = ?
      `).run(err.message || 'Execution error', claimId);

      return { success: false, claimId, mode, error: err.message };
    }
  }
}
