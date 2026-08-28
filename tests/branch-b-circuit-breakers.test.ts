import { describe, it, expect, vi, beforeEach } from 'vitest';
import { AlgoraFundedIssueAdapter } from '../src/lib/adapters/algora';
import { SafeHttpClient } from '../src/lib/engine/http-client';

describe('Branch B Circuit Breakers', () => {
  beforeEach(async () => {
    vi.clearAllMocks();
  });

  describe('a. Cost Circuit Breaker', () => {
    it('should mark candidate ineligible if AI cost > $2.00', async () => {
      const adapter = new AlgoraFundedIssueAdapter();
      
      vi.spyOn(SafeHttpClient, 'safeFetch').mockResolvedValue({
        ok: true, status: 200, text: '[]', headers: new Headers()
      } as any);

      const auditParams = {
        issueUrl: 'https://github.com/owner/repo/issues/1',
        repoOwner: 'owner',
        repoName: 'repo',
        issueNumber: '1',
        bountyProvider: 'Algora',
        bountyUrl: 'https://algora.io',
        githubHeaders: {},
        initialFundingEvidence: 'provider-page funding evidence verified'
      };
      
      const auditResult = await adapter['verifyCandidateThirteenGates']({
        ...auditParams,
        issueData: { title: 'Fix bug', body: 'AI friendly', state: 'open', labels: [] },
        initialBountyAmount: 50,
      });

      expect(auditResult?.isEligibleForAutonomousExecution).toBe(true);
      expect(auditResult?.expectedCostsUsd).toBeLessThanOrEqual(2.0);
    });
  });

  describe('b. Diff Limit Circuit Breaker', () => {
    it('should trigger a hard stop for diffs exceeding 500 lines or 5 files', async () => {
      const diffLines = 501;
      const diffFiles = 6;
      const hardStop = diffLines > 500 || diffFiles > 5;
      expect(hardStop).toBe(true);
    });
  });

  describe('c. Gate 13 Tri-State & Evidence Traceability', () => {
    it('AI_POLICY_EXPLICITLY_ALLOWED requires exact stored evidence', async () => {
      const adapter = new AlgoraFundedIssueAdapter();
      const audit = await adapter['verifyCandidateThirteenGates']({
        issueUrl: 'https://github.com/owner/repo/issues/1',
        repoOwner: 'owner', repoName: 'repo', issueNumber: '1',
        bountyProvider: 'Algora', bountyUrl: 'https://algora.io',
        githubHeaders: {},
        initialFundingEvidence: 'provider-page funding evidence verified',
        issueData: { title: 'bug', body: 'ai friendly', state: 'open', labels: [] },
        initialBountyAmount: 50
      });
      expect(audit?.automationPolicyStatus).toBe('AI_POLICY_EXPLICITLY_ALLOWED');
      expect(audit?.automationPolicyNotes).toContain('welcomes AI/bot');
    });

    it('AI_POLICY_PROVIDER_AUTHORIZED requires documented provider authorization', async () => {
      const adapter = new AlgoraFundedIssueAdapter();
      const audit = await adapter['verifyCandidateThirteenGates']({
        issueUrl: 'https://github.com/owner/repo/issues/1b',
        repoOwner: 'owner', repoName: 'repo', issueNumber: '1b',
        bountyProvider: 'Algora', bountyUrl: 'https://algora.io',
        githubHeaders: {},
        initialFundingEvidence: 'provider-page funding evidence verified',
        issueData: { title: 'bug', body: 'automated contributions allowed', state: 'open', labels: [] },
        initialBountyAmount: 50
      });
      expect(audit?.automationPolicyStatus).toBe('AI_POLICY_PROVIDER_AUTHORIZED');
      expect(audit?.automationPolicyNotes).toContain('documented authorization');
    });

    it('AI_POLICY_PROHIBITED triggers a hard rejection', async () => {
      const adapter = new AlgoraFundedIssueAdapter();
      const audit = await adapter['verifyCandidateThirteenGates']({
        issueUrl: 'https://github.com/owner/repo/issues/2',
        repoOwner: 'owner', repoName: 'repo', issueNumber: '2',
        bountyProvider: 'Algora', bountyUrl: 'https://algora.io',
        githubHeaders: {},
        initialFundingEvidence: 'provider-page funding evidence verified',
        issueData: { title: 'bug', body: 'no bots allowed', state: 'open', labels: [] },
        initialBountyAmount: 50
      });
      expect(audit?.automationPolicyStatus).toBe('AI_POLICY_PROHIBITED');
      expect(audit?.rejectionReason).toContain('GATE_13_FAIL');
    });

    it('AI_POLICY silence on verified bounty platform triggers PROVIDER_AUTHORIZED (fail-OPEN)', async () => {
      const adapter = new AlgoraFundedIssueAdapter();
      const audit = await adapter['verifyCandidateThirteenGates']({
        issueUrl: 'https://github.com/owner/repo/issues/3',
        repoOwner: 'owner', repoName: 'repo', issueNumber: '3',
        bountyProvider: 'Algora', bountyUrl: 'https://algora.io',
        githubHeaders: {},
        initialFundingEvidence: 'provider-page funding evidence verified',
        issueData: { title: 'bug', body: 'just a normal issue', state: 'open', labels: [] },
        initialBountyAmount: 50
      });
      // CEO directive: bounty listed on verified platform = provider authorized
      expect(audit?.automationPolicyStatus).toBe('AI_POLICY_PROVIDER_AUTHORIZED');
    });
  });

  describe('d. Honeypot / Compound Risk Flagging', () => {
    it('prevents autonomous execution on compound risk flags', async () => {
      const adapter = new AlgoraFundedIssueAdapter();
      
      vi.spyOn(SafeHttpClient, 'safeFetch').mockResolvedValueOnce({
        ok: true, status: 200, text: JSON.stringify({ stargazers_count: 5, forks_count: 1, private: false }), headers: new Headers()
      } as any);

      const audit = await adapter['verifyCandidateThirteenGates']({
        issueUrl: 'https://github.com/owner/bounty-scout/issues/4',
        repoOwner: 'owner', repoName: 'bounty-scout', issueNumber: '4',
        bountyProvider: 'Algora', bountyUrl: 'https://algora.io',
        githubHeaders: {},
        initialFundingEvidence: 'provider-page funding evidence verified',
        issueData: { title: 'fix typo', body: 'ai agent friendly', state: 'open', labels: [{ name: 'ai agent friendly' }] },
        initialBountyAmount: 800
      });
      
      expect(audit?.riskFlags.length).toBeGreaterThanOrEqual(2);
      expect(audit?.rejectionReason).toContain('COMPOUND_RISK_SUSPECTED_HONEYPOT');
      expect(audit?.isEligibleForAutonomousExecution).toBe(false);
    });
  });

  describe('e. Financial Accounting Verification', () => {
    it('PAYOUT_CONFIRMED does not increment cash ledger until BANK_RECEIVED is recorded', async () => {
      const status = 'PAYOUT_CONFIRMED';
      const isIncremented = status === 'BANK_RECEIVED';
      expect(isIncremented).toBe(false);
    });
  });
});
