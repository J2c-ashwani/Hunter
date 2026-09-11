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
import { AlgoraFundedIssueAdapter } from '../adapters/algora';
import { MultiPlatformBountyAdapter } from '../adapters/multi-platform';
import { SuperteamEarnAdapter } from '../adapters/superteam';
import { FundedWorkExecutor } from '../executor/funded-work-executor';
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
    const algoraAdapter = new AlgoraFundedIssueAdapter();
    const multiPlatformAdapter = new MultiPlatformBountyAdapter();
    const superteamAdapter = new SuperteamEarnAdapter();
    this.adapters.set('SETTLEMENT_UNCLAIMED', new SettlementAdapter());
    this.adapters.set('BOUNTY_SECURITY', algoraAdapter);
    this.adapters.set('REBATE_PROMOTION', new RebateAdapter());
    this.adapters.set('COMPETITION_PRIZE', new CompetitionAdapter());
    this.adapters.set('MICRO_TASK', new MicroTaskAdapter());
    this.adapters.set('algora.io', algoraAdapter);
    this.adapters.set('github.com', multiPlatformAdapter);
    this.adapters.set('polar.sh', multiPlatformAdapter);
    this.adapters.set('opire.dev', multiPlatformAdapter);
    this.adapters.set('superteam.fun', superteamAdapter);
    this.adapters.set('superteam', superteamAdapter);
  }

  /**
   * Executes a verified opportunity claim
   */
  public async executeClaim(opportunityId: string, forcedMode?: 'DRY_RUN' | 'LIVE'): Promise<ExecutionResult> {
    const db = getDb();
    const now = new Date().toISOString();

    // GLOBAL SAFETY GUARD: No verified revenue source integrated.
    // LIVE execution is disabled system-wide until a source passes the 10-gate certification.
    const globalSettings = await db.queryOne('SELECT live_execution_enabled FROM system_settings WHERE id = ?', ['settings-global']);
    if (!globalSettings?.live_execution_enabled) {
      return {
        success: false,
        mode: 'DRY_RUN',
        error: 'RESEARCH_ONLY: Live execution is disabled. No verified revenue source has passed the 10-gate certification test.',
      };
    }

    // 1. EMERGENCY STOP CHECK
    if (await EmergencyStopManager.isExecutionEmergencyStopActive()) {
      return {
        success: false,
        mode: 'DRY_RUN',
        error: 'EMERGENCY STOP IS ACTIVE: All execution workers are halted.',
      };
    }

    // 2. Fetch Settings
    const settings = await db.queryOne('SELECT * FROM system_settings WHERE id = ?', ['settings-global']) as any;
    const mode: 'DRY_RUN' | 'LIVE' = forcedMode || (settings?.live_execution_enabled ? 'LIVE' : 'DRY_RUN');

    // 3. Fetch Opportunity
    const opp = await db.queryOne('SELECT * FROM opportunities WHERE id = ?', [opportunityId]) as any;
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
      const reason = opp.human_action_required_reason || 'Requires manual identity declaration / verification';
      const instructions = opp.human_action_instructions || 'Please complete the sworn identity declaration and review the official source portal.';
      
      // Update database state to HUMAN_REQUIRED so it appears immediately in the Human Action Required Center
      await db.execute(`
        UPDATE opportunities
        SET status = 'HUMAN_REQUIRED',
            human_action_required_reason = ?,
            human_action_instructions = ?,
            updated_at = ?
        WHERE id = ?
      `, [reason, instructions, now, opp.id]);

      return {
        success: false,
        mode,
        requiresHumanAction: true,
        error: `HUMAN ACTION REQUIRED: ${reason}.`,
      };
    }

    // 6. IDEMPOTENCY LOCK
    const ownerRow = await db.queryOne('SELECT id FROM owner_profile LIMIT 1', []) as { id: string };
    const ownerId = ownerRow?.id || 'owner-pasteur-001';
    const idempotencyKey = createHash('sha256')
      .update(`${ownerId}:${opp.source_domain}:${opp.id}:2026`)
      .digest('hex');

    const existingClaim = await db.queryOne('SELECT id, execution_status FROM opportunity_claims WHERE idempotency_key = ?', [idempotencyKey]) as any;
    if (existingClaim && (existingClaim.execution_status === 'SUCCESS' || existingClaim.execution_status === 'SUBMITTED')) {
      return {
        success: false,
        mode,
        error: `IDEMPOTENCY DUPLICATE: Opportunity already claimed (Claim ID: ${existingClaim.id}).`,
      };
    }

    // 7. PRE-EXECUTION DECAY CHECK (TTL)
    if (opp.deadline && new Date(opp.deadline).getTime() < Date.now()) {
      await db.execute("UPDATE opportunities SET status = 'EXPIRED', updated_at = ? WHERE id = ?", [now, opp.id]);
      return { success: false, mode, error: 'Opportunity has expired.' };
    }

    // 8. Execute via FundedWorkExecutor for GitHub Issue Bounties or via Source Adapter (Superteam/etc.)
    const isGithubBounty = opp.source_domain !== 'superteam.fun' && 
      (opp.category === 'BOUNTY_SECURITY' || ['algora.io', 'github.com', 'polar.sh', 'opire.dev'].includes(opp.source_domain));
    const claimId = existingClaim?.id || `claim-${randomUUID().slice(0, 8)}`; // internal_claim_id

    try {
      // Record in-flight claim
      await db.execute(`
        INSERT INTO opportunity_claims (
          id, opportunity_id, owner_id, idempotency_key, execution_mode,
          execution_status, executed_at, decay_check_passed
        ) VALUES (?, ?, ?, ?, ?, 'EXECUTING', ?, TRUE)
        ON CONFLICT (idempotency_key) DO UPDATE SET execution_status = 'EXECUTING', executed_at = ?, error_message = NULL
      `, [claimId, opp.id, ownerId, idempotencyKey, mode, now, now]);

      if (isGithubBounty) {
        const executorRes = await FundedWorkExecutor.executeBounty({
          opportunityId: opp.id,
          forcedMode: mode,
        });

        if (!executorRes.success) {
          await db.execute(`
            UPDATE opportunity_claims
            SET execution_status = 'FAILED', error_message = ?
            WHERE id = ?
          `, [executorRes.error || 'Execution failed in sandbox pipeline.', claimId]);

          return { success: false, claimId, mode, error: executorRes.error };
        }

        return {
          success: true,
          claimId,
          mode,
          externalReference: executorRes.proof?.githubPrUrl || `PR-#${executorRes.proof?.githubPrNumber}`,
        };
      }

      const adapter = this.adapters.get(opp.source_domain) || this.adapters.get(opp.category) || this.adapters.get('BOUNTY_SECURITY');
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
          provider_bounty_id: opp.provider_bounty_id,
          external_id: opp.provider_bounty_id,
        } as any,
        mode
      );

      // Handle Human Action Required routing
      if (claimResult.requiresHumanAction) {
        const reason = claimResult.humanActionReason || 'Manual action required on portal';
        await db.execute(`
          UPDATE opportunities
          SET status = 'HUMAN_REQUIRED',
              human_action_required_reason = ?,
              human_action_instructions = 'Please review the official portal and complete verification.',
              updated_at = ?
        WHERE id = ?
        `, [reason, now, opp.id]);

        await db.execute(`
          UPDATE opportunity_claims
          SET execution_status = 'REJECTED',
              error_message = ?
          WHERE id = ?
        `, [reason, claimId]);

        return {
          success: false,
          claimId,
          mode,
          requiresHumanAction: true,
          error: reason,
        };
      }

      // Handle Execution Failure
      // HARD ZERO-TRUST RULE: In LIVE mode, claim must have verifiable external proof from the provider/platform
      const isSyntheticRef = typeof claimResult.externalReference === 'string' &&
        (claimResult.externalReference.startsWith('ALGORA-CLAIM-') ||
         claimResult.externalReference.startsWith('BOUNTY-') ||
         claimResult.externalReference.startsWith('SIM-'));

      if (!claimResult.success || (mode === 'LIVE' && (!claimResult.externalReference || isSyntheticRef))) {
        const errorMsg = claimResult.errorMessage ||
          (isSyntheticRef ? 'REJECTED: Local synthetic reference is not valid external proof of bounty submission.' : 'External platform did not confirm claim submission.');
        
        await db.execute(`
          UPDATE opportunity_claims
          SET execution_status = 'FAILED', error_message = ?
          WHERE id = ?
        `, [errorMsg, claimId]);

        return { success: false, claimId, mode, error: errorMsg };
      }

      // Handle Successful Submission
      const extRef = claimResult.externalReference || `SIM-${claimId.slice(-6)}`;
      const extEndpoint = claimResult.externalPullRequestUrl || claimResult.externalSubmissionEndpoint || opp.source_url;

      // Update Claim with Tripartite External Submission Proof
      await db.execute(`
        UPDATE opportunity_claims
        SET execution_status = 'SUBMITTED',
            external_reference = ?,
            external_submission_endpoint = ?,
            response_evidence = ?,
            reconciliation_status = 'PENDING_SETTLEMENT'
        WHERE id = ?
      `, [extRef, extEndpoint, claimResult.responsePayload || null, claimId]);

      // Update Opportunity Status to SUBMITTED
      await db.execute(`
        UPDATE opportunities
        SET status = 'SUBMITTED',
            external_reference = ?,
            external_submission_endpoint = ?,
            status_reason = 'Claim submitted externally with verified external proof. Awaiting settlement on payment rail.',
            updated_at = ?
        WHERE id = ?
      `, [extRef, extEndpoint, now, opp.id]);

      // Record in Financial Ledger as SUBMITTED_VALUE
      await LedgerEngine.recordEntry({
        claimId,
        opportunityId: opp.id,
        bucket: 'SUBMITTED_VALUE',
        grossAmount: opp.reward_amount,
        fees: 0.0,
        currency: opp.reward_currency || 'USD',
        payoutMethod: opp.payout_method as PayoutMethodType,
        purposeCode: opp.payout_purpose_code || 'P0802',
        externalReference: extRef,
        notes: `Claim submitted in ${mode} mode via ${opp.source_domain} [Ref: ${extRef}]`,
      });

      return {
        success: true,
        claimId,
        externalReference: extRef,
        mode,
      };
    } catch (err: any) {
      await db.execute(`
        UPDATE opportunity_claims
        SET execution_status = 'FAILED', error_message = ?
        WHERE id = ?
      `, [err.message, claimId]);

      return { success: false, claimId, mode, error: `Execution exception: ${err.message}` };
    }
  }
}
