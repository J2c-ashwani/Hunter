/**
 * Autonomous Discovery Worker
 * System: Autonomous Zero-Cash Internet Opportunity Hunter & Cash Capture Agent
 */

import { getDb } from '../db';
import { SettlementAdapter } from '../adapters/settlement';
import { BountyAdapter } from '../adapters/bounty';
import { RebateAdapter } from '../adapters/rebate';
import { MicroTaskAdapter } from '../adapters/microtask';
import { CompetitionAdapter } from '../adapters/competition';
import { LiveSecurityBountyAdapter, LiveSettlementPublicAdapter } from '../adapters/live-sources';
import { AlgoraFundedIssueAdapter } from '../adapters/algora';
import { AlgoraMoneyIndexAdapter } from '../adapters/algora-money-index';
import { MultiPlatformBountyAdapter } from '../adapters/multi-platform';
import { SuperteamEarnAdapter } from '../adapters/superteam';
import { IssueHuntAdapter } from '../adapters/issuehunt';
import { VerificationEngine } from '../engine/verification';
import { EligibilityEngine } from '../engine/eligibility';
import { ScoringEngine } from '../engine/scoring';
import { PurposeCodeEngine } from '../engine/purpose-code';
import { HardPolicyEngine } from '../engine/policy';
import { AuthoritativeBountyVerifier } from '../engine/bounty-verifier';
import { PayoutRailGate } from '../engine/payout-rail-gate';
import { ClaimProtocolGate } from '../engine/claim-protocol-gate';
import { OwnerProfile, Opportunity, PriorityTier, UrgencyLevel, PayoutMethodType, FundingClass } from '@/types';
import { randomUUID } from 'crypto';

export class DiscoveryWorker {
  // Active payable revenue sources only (legacy Algora wound down; re-enable only with ENABLE_LEGACY_ALGORA=true)
  private adapters = [
    new SuperteamEarnAdapter(),
    new IssueHuntAdapter(),
    new MultiPlatformBountyAdapter(),
    ...(process.env.ENABLE_LEGACY_ALGORA === 'true'
      ? [new AlgoraMoneyIndexAdapter(), new AlgoraFundedIssueAdapter()]
      : []),
    new BountyAdapter(),
    new CompetitionAdapter(),
  ];

