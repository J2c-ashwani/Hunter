/**
 * IssueHunt Source Adapter (P0-9: SOURCE_CERTIFICATION_REQUIRED)
 * System: Autonomous Zero-Cash Internet Opportunity Hunter & Cash Capture Agent
 *
 * Implements BaseSourceAdapter for IssueHunt (https://oss.issuehunt.io).
 * Mandate:
 * - IssueHunt is maintained in WATCHLIST / RESEARCH_ONLY status until formal
 *   source certification (automation policy, official agent API, payout verification).
 * - Live automated execution is strictly prohibited until SourceCertificationGate passes.
 */

import { BaseSourceAdapter, SourceCandidate, ClaimExecutionResult } from './base';
import { SourceCertificationGate } from '../engine/source-certification-gate';
import { Opportunity, OpportunityCategory } from '@/types';

export class IssueHuntAdapter extends BaseSourceAdapter {
  readonly id = 'issuehunt-funded';
  readonly name = 'IssueHunt Funded Issues (Watchlist)';
  readonly category: OpportunityCategory = 'BOUNTY_SECURITY';
  readonly sourceDomain = 'issuehunt.io';
  readonly defaultRateLimitPerMinute = 10;

  public async discoverCandidates(): Promise<SourceCandidate[]> {
    const cert = SourceCertificationGate.certifySource('issuehunt.io');

    if (!cert.certified) {
      console.log(`[IssueHuntAdapter] Source certification required: ${cert.blockerReasons.join('; ')}. Maintained in WATCHLIST / RESEARCH_ONLY mode.`);
      return [];
    }

    return [];
  }

  public async executePermittedClaim(
    opp: Opportunity,
    mode: 'DRY_RUN' | 'LIVE'
  ): Promise<ClaimExecutionResult> {
    return {
      success: false,
      reason: 'IssueHunt requires formal source certification before live execution is permitted (P0-9).',
      requiresHumanAction: true,
      humanActionReason: 'ISSUEHUNT_SOURCE_CERTIFICATION_REQUIRED',
    };
  }
}
