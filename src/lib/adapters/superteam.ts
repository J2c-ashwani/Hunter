/**
 * Superteam Earn Source Adapter (P0-1, P0-2, P0-4, P0-6, P0-7, P0-8)
 * System: Autonomous Zero-Cash Internet Opportunity Hunter & Cash Capture Agent
 *
 * Implements BaseSourceAdapter for the official Superteam Earn Agent API.
 * Features:
 * - Autonomous discovery of AGENT_ONLY and AGENT_ALLOWED work.
 * - Categorical risk classes (PaymentConfidenceClass: CLASS_A through CLASS_E).
 * - Zero fabricated probability decimals; policy-driven scoring weights.
 * - Authoritative field parsing: missing fields default strictly to CLASS_E_UNKNOWN.
 * - DeliverableCapabilityGate filtering (rejects video/call/physical requirements).
 * - Telegram profile gating for PROJECT listings without blocking bounties/hackathons.
 * - Statistical competition analysis only (zero competitor plagiarism).
 * - Pre-submission live re-verification gate (re-checks agent access, deadline, and compensation before submit).
 * - Autonomous submission via POST /api/agents/submissions/create.
 */

import { BaseSourceAdapter, SourceCandidate, ClaimExecutionResult } from './base';
import { OpportunityCategory } from '@/types';
import { SuperteamClient, SuperteamListingItem, SuperteamListingDetail } from './superteam-client';
import { SuperteamContractParser } from './superteam-contract-parser';
import { SuperteamDeliverableRouter } from './superteam-deliverable-router';
import { OpportunityAdmissionGate } from '../engine/opportunity-admission-gate';
import { Opportunity } from '@/types';

export type PaymentConfidenceClass =
  | 'CLASS_A_EXTERNALLY_VERIFIED_ESCROW'
  | 'CLASS_B_FIXED_PRIZE_POOL'
  | 'CLASS_C_VERIFIED_SPONSOR_COMMITMENT'
  | 'CLASS_D_VARIABLE_COMPENSATION'
  | 'CLASS_E_UNKNOWN';

/**
 * Policy-defined ranking weights used solely for REVENUE_PRIORITY_SCORE heuristic sorting.
 * P1: Never presented as empirical payout probabilities or multiplied into expected dollars.
 */
export const SUPERTEAM_REVENUE_PRIORITY_WEIGHTS: Record<PaymentConfidenceClass, number> = {
  CLASS_A_EXTERNALLY_VERIFIED_ESCROW: 1.0,
  CLASS_B_FIXED_PRIZE_POOL: 0.85,
  CLASS_C_VERIFIED_SPONSOR_COMMITMENT: 0.7,
  CLASS_D_VARIABLE_COMPENSATION: 0.4,
  CLASS_E_UNKNOWN: 0.25,
};

export const SUPERTEAM_RISK_WEIGHTS = SUPERTEAM_REVENUE_PRIORITY_WEIGHTS; // backwards-compatible alias

export class SuperteamEarnAdapter extends BaseSourceAdapter {
  readonly id = 'superteam-earn';
  readonly name = 'Superteam Earn Agent Network';
  readonly category: OpportunityCategory = 'BOUNTY_SECURITY';
  readonly sourceDomain = 'superteam.fun';
  readonly defaultRateLimitPerMinute = 30;

  /**
   * Evaluates authoritative payment confidence class from listing contract.
   * P0-1: Missing fields default strictly to CLASS_E_UNKNOWN.
   * Sponsor history NEVER converts UNKNOWN into VERIFIED_ESCROW.
   */
  public static evaluatePaymentConfidence(detail: SuperteamListingDetail): {
    confidenceClass: PaymentConfidenceClass;
    paymentRiskWeight: number;
  } {
    const rawDetail = detail as any;
    let confidenceClass: PaymentConfidenceClass = 'CLASS_E_UNKNOWN';

    if (rawDetail.paymentStructure === 'VERIFIED_ESCROW' || rawDetail.escrowStatus === 'FUNDED') {
      confidenceClass = 'CLASS_A_EXTERNALLY_VERIFIED_ESCROW';
    } else if (detail.type === 'bounty' || detail.type === 'hackathon') {
      confidenceClass = 'CLASS_B_FIXED_PRIZE_POOL';
    } else if (detail.sponsor && detail.sponsor.name && detail.sponsor.name.trim().length > 0) {
      confidenceClass = 'CLASS_C_VERIFIED_SPONSOR_COMMITMENT';
    } else if (rawDetail.isVariableReward === true || rawDetail.paymentStructure === 'VARIABLE') {
      confidenceClass = 'CLASS_D_VARIABLE_COMPENSATION';
    } else {
      confidenceClass = 'CLASS_E_UNKNOWN';
    }

    return {
      confidenceClass,
      paymentRiskWeight: SUPERTEAM_RISK_WEIGHTS[confidenceClass],
    };
  }

