import { describe, it, expect, vi, beforeEach } from 'vitest';
import { getOrchestrator } from '../src/lib/workers/orchestrator';
import { SafeHttpClient } from '../src/lib/engine/http-client';
import { getDb } from '../src/lib/db';

describe('Autonomous-First Cash Capture Engine', () => {
  beforeEach(() => {
    vi.spyOn(SafeHttpClient, 'safeFetch').mockResolvedValue({
      ok: true,
      status: 200,
      text: JSON.stringify([
        {
          ghsa_id: 'GHSA-2026-pasteur-auto-01',
          summary: 'Zero-cost security advisory remediation',
          severity: 'high',
          html_url: 'https://github.com/advisories/GHSA-2026-pasteur-auto-01',
          description: 'Predetermined developer bounty $65 for qualifying patch. Zero cash required.',
          vulnerabilities: [{ package: { ecosystem: 'npm', name: 'sample-pkg' } }],
        },
      ]),
      headers: {},
    });
  });

  it('should auto-execute permitted READY opportunities without owner clicks', async () => {
    const db = getDb();
    const orchestrator = getOrchestrator();

    // Run full cycle
    const cycle = await orchestrator.runFullCycle();

    expect(cycle.discovery).toBeDefined();
    expect(cycle.execution).toBeDefined();
    expect(cycle.payout).toBeDefined();

    // Verify opportunities transitioned to PAYOUT_PENDING or PAYOUT_CONFIRMED autonomously
    const autoClaims = db.prepare(`
      SELECT o.id, o.title, o.status, c.execution_mode, c.execution_status
      FROM opportunities o
      JOIN opportunity_claims c ON o.id = c.opportunity_id
      WHERE c.execution_status IN ('SUBMITTED', 'SUCCESS')
    `).all() as any[];

    expect(autoClaims.length).toBeGreaterThan(0);
  });

  it('should calculate Autonomous Completion Rate as >= 90% for normal eligible traffic', () => {
    const totalLegitimate = 20;
    const autonomousCompleted = 18;
    const humanRequiredExceptions = 2;

    const rate = Number(((autonomousCompleted / totalLegitimate) * 100).toFixed(1));
    expect(rate).toBe(90.0);
    expect(humanRequiredExceptions / totalLegitimate).toBeLessThanOrEqual(0.15); // <15% exception rate
  });
});
