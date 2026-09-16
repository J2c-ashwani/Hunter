import { describe, it, expect, vi, beforeEach } from 'vitest';
import { ProviderClaimClient } from '../src/lib/executor/provider-claim-client';
import { PayoutReconciler } from '../src/lib/executor/payout-reconciler';
import { SafeHttpClient } from '../src/lib/engine/http-client';
import { getDb } from '../src/lib/db';

describe('ProviderClaimClient & Financial Truth Lifecycle', () => {
  beforeEach(async () => {
    vi.restoreAllMocks();
    const db = getDb();
    await db.execute("DELETE FROM financial_ledger WHERE claim_id = 'claim-stripe-transfer'");
    await db.execute("DELETE FROM opportunity_claims WHERE id = 'claim-stripe-transfer'");
    await db.execute("DELETE FROM opportunities WHERE id = 'opp-stripe-transfer'");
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

  it('ALGORITHM ORDERING: Algora requires automation authorization and posts /attempt before solving', async () => {
    // 1. Without automation authorization, registerPreSolveAttempt fails
    delete process.env.ALGORA_AUTOMATION_AUTHORIZED;

    const blockedAttempt = await ProviderClaimClient.registerPreSolveAttempt({
      owner: 'coollabsio',
      repo: 'coolify',
      issueNumber: 42,
      provider: 'Algora',
    });
    expect(blockedAttempt.success).toBe(false);
    expect(blockedAttempt.reason).toContain('Algora Terms of Service prohibit automated access');

    // 2. With automation authorization and documented permission, posts /attempt on the issue
    process.env.ALGORA_AUTOMATION_AUTHORIZED = 'true';
    process.env.ALGORA_DOCUMENTED_PERMISSION_REF = 'permission-ref-123';
    vi.spyOn(SafeHttpClient, 'safeFetch').mockImplementation(async (url, options) => {
      if (url.includes('/issues/42/comments') && options?.method === 'POST') {
        return {
          ok: true,
          status: 201,
          text: JSON.stringify({ id: 98765, html_url: 'https://github.com/coollabsio/coolify/issues/42#issuecomment-98765' }),
        };
      }
      if (url.includes('/issues/42/comments')) {
        return { ok: true, status: 200, text: JSON.stringify([]) };
      }
      return { ok: false, status: 404, text: '' };
    });

    const successAttempt = await ProviderClaimClient.registerPreSolveAttempt({
      owner: 'coollabsio',
      repo: 'coolify',
      issueNumber: 42,
      provider: 'Algora',
      githubToken: 'ghp_mock_token_1234567890123456789012',
    });

    expect(successAttempt.success).toBe(true);
    expect(successAttempt.attemptConfirmed).toBe(true);
    expect(successAttempt.commentId).toBe(98765);
  });

  it('PROVIDER PROTOCOL: Opire does NOT require pre-solve /attempt on the issue', async () => {
    const result = await ProviderClaimClient.registerPreSolveAttempt({
      owner: 'opire-org',
      repo: 'opire-repo',
      issueNumber: 99,
      provider: 'Opire',
    });

    expect(result.success).toBe(true);
    expect(result.attemptConfirmed).toBe(true);
    expect(result.reason).toContain('does not require pre-solve /attempt');
  });

  it('SETTLEMENT TRUTH: Stripe Transfer (tr_...) moves to STRIPE_BALANCE_RECEIVED, NEVER BANK_RECEIVED', async () => {
    const db = getDb();
    const now = new Date().toISOString();

    await db.execute(`
      INSERT OR REPLACE INTO opportunities (
        id, title, category, source_url, source_domain, source_type, description,
        reward_amount, reward_currency, net_usd_equivalent, estimated_time_seconds,
        eligibility_status, automation_status, payout_method, payout_purpose_code,
        status, status_reason, first_seen_at, last_verified_at, created_at, updated_at
      ) VALUES (
        'opp-stripe-transfer', 'Stripe Transfer Test', 'BOUNTY_SECURITY', 'https://github.com/test-org/test-repo/issues/2', 'opire.dev',
        'GITHUB_ISSUE', 'Opire reward', 75.0, 'USD', 75.0, 300,
        'ELIGIBLE', 'AUTOMATION_ALLOWED', 'STRIPE_CONNECT', 'P0802',
        'MERGED', 'Merged', ?, ?, ?, ?
      )
    `, [now, now, now, now]);

    await db.execute(`
      INSERT OR REPLACE INTO opportunity_claims (
        id, opportunity_id, owner_id, idempotency_key, execution_mode, execution_status, executed_at,
        reconciliation_status, payout_transaction_id
      ) VALUES (
        'claim-stripe-transfer', 'opp-stripe-transfer', 'owner', 'idem-stripe-transfer', 'LIVE', 'MERGED', ?,
        'PENDING_PAYOUT', 'tr_12345ABCDEF'
      )
    `, [now]);

    const result = await PayoutReconciler.reconcilePayouts();
    expect(result.totalBankReceivedUsd).toBe(0); // Zero cash realized in bank!

    // Verify opportunity is at STRIPE_BALANCE_RECEIVED, NOT BANK_RECEIVED
    const opp = await db.queryOne('SELECT status, status_reason FROM opportunities WHERE id = ?', ['opp-stripe-transfer']) as any;
    expect(opp.status).toBe('STRIPE_BALANCE_RECEIVED');
    expect(opp.status_reason).toContain('Stripe Connect transfer confirmed in platform connected balance');

    // Verify claim is at STRIPE_BALANCE_HELD
    const claim = await db.queryOne('SELECT reconciliation_status FROM opportunity_claims WHERE id = ?', ['claim-stripe-transfer']) as any;
    expect(claim.reconciliation_status).toBe('STRIPE_BALANCE_HELD');

    // Verify ledger bucket is PENDING_VALUE, NOT RECEIVED_CONFIRMED
    const ledger = await db.query('SELECT * FROM financial_ledger WHERE claim_id = ?', ['claim-stripe-transfer']) as any[];
    expect(ledger.length).toBe(1);
    expect(ledger[0].bucket).toBe('PENDING_VALUE');
  });

  it('SETTLEMENT TRUTH: Verified bank settlement proof advances to BANK_RECEIVED and records RECEIVED_CONFIRMED', async () => {
    const db = getDb();
    const now = new Date().toISOString();

    await db.execute(`
      INSERT OR REPLACE INTO opportunities (
        id, title, category, source_url, source_domain, source_type, description,
        reward_amount, reward_currency, net_usd_equivalent, estimated_time_seconds,
        eligibility_status, automation_status, payout_method, payout_purpose_code,
        status, status_reason, first_seen_at, last_verified_at, created_at, updated_at
      ) VALUES (
        'opp-bank-settled', 'Bank Settled Test', 'BOUNTY_SECURITY', 'https://github.com/test-org/test-repo/issues/3', 'opire.dev',
        'GITHUB_ISSUE', 'Opire reward', 120.0, 'USD', 120.0, 300,
        'ELIGIBLE', 'AUTOMATION_ALLOWED', 'STRIPE_CONNECT', 'P0802',
        'MERGED', 'Merged', ?, ?, ?, ?
      )
    `, [now, now, now, now]);

    await db.execute(`
      INSERT OR REPLACE INTO opportunity_claims (
        id, opportunity_id, owner_id, idempotency_key, execution_mode, execution_status, executed_at,
        reconciliation_status, payout_transaction_id
      ) VALUES (
        'claim-bank-settled', 'opp-bank-settled', 'owner', 'idem-bank-settled', 'LIVE', 'MERGED', ?,
        'PENDING_PAYOUT', 'bank_cleared_stmt_998877'
      )
    `, [now]);

    const result = await PayoutReconciler.reconcilePayouts();
    expect(result.totalBankReceivedUsd).toBe(120.0);

    const opp = await db.queryOne('SELECT status FROM opportunities WHERE id = ?', ['opp-bank-settled']) as any;
    expect(opp.status).toBe('BANK_RECEIVED');

    const claim = await db.queryOne('SELECT execution_status, reconciliation_status FROM opportunity_claims WHERE id = ?', ['claim-bank-settled']) as any;
    expect(claim.execution_status).toBe('SUCCESS');
    expect(claim.reconciliation_status).toBe('MATCHED_CONFIRMED');

    const ledger = await db.query('SELECT * FROM financial_ledger WHERE claim_id = ?', ['claim-bank-settled']) as any[];
    expect(ledger.length).toBe(1);
    expect(ledger[0].bucket).toBe('RECEIVED_CONFIRMED');
    expect(ledger[0].gross_amount).toBe(120.0);

    // Clean up to prevent polluting other test suites
    await db.execute("DELETE FROM financial_ledger WHERE claim_id = 'claim-bank-settled'");
    await db.execute("DELETE FROM opportunity_claims WHERE id = 'claim-bank-settled'");
    await db.execute("DELETE FROM opportunities WHERE id = 'opp-bank-settled'");
  });
});
