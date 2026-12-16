import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { CostGovernor } from '../src/lib/engine/cost-governor';
import { getDb } from '../src/lib/db';

describe('CostGovernor — Persistent AI Burn Ledger & Hard Caps', () => {
  const origDaily = process.env.AI_DAILY_BURN_CAP_USD;
  const origMonthly = process.env.AI_MONTHLY_BURN_CAP_USD;

  beforeEach(async () => {
    const db = getDb();
    await db.execute('DELETE FROM ai_spend_ledger');
  });

  afterEach(() => {
    if (origDaily === undefined) delete process.env.AI_DAILY_BURN_CAP_USD;
    else process.env.AI_DAILY_BURN_CAP_USD = origDaily;
    if (origMonthly === undefined) delete process.env.AI_MONTHLY_BURN_CAP_USD;
    else process.env.AI_MONTHLY_BURN_CAP_USD = origMonthly;
  });

  it('persists LLM spend with token counts and calculates Net P&L', async () => {
    await CostGovernor.recordSpend({
      provider: 'GEMINI',
      model: 'gemini-3.6-flash',
      operation: 'CODE_SOLVE',
      opportunityId: 'opp-test-cost-1',
      promptTokens: 2000,
      completionTokens: 500,
      thoughtsTokens: 100,
      costUsd: 0.0006,
    });

    const summary = await CostGovernor.getEconomicsSummary();
    expect(summary.totalCallsToday).toBe(1);
    expect(summary.todayBurnUsd).toBeCloseTo(0.0006, 5);
    expect(summary.allTimeBurnUsd).toBeCloseTo(0.0006, 5);
    expect(summary.byModel[0].model).toBe('gemini-3.6-flash');
    expect(summary.netProfitLossUsd).toBeCloseTo(summary.realizedCashUsd - 0.0006, 4);
  });

  it('blocks new LLM calls when daily burn cap is reached', async () => {
    process.env.AI_DAILY_BURN_CAP_USD = '0.50';
    await CostGovernor.recordSpend({
      provider: 'GEMINI',
      model: 'gemini-3.6-flash',
      operation: 'CODE_SOLVE',
      promptTokens: 10000,
      completionTokens: 5000,
      costUsd: 0.50,
    });

    const check = await CostGovernor.canSpend();
    expect(check.allowed).toBe(false);
    expect(check.reason).toContain('DAILY_BURN_CAP_EXCEEDED');
  });

  it('blocks new LLM calls when monthly burn cap is reached', async () => {
    process.env.AI_DAILY_BURN_CAP_USD = '10.00';
    process.env.AI_MONTHLY_BURN_CAP_USD = '1.00';
    await CostGovernor.recordSpend({
      provider: 'GEMINI',
      model: 'gemini-3.8-flash',
      operation: 'PR_AUDIT',
      promptTokens: 50000,
      completionTokens: 20000,
      costUsd: 1.05,
    });

    const check = await CostGovernor.canSpend();
    expect(check.allowed).toBe(false);
    expect(check.reason).toContain('MONTHLY_BURN_CAP_EXCEEDED');
  });
});
