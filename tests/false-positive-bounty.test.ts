/**
 * False-Positive Bounty Detection — Founder Regression Suite
 * 
 * Permanent regression tests using the founder's exact false-positive examples
 * from the CEO Zero-Trust $165 Payout Certainty Audit (Sept 3, 2026).
 * 
 * These 4 patterns MUST NEVER produce a valid bounty:
 * 1. "$20M" must not become "$20"
 * 2. Example "/bounty 100 USDC" in bot help text must not become "$100"
 * 3. Rejected "/reward 10" must not become a "$10" bounty
 * 4. Unrelated "$25" must not attach to a "$3" issue
 * 
 * Plus: MIN_EXECUTABLE_BOUNTY blocks $3 bounty with 152 competitors.
 */

import { describe, it, expect } from 'vitest';
import { AuthoritativeBountyVerifier } from '../src/lib/engine/bounty-verifier';
import { PreSolveGate, MIN_EXECUTABLE_BOUNTY } from '../src/lib/engine/pre-solve-gate';

describe('False Positive Bounty Detection (Founder Regression Suite)', () => {
  
  describe('1. Magnitude Suffix: $20M must not become $20', () => {
    it('rejects "$20M Solana Fund" as a false positive', () => {
      const result = AuthoritativeBountyVerifier.detectFalsePositive(
        'Application packet: Alchemy $20M Solana Fund for Dasha infrastructure evaluation',
        20
      );
      expect(result).not.toBeNull();
      expect(result!.category).toBe('FALSE_POSITIVE_BOUNTY');
    });

    it('rejects "$100K grant" as a false positive', () => {
      const result = AuthoritativeBountyVerifier.detectFalsePositive(
        'We are applying for a $100K grant from the Web3 Foundation',
        100
      );
      expect(result).not.toBeNull();
      expect(result!.category).toBe('FALSE_POSITIVE_BOUNTY');
    });

    it('rejects "$5B fund" as a false positive', () => {
      const result = AuthoritativeBountyVerifier.detectFalsePositive(
        'Sequoia raised a $5B technology fund for AI startups',
        5
      );
      expect(result).not.toBeNull();
      expect(result!.category).toBe('FALSE_POSITIVE_BOUNTY');
    });

    it('does NOT reject a real "$20 bounty"', () => {
      const result = AuthoritativeBountyVerifier.detectFalsePositive(
        'This issue has a $20 bounty on Algora',
        20
      );
      expect(result).toBeNull();
    });
  });

  describe('2. Bot Help Template: /bounty example must not become real', () => {
    it('rejects bot example "/bounty 100 USDC"', () => {
      const result = AuthoritativeBountyVerifier.detectFalsePositive(
        'Add bounty: Comment /bounty <amount> <currency> (e.g., /bounty 100 USDC)',
        100
      );
      expect(result).not.toBeNull();
      expect(result!.category).toBe('FALSE_POSITIVE_BOUNTY');
    });

    it('rejects "usage: /bounty 50" template', () => {
      const result = AuthoritativeBountyVerifier.detectFalsePositive(
        'Usage: /bounty 50 to set a bounty on this issue. Example /bounty 100 to set $100.',
        50
      );
      expect(result).not.toBeNull();
      expect(result!.category).toBe('FALSE_POSITIVE_BOUNTY');
    });
  });

  describe('3. Provider Rejection: rejected /reward must not become bounty', () => {
    it('detects Opire rejection message', () => {
      const detected = AuthoritativeBountyVerifier.detectRejectedReward(
        '/reward 10\n😅 Ups... you cannot create a reward of $10.00. It needs to be at least $20.00'
      );
      expect(detected).toBe(true);
    });

    it('detects generic rejection language', () => {
      const detected = AuthoritativeBountyVerifier.detectRejectedReward(
        'The reward was rejected because the amount is too low.'
      );
      expect(detected).toBe(true);
    });

    it('does NOT flag normal bounty text as rejected', () => {
      const detected = AuthoritativeBountyVerifier.detectRejectedReward(
        'This issue has a $50 bounty. Comment /claim to claim it.'
      );
      expect(detected).toBe(false);
    });
  });

  describe('4. Cross-Issue Amount: unrelated $25 must not attach to $3 issue', () => {
    it('extracts $3 for issue 163 (not $25 from issue 200)', () => {
      const html = `
        <a href="https://github.com/org/repo/issues/163">Issue 163</a> $3.00 bounty
        <a href="https://github.com/org/repo/issues/200">Issue 200</a> $25.00 bounty
      `;
      const amount = AuthoritativeBountyVerifier.extractAmountNearIssueUrl(
        html,
        'https://github.com/org/repo/issues/163'
      );
      expect(amount).toBe(3);
    });

    it('extracts $25 for issue 200 (not $3 from issue 163)', () => {
      // Use enough HTML content between issues so amounts are correctly attributed
      const padding = 'x'.repeat(300); // Enough spacing to separate the two issue contexts
      const html = `
        <div><a href="https://github.com/org/repo/issues/163">Issue 163</a> $3.00 bounty</div>
        ${padding}
        <div><a href="https://github.com/org/repo/issues/200">Issue 200</a> $25.00 bounty</div>
      `;
      const amount = AuthoritativeBountyVerifier.extractAmountNearIssueUrl(
        html,
        'https://github.com/org/repo/issues/200'
      );
      expect(amount).toBe(25);
    });

    it('Algora verification parses structured row with phx-value-id as providerBountyId', async () => {
      const { SafeHttpClient } = await import('../src/lib/engine/http-client');
      const sampleRowHtml = `
        <table>
          <tbody>
            <tr>
              <td>
                <div class="cursor-pointer font-mono text-2xl">
                  <div class="font-extrabold text-emerald-300">$50</div>
                </div>
                <a href="https://github.com/tscircuit/jlcsearch/issues/999">jlcsearch#999</a>
              </td>
              <td>
                <div phx-click="toggle-claims" phx-value-id="HxNA2NKPtestID123">
                  <div>1 claims</div>
                </div>
              </td>
            </tr>
          </tbody>
        </table>
      `;
      vi.spyOn(SafeHttpClient, 'safeFetch').mockResolvedValueOnce({
        ok: true,
        status: 200,
        text: sampleRowHtml,
        headers: {},
      });

      const result = await AuthoritativeBountyVerifier.verify(
        'https://github.com/tscircuit/jlcsearch/issues/999',
        'algora.io',
        50
      );

      expect(result.verified).toBe(true);
      expect(result.record).not.toBeNull();
      expect(result.record!.providerBountyId).toBe('HxNA2NKPtestID123');
      expect(result.record!.exactRepo).toBe('tscircuit/jlcsearch');
      expect(result.record!.exactIssueNumber).toBe(999);
      expect(result.record!.amount).toBe(50);
      expect(result.record!.status).toBe('ACTIVE');
    });
  });

  describe('5. MIN_EXECUTABLE_BOUNTY enforcement', () => {
    it('MIN_EXECUTABLE_BOUNTY is at least $25', () => {
      expect(MIN_EXECUTABLE_BOUNTY).toBeGreaterThanOrEqual(25);
    });

    it('rejects $3 bounty with 152 competitors', () => {
      const result = PreSolveGate.evaluateSync({
        authoritativeAmount: 3,
        competingPrCount: 152,
      });
      expect(result.spendAI).toBe(false);
      expect(result.blockers.length).toBeGreaterThan(0);
      expect(result.blockers.some(b => b.includes('minimum'))).toBe(true);
    });

    it('rejects $10 bounty (below minimum)', () => {
      const result = PreSolveGate.evaluateSync({
        authoritativeAmount: 10,
      });
      expect(result.spendAI).toBe(false);
    });

    it('accepts $50 bounty with 2 competitors', () => {
      const result = PreSolveGate.evaluateSync({
        authoritativeAmount: 50,
        competingPrCount: 2,
      });
      expect(result.spendAI).toBe(true);
    });

    it('rejects $30 bounty with 15 competing PRs', () => {
      const result = PreSolveGate.evaluateSync({
        authoritativeAmount: 30,
        competingPrCount: 15,
      });
      expect(result.spendAI).toBe(false);
    });
  });

  describe('6. Founder correction #3: Amount mismatch does NOT auto-kill', () => {
    it('amount mismatch with viable authoritative amount should proceed', () => {
      // Scraper found $100, provider shows $75 — $75 is still above minimum
      const result = PreSolveGate.evaluateSync({
        authoritativeAmount: 75,
        competingPrCount: 2,
      });
      expect(result.spendAI).toBe(true);
    });

    it('amount mismatch with sub-minimum authoritative amount should reject', () => {
      // Scraper found $25, provider shows $3 — $3 is below minimum
      const result = PreSolveGate.evaluateSync({
        authoritativeAmount: 3,
        competingPrCount: 0,
      });
      expect(result.spendAI).toBe(false);
    });
  });

  describe('7. Founder correction #5: GitHub Direct = BLOCKED', () => {
    it('GitHub direct verification returns unverified', async () => {
      const result = await AuthoritativeBountyVerifier.verify(
        'https://github.com/some-org/some-repo/issues/42',
        'github.com',
        100,
        'Fix this bug. $100 bounty.'
      );
      expect(result.verified).toBe(false);
      expect(result.fundingClass).toBe('UNVERIFIED_BOUNTY');
      expect(result.rejectionReason).toContain('code host');
    });
  });
});
