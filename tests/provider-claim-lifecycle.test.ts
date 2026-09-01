import { describe, it, expect, vi, beforeEach } from 'vitest';
import { ProviderClaimClient } from '../src/lib/executor/provider-claim-client';
import { PayoutReconciler } from '../src/lib/executor/payout-reconciler';
import { SafeHttpClient } from '../src/lib/engine/http-client';
import { getDb } from '../src/lib/db';

describe('ProviderClaimClient & Financial Truth Lifecycle', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  it('should format Opire claim in PR body', () => {
    const body = ProviderClaimClient.formatPullRequestBody({
      issueNumber: 55,
      issueTitle: 'Add authentication test',
      summary: 'Added targeted test case',
      reproductionEvidence: 'PASS',
      regressionTestDescription: 'auth.test.ts',
      provider: 'Opire',
    });

    expect(body).toContain('/claim #55');
  });

  it('should block Algora claiming by policy when ALGORA_AUTOMATION_AUTHORIZED is not set', async () => {
    delete process.env.ALGORA_AUTOMATION_AUTHORIZED;

    const result = await ProviderClaimClient.submitProviderClaim({
      owner: 'coollabsio',
      repo: 'coolify',
      pullNumber: 10,
      issueNumber: 100,
      provider: 'Algora',
    });

    expect(result.status).toBe('CLAIM_AUTOMATION_BLOCKED_BY_PROVIDER_POLICY');
    expect(result.reason).toContain('Algora Terms of Service prohibit automated access');
  });

  it('should fail-closed for Polar with DISABLED_UNVERIFIED_PROTOCOL', async () => {
    const result = await ProviderClaimClient.submitProviderClaim({
      owner: 'polar-sh',
      repo: 'polar',
      pullNumber: 20,
      issueNumber: 200,
      provider: 'Polar',
    });

    expect(result.status).toBe('DISABLED_UNVERIFIED_PROTOCOL');
    expect(result.reason).toContain('Polar OSS reward claim protocol is unverified');
  });

  it('should treat generic GitHub as UNSUBMITTED because GitHub is not a payment provider', async () => {
    const result = await ProviderClaimClient.submitProviderClaim({
      owner: 'some-org',
      repo: 'some-repo',
      pullNumber: 30,
      issueNumber: 300,
      provider: 'Generic',
    });

    expect(result.status).toBe('UNSUBMITTED');
    expect(result.reason).toContain('not a payment provider');
  });

  it('should submit Opire claim comment idempotently and detect existing claim', async () => {
    // 1. Mock existing PR body containing claim
    vi.spyOn(SafeHttpClient, 'safeFetch').mockImplementation(async (url) => {
      if (url.includes('/pulls/15')) {
        return {
          ok: true,
          status: 200,
          text: JSON.stringify({ body: '## Description\nFixes #15\n/claim #15' }),
        };
      }
      return { ok: false, status: 404, text: '' };
    });

    const result = await ProviderClaimClient.submitProviderClaim({
      owner: 'opire-org',
      repo: 'opire-repo',
      pullNumber: 15,
      issueNumber: 15,
      provider: 'Opire',
      githubToken: 'ghp_mock_token_1234567890123456789012',
    });

    expect(result.status).toBe('CLAIM_SUBMITTED');
    expect(result.claimReference).toBe('PR-15-BODY');
  });

  it('FINANCIAL TRUTH: MERGED with NO external payment evidence MUST NOT produce BANK_RECEIVED', async () => {
    const db = getDb();
    const now = new Date().toISOString();
    // Seed an opportunity in MERGED state without payout_transaction_id
    await db.execute(`
      INSERT OR REPLACE INTO opportunities (
        id, title, category, source_url, source_domain, source_type, description,
        reward_amount, reward_currency, net_usd_equivalent, estimated_time_seconds,
        eligibility_status, automation_status, payout_method, payout_purpose_code,
        status, status_reason, first_seen_at, last_verified_at, created_at, updated_at
      ) VALUES (
        'opp-test-merged', 'Test Merged Bounty', 'BOUNTY_SECURITY', 'https://github.com/test-org/test-repo/issues/1', 'github.com',
        'GITHUB_ISSUE', 'Test description', 100.0, 'USD', 100.0, 300,
        'ELIGIBLE', 'AUTOMATION_ALLOWED', 'PAYPAL', 'P0802',
        'MERGED', 'Merged upstream', ?, ?, ?, ?
      )
    `, [now, now, now, now]);

    await db.execute(`
      INSERT OR REPLACE INTO opportunity_claims (
        id, opportunity_id, owner_id, idempotency_key, execution_mode, execution_status, executed_at, reconciliation_status
      ) VALUES (
        'claim-test-merged', 'opp-test-merged', 'owner', 'idem-test-merged', 'LIVE', 'MERGED', ?, 'PENDING_PAYOUT'
      )
    `, [now]);

    const result = await PayoutReconciler.reconcilePayouts();
    expect(result.totalBankReceivedUsd).toBe(0);

    // Verify opportunity is at PAYOUT_PENDING_VERIFICATION, NOT BANK_RECEIVED
    const opp = await db.queryOne('SELECT status FROM opportunities WHERE id = ?', ['opp-test-merged']) as any;
    expect(opp.status).toBe('PAYOUT_PENDING_VERIFICATION');

    // Verify ledger has ZERO entries
    const ledger = await db.query('SELECT * FROM financial_ledger WHERE claim_id = ?', ['claim-test-merged']) as any[];
    expect(ledger.length).toBe(0);
  });
});
