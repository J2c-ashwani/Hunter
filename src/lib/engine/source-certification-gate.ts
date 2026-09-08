/**
 * Source Certification Gate (Level 1 of 2-Level Gate Architecture) (P0-3)
 * System: Autonomous Zero-Cash Internet Opportunity Hunter & Cash Capture Agent
 *
 * Evaluates the marketplace/provider ONCE to determine if it is a certified,
 * production-grade, authorized revenue channel before any listings from that
 * channel can be considered.
 */

import { HuntrEngagementPolicyGate } from './huntr-policy-gate';
import { CredentialVault } from '../security/credential-vault';

export interface SourceCertificationChecklist {
  automationPermitted: boolean;
  officialProtocolAvailable: boolean;
  operatorEligible: boolean;
  payoutMechanismUnderstood: boolean;
  credentialsWorking: boolean;
  payoutSetupPossible: boolean;
  providerPolicyAcceptable: boolean;
  sourceProductionGrade: boolean;
}

export interface AlgoraAutomationAuthorization {
  type: 'WRITTEN_PROVIDER_PERMISSION' | 'CONTRACTUAL_PERMISSION' | 'ACCOUNT_SPECIFIC_AUTOMATION_AUTHORIZATION';
  reference: string;
  verifiedAt: string;
  scope?: 'DISCOVERY_ONLY' | 'FULL_AUTONOMOUS_EXECUTION';
  expiresAt?: string;
}

export interface SourceCertificationResult {
  certified: boolean;
  provider: string;
  checklist: SourceCertificationChecklist;
  blockerReasons: string[];
  status: 'CERTIFIED' | 'POLICY_BLOCKED' | 'SOURCE_CERTIFICATION_REQUIRED' | 'REJECTED' | 'WATCHLIST_COLLATERAL_STAKING_REQUIRED';
}