  public async runDiscoveryCycle(): Promise<{
    discoveredCount: number;
    verifiedCount: number;
    eligibleCount: number;
    scamsRejectedCount: number;
  }> {
    const db = getDb();
    const now = new Date().toISOString();

    // 1. Fetch Owner Profile
    const ownerRow = await db.queryOne('SELECT * FROM owner_profile LIMIT 1') as any;
    if (!ownerRow) {
      console.warn('[DiscoveryWorker] No owner profile configured. Aborting discovery.');
      return { discoveredCount: 0, verifiedCount: 0, eligibleCount: 0, scamsRejectedCount: 0 };
    }

    function safeArray(val: any, fallback: string[]): string[] {
      if (!val) return fallback;
      if (Array.isArray(val)) return val;
      if (typeof val === 'string') {
        try {
          const parsed = JSON.parse(val);
          if (Array.isArray(parsed)) return parsed;
        } catch {
          return val.split(',').map((s: string) => s.trim().replace(/^["']|["']$/g, '')).filter(Boolean);
        }
      }
      return fallback;
    }

    const owner: OwnerProfile = {
      id: ownerRow.id,
      fullName: ownerRow.full_name,
      email: ownerRow.email,
      country: ownerRow.country,
      region: ownerRow.region,
      jurisdictions: safeArray(ownerRow.jurisdictions, ['GLOBAL']),
      languages: safeArray(ownerRow.languages, ['English']),
      paypalEmail: ownerRow.paypal_email,
      paypalKycVerified: Boolean(ownerRow.paypal_kyc_verified),
      bankAccountConfigured: Boolean(ownerRow.bank_account_configured),
      bankRoutingDetailsMasked: ownerRow.bank_routing_details_masked,
      taxPanProvided: Boolean(ownerRow.tax_pan_provided),
      purposeCode: ownerRow.purpose_code,
      verifiedPlatforms: safeArray(ownerRow.verified_platforms, []),
      createdAt: ownerRow.created_at,
      updatedAt: ownerRow.updated_at,
    };

    let discoveredCount = 0;
    let verifiedCount = 0;
    let eligibleCount = 0;
    let scamsRejectedCount = 0;

    // Scan all adapters concurrently in parallel for sub-3-second execution
    const adapterResults = await Promise.allSettled(
      this.adapters.map(async (adapter) => {
        const scanStart = Date.now();
        let scanStatus = 'SKIPPED';
        let scanError: string | null = null;
        let adapterCandidateCount = 0;

        if (!adapter.isAvailable()) {
          scanStatus = 'CIRCUIT_OPEN';
          const scanDuration = Date.now() - scanStart;
          try {
            await db.execute(`
              UPDATE source_adapters SET
                last_scanned_at = ?, last_scan_status = ?, last_scan_duration_ms = ?,
                last_scan_candidates_found = 0, last_scan_error = ?, updated_at = ?
              WHERE id = ?
            `, [now, scanStatus, scanDuration, 'Circuit breaker open', now, adapter.id]);
          } catch (e) { /* ignore */ }
          return [];
        }

        try {
          const candidates = await adapter.discoverCandidates();
          adapterCandidateCount = candidates.length;
          scanStatus = 'SUCCESS';
          adapter.recordSuccess();
          const scanDuration = Date.now() - scanStart;
          try {
            await db.execute(`
              UPDATE source_adapters SET
                last_scanned_at = ?, last_scan_status = ?, last_scan_duration_ms = ?,
                last_scan_candidates_found = ?, last_scan_error = NULL, updated_at = ?
              WHERE id = ?
            `, [now, scanStatus, scanDuration, adapterCandidateCount, now, adapter.id]);
          } catch (e) { /* ignore */ }
          return candidates;
        } catch (err: any) {
          scanStatus = 'ERROR';
          scanError = (err.message || 'Discovery error').slice(0, 500);
          adapter.recordFailure();
          const scanDuration = Date.now() - scanStart;
          try {
            await db.execute(`
              UPDATE source_adapters SET
                last_scanned_at = ?, last_scan_status = ?, last_scan_duration_ms = ?,
                last_scan_candidates_found = 0, last_scan_error = ?, updated_at = ?
              WHERE id = ?
            `, [now, scanStatus, scanDuration, scanError, now, adapter.id]);
          } catch (e) { /* ignore */ }
          return [];
        }
      })
    );

    const allCandidates = adapterResults.flatMap((r) => (r.status === 'fulfilled' ? r.value : []));
    discoveredCount = allCandidates.length;

    for (const candidate of allCandidates) {
      // GLOBAL HONEYPOT GATE — authoritative blocklist applied regardless of adapter source.
      // This is the single choke-point that prevents agent benchmarks, practice fixtures,
      // and honeypot repos from ever entering the database or execution pipeline.
      if (HardPolicyEngine.isHoneypotOrFixture(candidate.sourceUrl)) {
        continue; // Hard-reject honeypot — never enters DB
      }

      // Note: We intentionally do NOT skip existing candidates here.
      // The INSERT ... ON CONFLICT (source_url) DO UPDATE below handles dedup
      // while also refreshing funding_class, automation_status, and status
      // with the latest adapter evidence on each discovery cycle.
      // Look up existing ID so evidence/audit FKs reference the correct record.
      const existingOpp = await db.queryOne('SELECT id FROM opportunities WHERE source_url = ?', [candidate.sourceUrl]) as { id: string } | undefined;

      // 2. Multi-Tier Verification
      const verification = VerificationEngine.verifyOpportunity(
        {
          title: candidate.rawTitle,
          sourceUrl: candidate.sourceUrl,
          sourceDomain: candidate.sourceDomain,
          sourceType: candidate.sourceType,
              category: candidate.category,
              rewardAmount: candidate.claimedRewardAmount,
              rewardCurrency: candidate.rewardCurrency,
              cashRequired: candidate.cashAmountRequired ?? 0,
              purchaseRequired: candidate.requiresPurchase,
              negotiationRequired: candidate.requiresNegotiation,
              payoutMethod: candidate.payoutMethod as PayoutMethodType,
            },
            candidate.rawText
          );

          const oppId = existingOpp?.id || `opp-${randomUUID().slice(0, 8)}`;

          if (!verification.verified) {
            // Rejected / Scam suspected
            scamsRejectedCount += 1;
            await db.execute(`
              INSERT INTO opportunities (
                id, title, category, source_url, source_domain, source_type, description,
                reward_amount, reward_currency, net_usd_equivalent, estimated_time_seconds,
                cash_required, negotiation_required, purchase_required, eligibility_status,
                automation_status, payout_method, deadline, urgency, legitimacy_score,
                eligibility_score, payout_certainty, risk_score, expected_net_value,
                money_per_minute, priority_score, priority_tier, status, status_reason,
                first_seen_at, last_verified_at, expires_at, created_at, updated_at
              ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'INELIGIBLE', 'RESEARCH_ONLY', ?, ?, 'NORMAL', 0, 0, 0, 100, 0, 0, 0, 'P5', 'SCAM_SUSPECTED', ?, ?, ?, ?, ?, ?)
              ON CONFLICT (source_url) DO NOTHING
            `, [
              oppId, candidate.rawTitle, candidate.category, candidate.sourceUrl, candidate.sourceDomain,
              candidate.sourceType, candidate.rawText.slice(0, 300), candidate.claimedRewardAmount,
              candidate.rewardCurrency, 0, candidate.estimatedTimeSeconds,
              candidate.cashAmountRequired || 1, 0, 1, candidate.payoutMethod,
              candidate.deadline || null, verification.reason, now, now, candidate.deadline || null, now, now
            ]);

            // Audit log
            await db.execute(`
              INSERT INTO audit_logs (
                id, timestamp, worker_name, action, target_id, actor, policy_check_result, reason, metadata
              ) VALUES (?, ?, 'DiscoveryWorker', 'VERIFICATION_REJECTED', ?, 'AUTONOMOUS_AGENT', 'BLOCKED', ?, ?)
            `, [`audit-${randomUUID().slice(0, 8)}`, now, oppId, verification.reason, JSON.stringify({})]);
            continue;
          }

          verifiedCount += 1;

          // 3. Eligibility Check
          const eligibility = EligibilityEngine.evaluateEligibility(owner, {
            jurisdictions: ['GLOBAL', 'IN', 'US'],
            requiresPaypalKyc: candidate.payoutMethod === 'PAYPAL',
            requiresBankAccount: candidate.payoutMethod === 'BANK_TRANSFER',
          });

          if (eligibility.status === 'ELIGIBLE') {
            eligibleCount += 1;
          }

          // 4. Scoring Engine & Fresh Bounty Sniper Fast Lane
          // Fast Lane: <2h age, 0 competing PRs, >=$25 reward, <=45m effort -> immediate EXPIRING_NOW priority
          const isFreshSniperCandidate =
            candidate.issueAgeMinutes !== undefined &&
            candidate.issueAgeMinutes < 120 &&
            (candidate.competingPrCount ?? 0) === 0 &&
            candidate.claimedRewardAmount >= 25 &&
            candidate.estimatedTimeSeconds <= 2700;

          let urgency: UrgencyLevel = 'NORMAL';
          if (isFreshSniperCandidate) {
            urgency = 'EXPIRING_NOW';
          } else if (candidate.deadline) {
            urgency = 'EXPIRING_SOON';
          }

          const score = ScoringEngine.calculateOpportunityScore({
            rewardAmount: candidate.claimedRewardAmount,
            rewardCurrency: candidate.rewardCurrency,
            estimatedTimeSeconds: candidate.estimatedTimeSeconds,
            legitimacyScore: verification.legitimacyScore,
            eligibilityScore: eligibility.score,
            payoutCertainty: verification.payoutCertainty,
            riskScore: verification.riskScore,
            urgency,
            cashRequired: 0,
            issueAgeMinutes: candidate.issueAgeMinutes,
            competingPrCount: candidate.competingPrCount,
            payerPayoutProbability: candidate.payerPayoutProbability,
          });

          // Determine Opportunity State
          let status = 'RESEARCH_DISCOVERED';
          let humanActionReason: string | null = null;
          let humanActionInstructions: string | null = null;

          // ── Funding Classification: Authoritative Verification Engine ──
          // FOUNDER INVARIANT:
          // A candidate that satisfies ALL executable gates:
          // - Authoritative bounty verified
          // - Amount verified >= $25
          // - Bounty active
          // - Payout receivable (Stripe Connect / Wallet ready)
          // - Claim protocol executable
          // MUST transition automatically to READY + AUTOMATION_ALLOWED!
          // No manual approval. No SQL query. No founder click.
          
          let automationStatus = 'RESEARCH_ONLY';
          let fundingClass: FundingClass = candidate.fundingClass || 'UNVERIFIED_BOUNTY';
          const hasRealReward = candidate.claimedRewardAmount > 0;
          const isNotScam = verification.legitimacyScore > 20;

          // P0-1 Stage 1 Expiration & Freshness Gate: Fail closed on passed deadlines
          let isExpired = false;
          if (candidate.deadline) {
            const deadlineMs = Date.parse(candidate.deadline);
            if (isNaN(deadlineMs) || Date.now() > deadlineMs) {
              isExpired = true;
            }
          }
          if (candidate.providerStatus && ['EXPIRED', 'CLOSED', 'COMPLETED', 'REJECTED_TERMINAL'].includes(candidate.providerStatus.toUpperCase())) {
            isExpired = true;
          }

          let statusReason = verification.reason;
          if (isExpired) {
            status = 'REJECTED_TERMINAL';
            automationStatus = 'RESEARCH_ONLY';
            statusReason = 'OPPORTUNITY_EXPIRED';
          } else if (hasRealReward && isNotScam && candidate.claimedRewardAmount >= 25) {
            try {
              const authResult = await AuthoritativeBountyVerifier.verify(
                candidate.sourceUrl,
                candidate.sourceDomain,
                candidate.claimedRewardAmount,
                candidate.rawText
              );

              if (authResult.verified && authResult.authoritativeAmount >= 25) {
                const rail = PayoutRailGate.checkReceivable(candidate.sourceDomain, candidate.payoutMethod);
                const claim = ClaimProtocolGate.checkClaimProtocol(candidate.sourceDomain, candidate.rawText);

                if (rail.receivable && claim.claimExecutable) {
                  status = 'READY';
                  automationStatus = 'AUTOMATION_ALLOWED';
                  fundingClass = authResult.fundingClass;
                  candidate.claimedRewardAmount = authResult.authoritativeAmount;
                  score.calculationBreakdown.grossRewardUsd = authResult.authoritativeAmount;
                } else if (!rail.receivable) {
                  status = 'PAYOUT_RAIL_UNAVAILABLE';
                }
              } else if (!authResult.verified && authResult.rejectionCategory) {
                status = authResult.rejectionCategory;
              }
            } catch {
              // Maintain RESEARCH_DISCOVERED on transient network error
            }
          }

          // Resolve Dynamic Purpose Code
          const purposeClassification = PurposeCodeEngine.resolvePurposeCode(
            candidate.category,
            candidate.rawTitle,
            candidate.rawText
          );

          // Insert Opportunity
          await db.execute(`
            INSERT INTO opportunities (
              id, title, category, source_url, source_domain, source_type, description,
              reward_amount, reward_currency, net_usd_equivalent, estimated_time_seconds,
              cash_required, negotiation_required, purchase_required, eligibility_status,
              automation_status, payout_method, payout_purpose_code, external_submission_endpoint,
              funding_class, provider_bounty_id, provider_status, sponsor_identity,
              payment_condition, authoritative_evidence_url, payer_reputation_passes,
              deadline, urgency, legitimacy_score,
              eligibility_score, payout_certainty, risk_score, expected_net_value,
              money_per_minute, priority_score, priority_tier, status, status_reason,
              human_action_required_reason, human_action_instructions,
              first_seen_at, last_verified_at, expires_at, created_at, updated_at
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
            ON CONFLICT (source_url) DO UPDATE SET
              reward_amount = EXCLUDED.reward_amount,
              net_usd_equivalent = EXCLUDED.net_usd_equivalent,
              funding_class = EXCLUDED.funding_class,
              provider_bounty_id = EXCLUDED.provider_bounty_id,
              provider_status = EXCLUDED.provider_status,
              sponsor_identity = EXCLUDED.sponsor_identity,
              payment_condition = EXCLUDED.payment_condition,
              authoritative_evidence_url = EXCLUDED.authoritative_evidence_url,
              payer_reputation_passes = EXCLUDED.payer_reputation_passes,
              legitimacy_score = EXCLUDED.legitimacy_score,
              eligibility_score = EXCLUDED.eligibility_score,
              payout_certainty = EXCLUDED.payout_certainty,
              risk_score = EXCLUDED.risk_score,
              expected_net_value = EXCLUDED.expected_net_value,
              money_per_minute = EXCLUDED.money_per_minute,
              priority_score = EXCLUDED.priority_score,
              priority_tier = EXCLUDED.priority_tier,
              automation_status = CASE
                WHEN EXCLUDED.status = 'REJECTED_TERMINAL' THEN 'RESEARCH_ONLY'
                WHEN EXCLUDED.automation_status = 'AUTOMATION_ALLOWED' THEN 'AUTOMATION_ALLOWED'
                ELSE opportunities.automation_status
              END,
              status = CASE
                WHEN EXCLUDED.status = 'REJECTED_TERMINAL' THEN 'REJECTED_TERMINAL'
                WHEN opportunities.status IN ('EXECUTION_SUBMITTED', 'EXECUTION_FAILED', 'SETTLED', 'HUMAN_REQUIRED', 'EXPIRED', 'SCAM_SUSPECTED') THEN opportunities.status
                WHEN EXCLUDED.status = 'READY' THEN 'READY'
                WHEN opportunities.status = 'READY' THEN 'READY'
                ELSE EXCLUDED.status END,
              status_reason = CASE
                WHEN EXCLUDED.status = 'REJECTED_TERMINAL' THEN EXCLUDED.status_reason
                ELSE opportunities.status_reason
              END,
              last_verified_at = EXCLUDED.last_verified_at,
              updated_at = EXCLUDED.updated_at
          `, [
            oppId, candidate.rawTitle, candidate.category, candidate.sourceUrl, candidate.sourceDomain,
            candidate.sourceType, candidate.rawText.trim().slice(0, 400), candidate.claimedRewardAmount,
            candidate.rewardCurrency, score.calculationBreakdown.grossRewardUsd, candidate.estimatedTimeSeconds,
            0, 0, 0, eligibility.status,
            automationStatus,
            candidate.payoutMethod, purposeClassification.purposeCode, candidate.officialSubmissionEndpoint || null,
            fundingClass, candidate.providerBountyId || null, candidate.providerStatus || null, candidate.sponsorIdentity || null,
            candidate.paymentCondition || null, candidate.authoritativeEvidenceUrl || null, candidate.payerReputationPasses ? 1 : 0,
            candidate.deadline || null, urgency,
            score.legitimacyScore, score.eligibilityScore, score.payoutCertainty, score.riskScore,
            score.expectedNetValue, score.moneyPerMinute, score.priorityScore, score.priorityTier,
            status, statusReason, humanActionReason, humanActionInstructions,
            now, now, candidate.deadline || null, now, now
          ]);

          // Save Evidence
          await db.execute(`
            INSERT INTO opportunity_evidence (
              id, opportunity_id, source_url, terms_snapshot_text, reward_proof_text,
              eligibility_citations, automation_permission_citations, sha256_hash, captured_at
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
            ON CONFLICT DO NOTHING
          `, [
            `evid-${randomUUID().slice(0, 8)}`,
            oppId,
            candidate.sourceUrl,
            verification.evidence.termsSnapshotText,
            verification.evidence.rewardProofText,
            JSON.stringify(verification.evidence.eligibilityCitations),
            JSON.stringify(verification.evidence.automationPermissionCitations),
            verification.evidence.sha256Hash,
            now
          ]);

          // Audit Log
          await db.execute(`
            INSERT INTO audit_logs (
              id, timestamp, worker_name, action, target_id, actor, policy_check_result, reason, metadata
            ) VALUES (?, ?, 'DiscoveryWorker', 'OPPORTUNITY_INGESTED', ?, 'AUTONOMOUS_AGENT', 'PASS', ?, ?)
          `, [
            `audit-${randomUUID().slice(0, 8)}`,
            now,
            oppId,
            `Scored ${score.priorityScore}/100 (${score.priorityTier}), $/min: $${score.moneyPerMinute}/min`,
            JSON.stringify({ score })
          ]);
        }

    // 1. Quarantine any previously ingested honeypot/fixture opportunities in the DB
    await db.execute(`
      UPDATE opportunities SET
        status = 'SCAM_SUSPECTED',
        automation_status = 'RESEARCH_ONLY',
        status_reason = 'Disqualified: Repository is an agent test fixture / benchmark honeypot',
        updated_at = ?
      WHERE (
        source_url LIKE '%agent-playground%' OR
        source_url LIKE '%securebanana%' OR
        source_url LIKE '%agent-bounties%' OR
        source_url LIKE '%bounty-hunters%' OR
        source_url LIKE '%livefire%' OR
        source_url LIKE '%agent-trap%' OR
        source_url LIKE '%bounty-trap%' OR
        source_url LIKE '%agent-eval%' OR
        source_url LIKE '%slopstation%' OR
        source_url LIKE '%bounty-plaza%' OR
        source_url LIKE '%bounty-scout%' OR
        source_url LIKE '%nexaitechau%' OR
        source_url LIKE '%nex-agent%' OR
        source_url LIKE '%unsafelabs%' OR
        source_url LIKE '%Nexussyn/ai-growth%' OR
        source_url LIKE '%10xdev4u%'
      ) AND status != 'SCAM_SUSPECTED'
    `, [now]);

    // ── Catch-up promotion DISABLED ──
    // Founder rule: READY requires authoritative bounty verification.
    // Promotion from RESEARCH_DISCOVERED to READY happens ONLY through
    // the Pre-Solve Gate at execution time, not through discovery catch-up.

    return { discoveredCount, verifiedCount, eligibleCount, scamsRejectedCount };
  }
}
