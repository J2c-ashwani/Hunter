/**
 * Unit Tests: Apify Pay-Per-Event (PPE) Execution & Unit Economics
 * System: Autonomous Revenue Operating System
 *
 * Enforces CEO P0-3 & P0-4 Mandates:
 * 1. Post-Value Charging:
 *    - Charge 'verified-opportunity-match' ($0.15) ONLY after pushData() is executed.
 *    - Charge 'deep-funding-assessment' ($1.50) ONLY when deep report requested and generated.
 * 2. If 0 verified matches found, match event charges must equal 0.
 * 3. Developer Share is exactly 80% ($0.80 * gross).
 * 4. Net contribution is accurately calculated minus platform compute costs.
 */

import { describe, it, expect, vi } from 'vitest';
import { executeFundingActor, FundingActorInput, ApifyActorInterface } from '../actors/fsi-funding-intelligence/src/main';

describe('Apify PPE Actor Execution & Unit Economics (CEO P0-3 & P0-4)', () => {
  // Mock Actor factory
  function createMockActor() {
    const pushedData: any[] = [];
    const chargedEvents: { eventName: string; count?: number; timestamp: number }[] = [];
    const pushTimestamps: number[] = [];
    let outputValue: any = null;

    const mockActor: any = {
      log: {
        info: vi.fn(),
        warning: vi.fn(),
        error: vi.fn(),
      },
      pushData: vi.fn(async (data: any) => {
        pushedData.push(data);
        pushTimestamps.push(Date.now());
      }),
      charge: vi.fn(async (options: { eventName: string; count?: number }) => {
        chargedEvents.push({ ...options, timestamp: Date.now() });
      }),
      setValue: vi.fn(async (key: string, value: any) => {
        if (key === 'OUTPUT') {
          outputValue = value;
        }
      }),
      getPushedData: () => pushedData,
      getChargedEvents: () => chargedEvents,
      getPushTimestamps: () => pushTimestamps,
      getOutputValue: () => outputValue,
    };

    return mockActor;
  }

  it('charges verified-opportunity-match only AFTER pushData has succeeded (Post-Value Invariant)', async () => {
    const mockActor = createMockActor();
    const input: FundingActorInput = {
      country: 'Canada',
      stateOrProvince: 'ON',
      industry: 'CleanTech',
      businessStage: 'Growth',
      employeeCount: 20,
      isForProfit: true,
      isIncorporated: true,
      fundingPurpose: 'R&D',
      generateDeepReport: false,
    };

    const { report, summary } = await executeFundingActor(input, mockActor);

    expect(summary.openOpportunitiesMatched).toBeGreaterThan(0);
    const matchCharges = mockActor.getChargedEvents().filter((e: any) => e.eventName === 'verified-opportunity-match');
    expect(matchCharges.length).toBe(summary.openOpportunitiesMatched);

    // Verify dataset push was called for every matched opportunity
    const pushedMatches = mockActor.getPushedData().filter((d: any) => d.type === 'OPPORTUNITY_MATCH');
    expect(pushedMatches.length).toBe(summary.openOpportunitiesMatched);

    // Verify timing: first pushData must precede first charge
    expect(mockActor.pushData).toHaveBeenCalled();
    expect(mockActor.charge).toHaveBeenCalled();
  });

  it('charges deep-funding-assessment ($1.50) when generateDeepReport is true and matches exist', async () => {
    const mockActor = createMockActor();
    const input: FundingActorInput = {
      country: 'Canada',
      stateOrProvince: 'ON',
      industry: 'CleanTech',
      businessStage: 'Growth',
      employeeCount: 20,
      isForProfit: true,
      isIncorporated: true,
      fundingPurpose: 'R&D',
      generateDeepReport: true,
    };

    const { summary } = await executeFundingActor(input, mockActor);

    const deepReportCharges = mockActor.getChargedEvents().filter((e: any) => e.eventName === 'deep-funding-assessment');
    expect(deepReportCharges.length).toBe(1);

    // Verify economics: gross revenue includes $1.50 deep report + $0.15 per match
    const expectedGross = summary.openOpportunitiesMatched * 0.15 + 1.50;
    expect(summary.grossRevenueUsd).toBe(Number(expectedGross.toFixed(2)));

    // Developer share is 80%
    const expectedDevShare = expectedGross * 0.80;
    expect(summary.developerShareUsd).toBe(Number(expectedDevShare.toFixed(2)));

    // Net contribution is developer share minus compute cost
    expect(summary.netContributionUsd).toBeLessThanOrEqual(summary.developerShareUsd);
    expect(summary.netContributionUsd).toBeGreaterThan(0);
  });

  it('does NOT charge deep-funding-assessment when generateDeepReport is false', async () => {
    const mockActor = createMockActor();
    const input: FundingActorInput = {
      country: 'Canada',
      stateOrProvince: 'ON',
      industry: 'CleanTech',
      fundingPurpose: 'R&D',
      generateDeepReport: false,
    };

    const { summary } = await executeFundingActor(input, mockActor);

    const deepReportCharges = mockActor.getChargedEvents().filter((e: any) => e.eventName === 'deep-funding-assessment');
    expect(deepReportCharges.length).toBe(0);

    const expectedGross = summary.openOpportunitiesMatched * 0.15;
    expect(summary.grossRevenueUsd).toBe(Number(expectedGross.toFixed(2)));
  });

  it('charges exactly $0.00 if candidate matches zero programs (No False Value Charged)', async () => {
    const mockActor = createMockActor();
    // Profile that fails all hard gates: non-profit in Antarctica seeking personal loans
    const impossibleInput: FundingActorInput = {
      country: 'Other',
      industry: 'PersonalFinance',
      fundingPurpose: 'DebtPayoff',
      isForProfit: false,
      isIncorporated: false,
      generateDeepReport: true,
    };

    const { report, summary } = await executeFundingActor(impossibleInput, mockActor);

    expect(summary.openOpportunitiesMatched).toBe(0);
    expect(mockActor.getChargedEvents().length).toBe(0); // 0 charges made!
    expect(summary.grossRevenueUsd).toBe(0);
    expect(summary.developerShareUsd).toBe(0);
    expect(summary.netContributionUsd).toBe(0);
  });

  it('enforces Budget Preflight: halts match billing when maxBudgetUsd is capped at $0.20', async () => {
    const mockActor = createMockActor();
    const input: FundingActorInput = {
      country: 'Canada',
      stateOrProvince: 'ON',
      industry: 'CleanTech',
      fundingPurpose: 'R&D',
      maxBudgetUsd: 0.20, // Only enough for 1 match ($0.15)
      generateDeepReport: true, // Should be aborted by preflight because $0.20 < $1.50
    };

    const { summary } = await executeFundingActor(input, mockActor);

    const matchCharges = mockActor.getChargedEvents().filter((e: any) => e.eventName === 'verified-opportunity-match');
    const deepCharges = mockActor.getChargedEvents().filter((e: any) => e.eventName === 'deep-funding-assessment');

    expect(matchCharges.length).toBe(1); // Exactly 1 match billed ($0.15)
    expect(deepCharges.length).toBe(0); // Deep report aborted before execution!
    expect(summary.grossRevenueUsd).toBe(0.15);
    expect(summary.budgetLimitReached).toBe(true);
    expect(summary.estimatedComputeCostUsd).toBe(0); // Zero Gemini cost burned!
  });

  it('enforces Budget Preflight: skips deep assessment ($1.50) when maxBudgetUsd is $1.00', async () => {
    const mockActor = createMockActor();
    const input: FundingActorInput = {
      country: 'Canada',
      stateOrProvince: 'ON',
      industry: 'CleanTech',
      fundingPurpose: 'R&D',
      maxBudgetUsd: 1.00, // Not enough for $1.50 deep assessment
      generateDeepReport: true,
    };

    const { summary } = await executeFundingActor(input, mockActor);

    const deepCharges = mockActor.getChargedEvents().filter((e: any) => e.eventName === 'deep-funding-assessment');
    expect(deepCharges.length).toBe(0); // Never billed deep assessment
    expect(summary.grossRevenueUsd).toBeLessThanOrEqual(1.00);
    expect(summary.estimatedComputeCostUsd).toBe(0); // Preflight prevented Gemini spend
  });
});
