/**
 * End-to-End Autonomous Opportunity Research Pipeline Tests
 *
 * After remediation, the pipeline is: DISCOVER → VERIFY → SCORE → STORE
 * NOT: DISCOVER → CLAIM → PAYOUT
 *
 * Tests verify:
 * 1. Discovery works (finds and stores research candidates)
 * 2. Execution is blocked (live_execution_enabled = FALSE)
 * 3. Ledger has no fabricated entries from the pipeline
 * 4. Opportunities are stored as RESEARCH_DISCOVERED
 */

import { describe, it, expect, vi, beforeEach } from 'vitest';
import { DiscoveryWorker } from '../src/lib/workers/discovery';
import { ExecutionWorker } from '../src/lib/workers/execution';
import { LedgerEngine } from '../src/lib/engine/ledger';
import { SafeHttpClient } from '../src/lib/engine/http-client';
import { getDb } from '../src/lib/db';

describe('End-to-End Autonomous Opportunity Research Pipeline', () => {
  const testGhsaId = `GHSA-2026-pasteur-e2e-${Date.now()}`;

  beforeEach(async () => {
    // Clean the test DB state before each test to prevent cross-contamination
    const db = getDb();
    await db.execute('DELETE FROM opportunity_claims');
    await db.execute('DELETE FROM financial_ledger');
    await db.execute("DELETE FROM opportunities WHERE id NOT LIKE 'owner-%'");

    // Ensure an owner profile exists for the tests
    await db.execute(`
      INSERT INTO owner_profile (
        id, full_name, email, country, region, jurisdictions, languages,
        created_at, updated_at
      ) VALUES (
        'owner-1', 'Test Owner', 'test@example.com', 'US', 'CA', '["US", "GLOBAL"]', '["English"]',
        CURRENT_TIMESTAMP, CURRENT_TIMESTAMP
      ) ON CONFLICT (id) DO NOTHING
    `);

    vi.spyOn(SafeHttpClient, 'safeFetch').mockResolvedValue({
      ok: true,
      status: 200,
      text: JSON.stringify([
        {
          ghsa_id: testGhsaId,
          summary: 'Zero-cost security advisory for research scoring',
          severity: 'high',
          html_url: `https://github.com/advisories/${testGhsaId}`,
          description: 'Security advisory for informational and research purposes only.',
          vulnerabilities: [{ package: { ecosystem: 'npm', name: 'sample-pkg' } }],
        },
      ]),
      headers: new Headers(),
    });
  });

  it('should run research pipeline: Ingestion → Verification → Scoring → Store (NO execution)', async () => {
    const db = getDb();

    // 1. Discovery Cycle — should store research candidates
    const discoveryWorker = new DiscoveryWorker();
    const discoveryResult = await discoveryWorker.runDiscoveryCycle();

    expect(discoveryResult.discoveredCount).toBeGreaterThanOrEqual(1);

    // 2. Verify opportunities are stored as RESEARCH_DISCOVERED (not READY)
    const researchOpp = await db.queryOne(`
      SELECT * FROM opportunities
      WHERE status = 'RESEARCH_DISCOVERED'
      ORDER BY created_at DESC
      LIMIT 1
    `) as any;

    expect(researchOpp).toBeDefined();
    // RESEARCH_ONLY: automation must NOT be allowed
    expect(researchOpp.automation_status).toBe('RESEARCH_ONLY');
    expect(researchOpp.cash_required).toBe(0);
    // RESEARCH_ONLY: no fabricated rewards
    expect(researchOpp.reward_amount).toBe(0);

    // 3. Execution must be blocked — live_execution_enabled = FALSE
    const executionWorker = new ExecutionWorker();
    const claimResult = await executionWorker.executeClaim(researchOpp.id, 'LIVE');

    expect(claimResult.success).toBe(false);
    // execution worker returns reason via 'reason' or 'error' field
    expect(claimResult.reason ?? claimResult.error).toBeDefined();

    // DRY_RUN should also be blocked in RESEARCH_ONLY mode
    const dryRunResult = await executionWorker.executeClaim(researchOpp.id, 'DRY_RUN');
    expect(dryRunResult.success).toBe(false);
  });

  it('should have an empty production ledger (no synthetic entries created by pipeline)', async () => {
    // Run discovery
    const discoveryWorker = new DiscoveryWorker();
    await discoveryWorker.runDiscoveryCycle();

    // Ledger must have $0 — no entries from fake claim submissions
    const summary = await LedgerEngine.getLedgerSummary();
    expect(summary).toBeDefined();

    // No SUBMITTED or RECEIVED entries should exist from the research pipeline
    expect(summary.submittedValueUsd).toBe(0);
    expect(summary.confirmedReceivedUsd).toBe(0);
  });

  it('should not create any claim records during research-only discovery', async () => {
    const db = getDb();

    const discoveryWorker = new DiscoveryWorker();
    await discoveryWorker.runDiscoveryCycle();

    // Verify: discovery alone must never create claim records
    const claims = await db.query(`
      SELECT id FROM opportunity_claims
      WHERE execution_status IN ('SUBMITTED', 'SUCCESS', 'EXECUTING')
    `);

    expect(claims.length).toBe(0);
  });
});
