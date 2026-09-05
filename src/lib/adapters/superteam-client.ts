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
}
