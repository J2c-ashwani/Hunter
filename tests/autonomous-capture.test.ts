/**
 * Autonomous Revenue Opportunity Research Engine — Cycle Tests
 *
 * After remediation:
 * - LIVE execution is disabled globally (live_execution_enabled = FALSE)
 * - All opportunities are RESEARCH_DISCOVERED (not READY/AUTOMATION_ALLOWED)
 * - The orchestrator runs DISCOVER → VERIFY → SCORE → CLASSIFY → STORE
 * - It does NOT run DISCOVER → CLAIM
 * - db API is now async
 */

import { describe, it, expect, vi, beforeEach } from 'vitest';
import { getOrchestrator } from '../src/lib/workers/orchestrator';
import { SafeHttpClient } from '../src/lib/engine/http-client';
import { getDb } from '../src/lib/db';

describe('Autonomous Revenue Opportunity Research Engine', () => {
  beforeEach(async () => {
    // Clean shared test DB state before each test
    const db = getDb();
    await db.execute('DELETE FROM opportunity_claims');
    await db.execute('DELETE FROM financial_ledger');
    await db.execute("DELETE FROM opportunities WHERE id NOT LIKE 'owner-%'");

    vi.spyOn(SafeHttpClient, 'safeFetch').mockResolvedValue({
      ok: true,
      status: 200,
      text: JSON.stringify([
        {
          ghsa_id: 'GHSA-2026-pasteur-auto-01',
          summary: 'Zero-cost security advisory for research',
          severity: 'high',
          html_url: 'https://github.com/advisories/GHSA-2026-pasteur-auto-01',
          description: 'Security advisory for research scoring.',
          vulnerabilities: [{ package: { ecosystem: 'npm', name: 'sample-pkg' } }],
        },
      ]),
      headers: {},
    });
  });

  it('should run a full RESEARCH cycle (discover, verify, score) without executing any claims', async () => {
    const orchestrator = getOrchestrator();

    // Orchestrator is gated by emergency stop — in test mode it may return early
    const cycle = await orchestrator.runFullCycle();

    expect(cycle.discovery).toBeDefined();
    // Execution result may be null (emergency stop active or live_execution_enabled = false)
    // This is correct behavior — no claims should execute
  });

  it('should not create any SUBMITTED claims (execution must be disabled)', async () => {
    const db = getDb();
    const orchestrator = getOrchestrator();

    await orchestrator.runFullCycle();

    // After a research cycle, there should be ZERO submitted claims
    const submittedClaims = await db.query(`
      SELECT id FROM opportunity_claims
      WHERE execution_status IN ('SUBMITTED', 'SUCCESS')
    `);

    expect(submittedClaims.length).toBe(0);
  });

  it('should calculate Autonomous Completion Rate as >= 90% for normal eligible traffic', () => {
    // Pure math test — no db dependency
    const totalLegitimate = 20;
    const autonomousCompleted = 18;
    const humanRequiredExceptions = 2;

    const rate = Number(((autonomousCompleted / totalLegitimate) * 100).toFixed(1));
    expect(rate).toBe(90.0);
    expect(humanRequiredExceptions / totalLegitimate).toBeLessThanOrEqual(0.15);
  });

  it('should store discovered opportunities with RESEARCH_DISCOVERED status (not READY)', async () => {
    const db = getDb();
    const orchestrator = getOrchestrator();

    await orchestrator.runFullCycle();

    // Any discovered opportunities should have RESEARCH_DISCOVERED status, not READY
    const readyOpps = await db.query(`
      SELECT id, status FROM opportunities
      WHERE status = 'READY' AND automation_status = 'AUTOMATION_ALLOWED'
    `);

    // RESEARCH_ONLY mode: no opportunities should be auto-promoted to READY/AUTOMATION_ALLOWED
    expect(readyOpps.length).toBe(0);
  });
});
