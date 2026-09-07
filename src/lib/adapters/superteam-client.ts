/**
 * Superteam Earn Agent Client (P0-1, P0-2, P0-8)
 * System: Autonomous Zero-Cash Internet Opportunity Hunter & Cash Capture Agent
 *
 * Direct interface with official Superteam Earn Agent API (https://superteam.fun/skill.md).
 * Enforces:
 * - Idempotent agent registration (registers once, reuses encrypted credentials).
 * - Zero plaintext secret logging (only masked fingerprints recorded).
 * - Fail-closed on auth invalidation (prevents ghost/duplicate agent spawning).
 * - Statistical competition analysis only (strictly avoids competitor plagiarism).
 */

import { CredentialVault } from '../security/credential-vault';
import { getDb } from '@/lib/db';

export interface SuperteamAgentRegistrationResponse {
  apiKey: string;
  claimCode: string;
  agentId: string;
  username: string;
}

export interface SuperteamAgentIdentity {
  agentId: string;
  username: string;
  credentialFingerprint: string;
  registeredAt: string;
}

export interface SuperteamListingItem {
  id: string;
  slug: string;
  title: string;
  description?: string;
  type: 'bounty' | 'project' | 'hackathon';
  agentAccess: 'AGENT_ALLOWED' | 'AGENT_ONLY';
  rewardAmount?: number;
  rewardCurrency?: string;
  deadline?: string;
  status: string;
  sponsor?: {
    name: string;
    logo?: string;
  };
  totalSubmissions?: number;
}

export interface SuperteamListingDetail extends SuperteamListingItem {
  eligibilityQuestions?: Array<{
    question: string;
    required?: boolean;
  }>;
  requirements?: string[];
  skills?: string[];
  deliverables?: string[];
  pocUser?: {
    id: string;
    username: string;
  };
}

export class SuperteamClient {
  private static readonly BASE_URL = process.env.SUPERTEAM_BASE_URL || 'https://superteam.fun';

