import { describe, it, expect, vi, beforeEach } from 'vitest';
import { DiscoveryWorker } from '../src/lib/workers/discovery';
import { ExecutionWorker } from '../src/lib/workers/execution';
import { PayoutMonitorWorker } from '../src/lib/workers/payout-monitor';
import { LedgerEngine } from '../src/lib/engine/ledger';
import { SafeHttpClient } from '../src/lib/engine/http-client';
import { getDb } from '../src/lib/db';

describe('End-to-End Autonomous Opportunity Capture Pipeline', () => {
  const testGhsaId = `GHSA-2026-pasteur-e2e-${Date.now()}`;

  beforeEach(() => {
    vi.spyOn(SafeHttpClient, 'safeFetch').mockResolvedValue({
      ok: true,
      status: 200,
      text: JSON.stringify([
        {
          ghsa_id: testGhsaId,
          summary: 'Zero-cost security advisory remediation',
          severity: 'high',
          html_url: `https://github.com/advisories/${testGhsaId}`,
          description: 'Predetermined developer bounty $65 for qualifying patch. Zero cash required.',
          vulnerabilities: [{ package: { ecosystem: 'npm', name: 'sample-pkg' } }],
        },
      ]),
      headers: new Headers(),
    });
  });

  it('should run full lifecycle: Ingestion -> Verification -> Scoring -> Execution -> Reconciliation', async () => {
    const db = getDb();
    
    // 1. Discovery Cycle
    const discoveryWorker = new DiscoveryWorker();
    const discoveryResult = await discoveryWorker.runDiscoveryCycle();

    expect(discoveryResult.discoveredCount).toBeGreaterThanOrEqual(1);

    // 2. Find the ready opportunity that allows autonomous execution
    const readyOpp = db.prepare(`
      SELECT * FROM opportunities
      WHERE status = 'READY' AND automation_status = 'AUTOMATION_ALLOWED' AND cash_required = 0
      ORDER BY created_at DESC
      LIMIT 1
    `).get() as any;

    expect(readyOpp).toBeDefined();
    expect(readyOpp.cash_required).toBe(0);
    expect(readyOpp.automation_status).toBe('AUTOMATION_ALLOWED');

    // 3. Execution (Dry-Run / Live)
    const executionWorker = new ExecutionWorker();
    const claimResult = await executionWorker.executeClaim(readyOpp.id, 'DRY_RUN');

    expect(claimResult.success).toBe(true);
    expect(claimResult.externalReference).toBeDefined();
    expect(claimResult.claimId).toBeDefined();

    // 4. Verify Ledger Record
    const ledger = LedgerEngine.getLedgerSummary();
    expect(ledger).toBeDefined();
    expect(ledger.totalEntriesCount).toBeGreaterThan(0);
  });
});