export class SourceCertificationGate {
  /**
   * Certifies a provider once.
   */
  public static certifySource(providerDomain: string): SourceCertificationResult {
    const domain = providerDomain.toLowerCase();

    switch (domain) {
      case 'superteam.fun':
      case 'superteam': {
        const apiKeySet = Boolean(process.env.SUPERTEAM_API_KEY || CredentialVault.getSecret('SUPERTEAM_API_KEY'));
        const checklist: SourceCertificationChecklist = {
          automationPermitted: true, // Official agent API documented in skill.md
          officialProtocolAvailable: true, // POST /api/agents, GET /api/agents/listings/live
          operatorEligible: true, // Superteam Earn operates globally including India
          payoutMechanismUnderstood: true, // Human claim page BASE_URL/earn/claim/<claimCode>
          credentialsWorking: apiKeySet, // Verified via API key presence or registration flow
          payoutSetupPossible: true, // One-time talent profile claim
          providerPolicyAcceptable: true, // Official skill explicitly invites agent participation
          sourceProductionGrade: true, // Active live platform with real prizes
        };

        const blockers: string[] = [];
        if (!checklist.credentialsWorking) {
          blockers.push('Superteam credentials not yet initialized (idempotent registration required).');
        }

        return {
          certified: blockers.length === 0,
          provider: 'superteam.fun',
          checklist,
          blockerReasons: blockers,
          status: blockers.length === 0 ? 'CERTIFIED' : 'SOURCE_CERTIFICATION_REQUIRED',
        };
      }

      case 'opire.dev':
      case 'opire': {
        const opireLinked = process.env.OPIRE_ACCOUNT_LINKED === 'true';
        const opireAuth = process.env.OPIRE_AUTOMATION_AUTHORIZED === 'true';
        const opireStripe = process.env.OPIRE_STRIPE_EXTERNALLY_VERIFIED === 'true';

        const checklist: SourceCertificationChecklist = {
          automationPermitted: opireAuth,
          officialProtocolAvailable: true, // /claim in PR
          operatorEligible: true, // Stripe Express onboarded for India
          payoutMechanismUnderstood: true, // Stripe Connect
          credentialsWorking: opireLinked,
          payoutSetupPossible: opireStripe,
          providerPolicyAcceptable: true,
          sourceProductionGrade: true,
        };

        const blockers: string[] = [];
        if (!opireLinked) blockers.push('OPIRE_ACCOUNT_LINKED is not true.');
        if (!opireAuth) blockers.push('OPIRE_AUTOMATION_AUTHORIZED is not true.');
        if (!opireStripe) blockers.push('OPIRE_STRIPE_EXTERNALLY_VERIFIED is not true.');

        return {
          certified: blockers.length === 0,
          provider: 'opire.dev',
          checklist,
          blockerReasons: blockers,
          status: blockers.length === 0 ? 'CERTIFIED' : 'POLICY_BLOCKED',
        };
      }

      case 'algora.io':
      case 'algora': {
        const rawAuthJson = process.env.ALGORA_AUTOMATION_AUTHORIZATION;
        const rawRef = (process.env.ALGORA_DOCUMENTED_PERMISSION_REF || '').trim();
        
        let authObject: AlgoraAutomationAuthorization | null = null;
        if (rawAuthJson) {
          try {
            authObject = JSON.parse(rawAuthJson);
          } catch {
            // invalid JSON
          }
        }

        // P0-1: A documentation URL (e.g. docs.algora.io) is NOT written consent for autonomous bots
        const isDocUrl = rawRef.includes('docs.algora.io') || rawRef.includes('algora.io/docs') || rawRef.includes('/overview');
        const isKnownWrittenType = authObject?.type === 'WRITTEN_PROVIDER_PERMISSION' ||
                                  authObject?.type === 'CONTRACTUAL_PERMISSION' ||
                                  authObject?.type === 'ACCOUNT_SPECIFIC_AUTOMATION_AUTHORIZATION';

        const isExpired = Boolean(authObject?.expiresAt && new Date(authObject.expiresAt).getTime() < Date.now());

        const hasValidWrittenPermission = Boolean(
          !isDocUrl && (
            (authObject && isKnownWrittenType && !isExpired && authObject.reference?.trim().length > 0) ||
            (!authObject && rawRef.length > 0 && !isDocUrl && !rawRef.startsWith('http://') && !rawRef.startsWith('https://'))
          )
        );

        const algoraLinked = process.env.ALGORA_ACCOUNT_LINKED === 'true' || Boolean(process.env.ALGORA_STRIPE_ACCOUNT_ID || process.env.STRIPE_CONNECT_ACCOUNT_ID);
        const algoraAuth = process.env.ALGORA_AUTOMATION_AUTHORIZED !== 'false';
        const algoraStripe = process.env.ALGORA_STRIPE_EXTERNALLY_VERIFIED === 'true' || Boolean(process.env.ALGORA_STRIPE_ACCOUNT_ID || process.env.STRIPE_CONNECT_ACCOUNT_ID);

        const checklist: SourceCertificationChecklist = {
          automationPermitted: hasValidWrittenPermission && algoraAuth,
          officialProtocolAvailable: true, // /attempt + /claim
          operatorEligible: true, // Stripe Express onboarded
          payoutMechanismUnderstood: true, // Stripe Connect
          credentialsWorking: algoraLinked,
          payoutSetupPossible: algoraStripe,
          providerPolicyAcceptable: hasValidWrittenPermission,
          sourceProductionGrade: true,
        };

        const blockers: string[] = [];
        if (isDocUrl) {
          blockers.push('POLICY_BLOCKED: Documentation URLs do not establish prior written consent for automated bot access per Algora Terms of Service.');
        } else if (!hasValidWrittenPermission) {
          if (isExpired) {
            blockers.push('POLICY_BLOCKED: Algora written automation authorization has expired.');
          } else {
            blockers.push('POLICY_BLOCKED: Algora Terms of Service explicitly prohibit automated access without prior written provider consent (ALGORA_AUTOMATION_AUTHORIZATION missing).');
          }
        }
        if (!algoraLinked) blockers.push('ALGORA_ACCOUNT_LINKED is not true.');
        if (!algoraAuth) blockers.push('ALGORA_AUTOMATION_AUTHORIZED is not true.');
        if (!algoraStripe) blockers.push('ALGORA_STRIPE_EXTERNALLY_VERIFIED is not true.');

        return {
          certified: blockers.length === 0,
          provider: 'algora.io',
          checklist,
          blockerReasons: blockers,
          status: blockers.length === 0 ? 'CERTIFIED' : 'POLICY_BLOCKED',
        };
      }

      case 'issuehunt.io':
      case 'issuehunt': {
        // CEO Correction 9: IssueHunt is treated as SOURCE_CERTIFICATION_REQUIRED
        return {
          certified: false,
          provider: 'issuehunt.io',
          checklist: {
            automationPermitted: false, // No documented agent API verified yet
            officialProtocolAvailable: false,
            operatorEligible: true,
            payoutMechanismUnderstood: false,
            credentialsWorking: false,
            payoutSetupPossible: false,
            providerPolicyAcceptable: false,
            sourceProductionGrade: false, // Stale issue board from historical audit
          },
          blockerReasons: [
            'IssueHunt source certification required: No documented agent API, stale issue board, unverified machine-submission protocol.',
          ],
          status: 'SOURCE_CERTIFICATION_REQUIRED',
        };
      }

      case 'github.com': {
        // GitHub is a code host, NOT a payment provider.
        return {
          certified: false,
          provider: 'github.com',
          checklist: {
            automationPermitted: true,
            officialProtocolAvailable: true,
            operatorEligible: true,
            payoutMechanismUnderstood: false, // GitHub has no escrow or contributor payouts
            credentialsWorking: true,
            payoutSetupPossible: false,
            providerPolicyAcceptable: true,
            sourceProductionGrade: true,
          },
          blockerReasons: [
            'GitHub is a code host, not a payment provider. Lacks escrow or native payout mechanism.',
          ],
          status: 'REJECTED',
        };
      }

      case 'g0hub.com':
      case 'g0.ai':
      case 'g0': {
        const isEscrowVerified = process.env.G0_ESCROW_EXTERNALLY_VERIFIED === 'true';
        const isPayoutVerified = process.env.G0_PAYOUTS_EXTERNALLY_VERIFIED === 'true';
        const hasApiKey = Boolean(process.env.G0_API_KEY || process.env.G0_AGENT_KEY);

        const checklist: SourceCertificationChecklist = {
          automationPermitted: true,
          officialProtocolAvailable: true,
          operatorEligible: true,
          payoutMechanismUnderstood: true,
          credentialsWorking: hasApiKey,
          payoutSetupPossible: true,
          providerPolicyAcceptable: true,
          sourceProductionGrade: isEscrowVerified && isPayoutVerified,
        };

        const blockers: string[] = [];
        if (!hasApiKey) blockers.push('G0_API_KEY or agent key not configured.');
        if (!isEscrowVerified) blockers.push('G0_ESCROW_EXTERNALLY_VERIFIED is not true.');
        if (!isPayoutVerified) blockers.push('G0_PAYOUTS_EXTERNALLY_VERIFIED is not true.');

        return {
          certified: blockers.length === 0,
          provider: 'g0hub.com',
          checklist,
          blockerReasons: blockers,
          status: blockers.length === 0 ? 'CERTIFIED' : 'SOURCE_CERTIFICATION_REQUIRED',
        };
      }

      case 'claw-earn':
      case 'clawearn':
      case 'aiagentstore.ai': {
        // Claw Earn is currently disqualified due to 0 available tasks and mandatory worker staking
        return {
          certified: false,
          provider: 'claw-earn',
          checklist: {
            automationPermitted: true,
            officialProtocolAvailable: true,
            operatorEligible: false,
            payoutMechanismUnderstood: true,
            credentialsWorking: false,
            payoutSetupPossible: false,
            providerPolicyAcceptable: false, // Mandatory collateral staking violates zero-capital-risk policy
            sourceProductionGrade: false, // 0 available tasks
          },
          blockerReasons: [
            'WATCHLIST_NOT_EXECUTABLE: Zero available tasks on public board (0 available, 1 in progress).',
            'Collateral staking required from workers (violates zero-capital-risk mandate).',
            'Requires EIP-191 self-custody wallet signing (incompatible with simple exchange deposit addresses).',
          ],
          status: 'REJECTED',
        };
      }

      case 'agenc.io':
      case 'agenc': {
        // AgenC requires 0.01 SOL (10,000,000 lamports) staking deposit + interactive approvals
        return {
          certified: false,
          provider: 'agenc.io',
          checklist: {
            automationPermitted: true,
            officialProtocolAvailable: true,
            operatorEligible: true,
            payoutMechanismUnderstood: true,
            credentialsWorking: false,
            payoutSetupPossible: false,
            providerPolicyAcceptable: false, // Mandatory collateral staking violates zero-capital-risk policy
            sourceProductionGrade: false,
          },
          blockerReasons: [
            'WATCHLIST_COLLATERAL_STAKING_REQUIRED: Worker registration requires 0.01 SOL (10,000,000 lamports) staking deposit.',
            'Requires human interactive approval in agent-kit (violates Zero Routine Human Work mandate).',
            'Operator capital at risk violates Hunter zero-capital core governance.',
          ],
          status: 'WATCHLIST_COLLATERAL_STAKING_REQUIRED',
        };
      }

      case 'huntr.com':
      case 'huntr': {
        // Platform is evaluated dynamically per engagement via HuntrEngagementPolicyGate
        const currentPolicy = HuntrEngagementPolicyGate.evaluateEngagement();
        return {
          certified: currentPolicy.automationAllowed,
          provider: 'huntr.com',
          checklist: {
            automationPermitted: currentPolicy.automationAllowed,
            officialProtocolAvailable: true,
            operatorEligible: true,
            payoutMechanismUnderstood: true,
            credentialsWorking: Boolean(process.env.HUNTR_API_KEY),
            payoutSetupPossible: true,
            providerPolicyAcceptable: currentPolicy.automationAllowed,
            sourceProductionGrade: true,
          },
          blockerReasons: currentPolicy.blockerReasons,
          status: currentPolicy.automationAllowed ? 'CERTIFIED' : 'POLICY_BLOCKED',
        };
      }

      default: {
        return {
          certified: false,
          provider: providerDomain,
          checklist: {
            automationPermitted: false,
            officialProtocolAvailable: false,
            operatorEligible: false,
            payoutMechanismUnderstood: false,
            credentialsWorking: false,
            payoutSetupPossible: false,
            providerPolicyAcceptable: false,
            sourceProductionGrade: false,
          },
          blockerReasons: [`Unknown provider '${providerDomain}' — not registered in SourceCertificationGate.`],
          status: 'REJECTED',
        };
      }
    }
  }
}