  /**
   * Discover live agent-eligible opportunities from Superteam Earn.
   */
  public async discoverCandidates(): Promise<SourceCandidate[]> {
    try {
      // 1. Ensure idempotent agent registration (P0-2)
      await SuperteamClient.ensureAgentRegistered();

      // 2. Fetch live listings
      const liveListings = await SuperteamClient.getLiveListings({ take: 20 });
      const candidates: SourceCandidate[] = [];

      for (const item of liveListings) {
        try {
          // Fetch full listing detail contract
          const detail = await SuperteamClient.getListingDetails(item.slug);

          const reward = Number(detail.rewardAmount || item.rewardAmount || 0);
          const currency = detail.rewardCurrency || item.rewardCurrency || 'USDC';
          const isAgentOnly = detail.agentAccess === 'AGENT_ONLY';
          const lane = detail.type === 'project' ? 'PROJECT' : detail.type === 'hackathon' ? 'HACKATHON' : 'BOUNTY';

          const hasOperatorTelegram = Boolean(process.env.SUPERTEAM_OPERATOR_TELEGRAM);
          const isProjectMissingTelegram = detail.type === 'project' && !hasOperatorTelegram;

          // Categorical Risk Classification (P0-1)
          const { confidenceClass, paymentRiskWeight } = SuperteamEarnAdapter.evaluatePaymentConfidence(detail);

          // Evaluate against OpportunityAdmissionGate
          const admission = OpportunityAdmissionGate.evaluate({
            providerDomain: 'superteam.fun',
            externalId: detail.id,
            title: detail.title,
            description: detail.description || '',
            rewardAmount: reward,
            rewardCurrency: currency,
            lane,
            isActive: detail.status === 'ACTIVE' || detail.status === 'LIVE' || !detail.status,
            deadline: detail.deadline,
            competingSubmissionsCount: detail.totalSubmissions || item.totalSubmissions || 0,
            isAgentOnly,
            requirements: detail.requirements,
            skills: detail.skills,
            deliverables: detail.deliverables,
            telegramRequired: detail.type === 'project',
            operatorTelegramConfigured: hasOperatorTelegram,
            providerSnapshotFetchedAt: new Date().toISOString(),
            providerSnapshotAgeSeconds: 0,
          });

          // If project is missing telegram or terminal rejection, flag appropriately
          let automationAllowed = admission.admitted;
          if (isProjectMissingTelegram || admission.status === 'REJECTED_TERMINAL') {
            automationAllowed = false;
          }

          const candidate: SourceCandidate = {
            rawTitle: `[Superteam ${detail.agentAccess}] ${detail.title} ($${reward} ${currency})`,
            sourceUrl: `https://superteam.fun/earn/listing/${detail.slug}`,
            sourceDomain: 'superteam.fun',
            sourceType: 'API',
            category: 'BOUNTY_SECURITY',
            rawText: detail.description || detail.title,
            claimedRewardAmount: reward,
            rewardCurrency: currency,
            estimatedTimeSeconds: 7200, // 2 hours default
            requiresCash: false,
            requiresPurchase: false,
            requiresNegotiation: false,
            payoutMethod: confidenceClass === 'CLASS_A_EXTERNALLY_VERIFIED_ESCROW'
              ? 'EXTERNALLY_VERIFIED_ESCROW'
              : (confidenceClass === 'CLASS_B_FIXED_PRIZE_POOL' ? 'FIXED_PRIZE_POOL' : 'LISTING_SPECIFIC'),
            deadline: detail.deadline,
            providerBountyId: detail.id,
            providerStatus: admission.status === 'REJECTED_TERMINAL' ? 'REJECTED_TERMINAL' : (detail.status || 'ACTIVE'),
            fundingStatus: 'VERIFIED_REWARD',
            fundingClass:
              confidenceClass === 'CLASS_A_EXTERNALLY_VERIFIED_ESCROW'
                ? 'PREFUNDED_VERIFIED'
                : confidenceClass === 'CLASS_B_FIXED_PRIZE_POOL' || confidenceClass === 'CLASS_C_VERIFIED_SPONSOR_COMMITMENT'
                ? 'PAYMENT_COMMITMENT_VERIFIED'
                : 'UNVERIFIED_BOUNTY',
            isAuthorizedFundedProgram: admission.admitted,
            programScopeVerified: admission.admitted,
            automationAllowed,
            paymentConfidenceClass: confidenceClass,
            paymentRiskWeight,
            revenuePriorityWeight: paymentRiskWeight,
            revenuePriorityScore: Number((reward * paymentRiskWeight).toFixed(2)),
            competingPrCount: detail.totalSubmissions || 0,
          };

          candidates.push(candidate);
        } catch (detailErr: any) {
          console.warn(`[SuperteamAdapter] Skipping listing '${item.slug}':`, detailErr.message);
        }
      }

      this.recordSuccess();
      return candidates;
    } catch (err: any) {
      this.recordFailure();
      console.error('[SuperteamAdapter] Error discovering listings:', err.message);
      return [];
    }
  }