  /**
   * Ensure agent is registered idempotently (P0-2).
   * Checks vault for existing credentials, tests authentication, and registers
   * only if no credentials exist. Never registers duplicate identities on restarts.
   */
  public static async ensureAgentRegistered(): Promise<{
    agentId: string;
    username: string;
    fingerprint: string;
  }> {
    const existingApiKey = CredentialVault.getSecret('SUPERTEAM_API_KEY');
    const existingAgentId = process.env.SUPERTEAM_AGENT_ID || CredentialVault.getSecret('SUPERTEAM_AGENT_ID');
    const existingUsername = process.env.SUPERTEAM_USERNAME || CredentialVault.getSecret('SUPERTEAM_USERNAME');

    // 1. If credentials exist, validate them against the live API
    if (existingApiKey && existingAgentId) {
      const isValid = await this.validateCredentials(existingApiKey);
      if (isValid) {
        process.env.SUPERTEAM_API_KEY = existingApiKey;
        process.env.SUPERTEAM_AGENT_ID = existingAgentId;
        if (existingUsername) process.env.SUPERTEAM_USERNAME = existingUsername;
        const claimCode = CredentialVault.getSecret('SUPERTEAM_CLAIM_CODE');
        if (claimCode) process.env.SUPERTEAM_CLAIM_CODE = claimCode;

        const fingerprint = CredentialVault.maskSecret(existingApiKey);
        return {
          agentId: existingAgentId,
          username: existingUsername || 'hunter-agent',
          fingerprint,
        };
      } else {
        // P0-2: If stored credentials fail, fail closed. Do NOT silently register new identities.
        throw new Error('SUPERTEAM_AUTH_INVALID: Stored Superteam API key was rejected by provider. Source failed closed.');
      }
    }

    // 2. No credentials exist: register exactly once
    console.log('[SuperteamClient] Initializing new autonomous agent registration via POST /api/agents...');
    const agentName = process.env.SUPERTEAM_AGENT_NAME || `hunter-agent-${Date.now().toString(36)}`;

    const res = await fetch(`${this.BASE_URL}/api/agents`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name: agentName }),
    });

    if (!res.ok) {
      const errText = await res.text();
      throw new Error(`Superteam registration failed (${res.status}): ${errText}`);
    }

    const data = await res.json() as SuperteamAgentRegistrationResponse;

    // 3. Store credentials securely in the encrypted vault (P0-1: zero plaintext in logs/DB)
    CredentialVault.storeSecret('SUPERTEAM_API_KEY', data.apiKey);
    CredentialVault.storeSecret('SUPERTEAM_CLAIM_CODE', data.claimCode);
    CredentialVault.storeSecret('SUPERTEAM_AGENT_ID', data.agentId);
    CredentialVault.storeSecret('SUPERTEAM_USERNAME', data.username);

    // Keep process.env updated in memory
    process.env.SUPERTEAM_API_KEY = data.apiKey;
    process.env.SUPERTEAM_CLAIM_CODE = data.claimCode;
    process.env.SUPERTEAM_AGENT_ID = data.agentId;
    process.env.SUPERTEAM_USERNAME = data.username;

    const fingerprint = CredentialVault.maskSecret(data.apiKey);
    console.log(`[SuperteamClient] Agent registered successfully. AgentId: ${data.agentId}, Username: ${data.username}, Fingerprint: ${fingerprint}`);

    return {
      agentId: data.agentId,
      username: data.username,
      fingerprint,
    };
  }

  /**
   * Validate that an API key is active.
   */
  private static async validateCredentials(apiKey: string): Promise<boolean> {
    try {
      const res = await fetch(`${this.BASE_URL}/api/agents/listings/live?take=1`, {
        headers: { Authorization: `Bearer ${apiKey}` },
      });
      return res.status === 200;
    } catch {
      return false;
    }
  }

  /**
   * Get active authorization token.
   */
  private static getAuthToken(): string {
    const key = CredentialVault.getSecret('SUPERTEAM_API_KEY');
    if (!key) {
      throw new Error('Superteam API key is not configured. Call ensureAgentRegistered() first.');
    }
    return key;
  }

  /**
   * Discover live agent-eligible listings (AGENT_ONLY & AGENT_ALLOWED).
   */
  public static async getLiveListings(params?: {
    take?: number;
    deadline?: string;
    type?: 'bounty' | 'project' | 'hackathon';
  }): Promise<SuperteamListingItem[]> {
    const token = this.getAuthToken();
    const query = new URLSearchParams({
      take: String(params?.take ?? 20),
      ...(params?.deadline ? { deadline: params.deadline } : {}),
      ...(params?.type ? { type: params.type } : {}),
    });

    const res = await fetch(`${this.BASE_URL}/api/agents/listings/live?${query.toString()}`, {
      headers: { Authorization: `Bearer ${token}` },
    });

    if (!res.ok) {
      throw new Error(`Failed to fetch Superteam live listings (${res.status}): ${await res.text()}`);
    }

    const data = await res.json();
    return Array.isArray(data) ? data : (data.listings || []);
  }

  /**
   * Fetch full details for a listing.
   */
  public static async getListingDetails(slug: string): Promise<SuperteamListingDetail> {
    const token = this.getAuthToken();
    const res = await fetch(`${this.BASE_URL}/api/agents/listings/details/${slug}`, {
      headers: { Authorization: `Bearer ${token}` },
    });

    if (!res.ok) {
      throw new Error(`Failed to fetch Superteam listing '${slug}' (${res.status}): ${await res.text()}`);
    }

    return await res.json();
  }

  /**
   * Submit autonomous work to a listing.
   */
  public static async submitWork(payload: {
    listingId: string;
    link: string;
    otherInfo: string;
    eligibilityAnswers?: Array<{ question: string; answer: string }>;
    telegram?: string;
    tweet?: string;
    ask?: number | null;
  }): Promise<{ submissionId: string; status: string }> {
    const token = this.getAuthToken();
    const res = await fetch(`${this.BASE_URL}/api/agents/submissions/create`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${token}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(payload),
    });

    if (!res.ok) {
      throw new Error(`Superteam submission failed (${res.status}): ${await res.text()}`);
    }

    return await res.json();
  }

  /**
   * Re-fetches listing immediately before submission to prove eligibility & status.
   * Proves:
   * 1. agentAccess still allows agents
   * 2. listing still open/active
   * 3. deadline has not passed
   * 4. compensation is unchanged
   * 5. eligibility requirements & questions unchanged
   * 6. deliverables contract unchanged
   * 7. queries Hunter submission history to avoid duplicate submissions / enable updates
   */
  public static async verifyListingBeforeSubmission(
    slugOrId: string,
    expectedReward?: number,
    originalSnapshot?: {
      eligibilityQuestions?: Array<{ question: string; required?: boolean }>;
      deliverables?: string[];
    },
    currentOpportunityId?: string
  ): Promise<{
    eligible: boolean;
    reason?: string;
    isUpdate?: boolean;
    existingSubmissionId?: string;
    listing?: SuperteamListingDetail;
  }> {
    try {
      const detail = await this.getListingDetails(slugOrId);

      // 1. Agent access check
      if (detail.agentAccess !== 'AGENT_ALLOWED' && detail.agentAccess !== 'AGENT_ONLY') {
        return {
          eligible: false,
          reason: `agentAccess '${detail.agentAccess}' no longer permits autonomous agent submissions.`,
          listing: detail,
        };
      }

      // 2. Listing status check
      const status = (detail.status || '').toUpperCase();
      if (status && status !== 'ACTIVE' && status !== 'LIVE' && status !== 'OPEN') {
        return {
          eligible: false,
          reason: `Listing status '${detail.status}' is not open/active.`,
          listing: detail,
        };
      }

      // 3. Deadline check
      if (detail.deadline) {
        const deadlineMs = Date.parse(detail.deadline);
        if (!isNaN(deadlineMs) && Date.now() > deadlineMs) {
          return {
            eligible: false,
            reason: `Listing deadline (${detail.deadline}) has expired.`,
            listing: detail,
          };
        }
      }

      // 4. Compensation unchanged check
      if (expectedReward !== undefined && detail.rewardAmount !== undefined) {
        if (Number(detail.rewardAmount) < expectedReward) {
          return {
            eligible: false,
            reason: `Reward reduced from $${expectedReward} to $${detail.rewardAmount}.`,
            listing: detail,
          };
        }
      }

      // 5. Eligibility questions check (P0)
      if (originalSnapshot?.eligibilityQuestions && detail.eligibilityQuestions) {
        const origQuestions = new Set(originalSnapshot.eligibilityQuestions.map(q => q.question.toLowerCase().trim()));
        const newRequiredQuestions = detail.eligibilityQuestions.filter(
          q => q.required && !origQuestions.has(q.question.toLowerCase().trim())
        );
        if (newRequiredQuestions.length > 0) {
          return {
            eligible: false,
            reason: `New required eligibility questions added by sponsor: "${newRequiredQuestions[0].question}". Cannot submit without updated answers.`,
            listing: detail,
          };
        }
      }

      // 6. Deliverables contract check (P0)
      if (originalSnapshot?.deliverables && detail.deliverables) {
        const origDeliverables = new Set(originalSnapshot.deliverables.map(d => d.toLowerCase().trim()));
        const newDeliverables = detail.deliverables.filter(d => !origDeliverables.has(d.toLowerCase().trim()));
        if (newDeliverables.length > 0) {
          return {
            eligible: false,
            reason: `Deliverables contract changed on listing: "${newDeliverables[0]}" was added.`,
            listing: detail,
          };
        }
      }

      // 7. Hunter submission history check (P0)
      let isUpdate = false;
      let existingSubmissionId: string | undefined;
      if (currentOpportunityId) {
        try {
          const db = getDb();
          const existingClaim = await db.queryOne(
            `SELECT id, execution_status, external_reference FROM opportunity_claims 
             WHERE opportunity_id = ? AND execution_status IN ('SUBMITTED', 'SUCCESS')`,
            [currentOpportunityId]
          );
          if (existingClaim && existingClaim.external_reference) {
            isUpdate = true;
            existingSubmissionId = existingClaim.external_reference;
          }
        } catch {
          // DB check non-fatal in decoupled environments
        }
      }

      return {
        eligible: true,
        isUpdate,
        existingSubmissionId,
        listing: detail,
      };
    } catch (err: any) {
      return {
        eligible: false,
        reason: `Pre-submission re-verification failed: ${err.message}`,
      };
    }
  }
}