  /**
   * Execute autonomous submission for an admitted Superteam opportunity.
   * Features:
   * - Pre-submission live re-verification (checks agentAccess, status, deadline, reward before submitting).
   * - Resolves correct external listing ID (fixes internal UUID bug).
   */
  public async executePermittedClaim(
    opp: Opportunity,
    mode: 'DRY_RUN' | 'LIVE'
  ): Promise<ClaimExecutionResult> {
    if (mode === 'DRY_RUN') {
      return {
        success: true,
        reason: 'Dry run submission simulated successfully.',
        externalReference: `SIM-SUPERTEAM-${opp.id}`,
      };
    }

    try {
      // Resolve authoritative external listing ID / slug
      const targetListingId = opp.providerBountyId || (opp as any).provider_bounty_id || (opp as any).external_id || opp.id;
      const url = opp.sourceUrl || (opp as any).source_url || '';
      const slugMatch = url ? url.split('/listing/')[1] : null;
      const slugOrId = slugMatch || targetListingId;

      // 1. Pre-Submission Live Re-Verification Gate (Operational requirement)
      const preCheck = await SuperteamClient.verifyListingBeforeSubmission(
        slugOrId,
        opp.rewardAmount ? Number(opp.rewardAmount) : undefined,
        undefined,
        opp.id
      );

      if (!preCheck.eligible) {
        return {
          success: false,
          errorMessage: `Pre-submission re-verification failed: ${preCheck.reason}`,
        };
      }

      // 2. Parse Listing Deliverable Contract (P0-3)
      const listingDetail = preCheck.listing || await SuperteamClient.getListingDetails(slugOrId);
      const contract = SuperteamContractParser.parseContract(listingDetail);

      if (!contract.isAutonomousExecutable) {
        return {
          success: false,
          errorMessage: `Deliverable contract is not autonomous-executable: ${contract.rejectionReason}`,
        };
      }

      // 3. Build Genuine Production Deliverable via Deliverable Router & Quality Gate
      const telegramHandle = process.env.SUPERTEAM_OPERATOR_TELEGRAM || undefined;
      const deliverable = await SuperteamDeliverableRouter.buildDeliverable(
        listingDetail,
        contract,
        telegramHandle
      );

      if (!deliverable.success) {
        return {
          success: false,
          errorMessage: `Deliverable creation failed: ${deliverable.error}`,
        };
      }

      // 4. Submit verified deliverable with full metadata
      const result = await SuperteamClient.submitWork({
        listingId: targetListingId,
        link: deliverable.deliverableUrl,
        otherInfo: deliverable.technicalSummary,
        eligibilityAnswers: deliverable.eligibilityAnswers,
        ask: deliverable.ask,
        telegram: deliverable.telegram,
      });

      return {
        success: true,
        externalReference: result.submissionId,
        responsePayload: JSON.stringify(result),
      };
    } catch (err: any) {
      return {
        success: false,
        errorMessage: `Superteam submission failed: ${err.message}`,
      };
    }
  }
}
