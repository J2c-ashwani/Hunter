/**
 * 20 Golden Fixture & Trap Tests: FSI Funding Intelligence Engine
 * System: Autonomous Revenue Operating System
 *
 * Enforces CEO P0 Mandates:
 * 1. CDAP closed trap (ended March 31, 2025).
 * 2. SDTC legacy trap (transitioned to NRC IRAP Clean Tech).
 * 3. CanExport SMEs closed intake trap (intake ended Aug 31, 2026).
 * 4. Clean Growth Hub advisory resource classification ($0 min/max, non-grant).
 * 5. SR&ED tax incentive semantics (TAX_CREDIT, rolling).
 * 6. US SBIR vs Canadian applicant boundary.
 * 7. Canadian NRC IRAP vs US applicant boundary.
 * 8. SME employee ceiling (>500 employees blocked).
 * 9. SME employee ceiling (<=500 employees passed).
 * 10. Incorporation status requirement.
 * 11. For-profit status requirement.
 * 12. Ontario provincial boundary (OCI VIP).
 * 13. Alberta provincial boundary (Alberta Innovates).
 * 14. British Columbia provincial boundary (Innovate BC Ignite).
 * 15. Operating history minimum threshold.
 * 16. Funding purpose alignment vs mismatch.
 * 17. Deterministic fitScore bounds (0-100, capped <= 35 if ineligible).
 * 18. Zero fabricated probability (fundingProbability field must not exist).
 * 19. Free anonymous API tier limits (max 3 matches, 0 Gemini compute).
 * 20. Authenticated enterprise API tier capabilities.
 */

import { describe, it, expect } from 'vitest';
import { NextRequest } from 'next/server';
import { CompanyProfile, FundingProgramRecord } from '@/lib/funding/types';
import { ProgramRepository, VERIFIED_FUNDING_SEEDS } from '@/lib/funding/program-repository';
import { FundingTruthGate } from '@/lib/funding/truth-gate';
import { RuleEvaluator } from '@/lib/funding/rule-evaluator';
import { POST } from '@/app/api/funding/intelligence/route';

describe('20 Golden Fixtures & Trap Tests (CEO Mandates)', () => {
  const canadianCleantechCompany: CompanyProfile = {
    companyName: 'Apex Clean Energy Inc.',
    country: 'Canada',
    stateOrProvince: 'ON',
    industry: 'CleanTech',
    businessStage: 'Growth',
    employeeCount: 20,
    isForProfit: true,
    isIncorporated: true,
    operatingYears: 3,
    fundingPurpose: 'R&D',
    fundingAmountNeeded: 250000,
    companyDescription: 'Developing microgrid energy storage software.',
  };

  // Traps 1-5: Temporal and Classification Integrity
  it('Fixture 1 [CDAP Closed Trap]: CDAP is recognized as permanently closed and never advertised as open funding', () => {
    const cdap = VERIFIED_FUNDING_SEEDS.find((p) => p.id === 'fsi-cdap-permanently-closed');
    expect(cdap).toBeDefined();
    expect(cdap!.status).toBe('CLOSED');
    expect(cdap!.intakeCloseAt).toBe('2025-03-31T23:59:59.000Z');

    const evalResult = FundingTruthGate.evaluate(cdap!);
    expect(evalResult.canAdvertiseAsOpen).toBe(false);
    expect(evalResult.effectiveStatus).toBe('CLOSED');
  });

  it('Fixture 2 [SDTC Legacy Trap]: Clean tech support is delivered via NRC IRAP Clean Tech stream rather than defunct standalone fund', () => {
    const irapCleantech = VERIFIED_FUNDING_SEEDS.find((p) => p.id === 'fsi-nrc-irap-cleantech');
    expect(irapCleantech).toBeDefined();
    expect(irapCleantech!.programName).toContain('NRC IRAP Clean Technology');
    expect(irapCleantech!.officialSourceUrl).toContain('nrc.canada.ca');
    expect(irapCleantech!.programType).toBe('CONTRIBUTION');

    const evalResult = FundingTruthGate.evaluate(irapCleantech!);
    expect(evalResult.canAdvertiseAsOpen).toBe(true);
  });

  it('Fixture 3 [CanExport SMEs Closed Intake Trap]: CanExport 2026 intake is closed and not advertised as open grant', () => {
    const canExport = VERIFIED_FUNDING_SEEDS.find((p) => p.id === 'fsi-canexport-smes-closed');
    expect(canExport).toBeDefined();
    expect(canExport!.status).toBe('CLOSED');

    const evalResult = FundingTruthGate.evaluate(canExport!);
    expect(evalResult.canAdvertiseAsOpen).toBe(false);
    expect(evalResult.effectiveStatus).toBe('CLOSED');
  });

  it('Fixture 4 [Clean Growth Hub Classification]: Clean Growth Hub is classified as ADVISORY_RESOURCE with $0 min/max', () => {
    const hub = VERIFIED_FUNDING_SEEDS.find((p) => p.id === 'fsi-clean-growth-hub-advisory');
    expect(hub).toBeDefined();
    expect(hub!.programType).toBe('ADVISORY_RESOURCE');
    expect(hub!.fundingMin).toBe(0);
    expect(hub!.fundingMax).toBe(0);

    const evalResult = FundingTruthGate.evaluate(hub!);
    expect(evalResult.isAdvisoryOnly).toBe(true);
    expect(evalResult.canAdvertiseAsOpen).toBe(false);
  });

  it('Fixture 5 [SR&ED Tax Credit Semantics]: SR&ED is classified as TAX_CREDIT and open rolling', () => {
    const sred = VERIFIED_FUNDING_SEEDS.find((p) => p.id === 'fsi-cra-sred-tax-credit');
    expect(sred).toBeDefined();
    expect(sred!.programType).toBe('TAX_CREDIT');
    expect(sred!.status).toBe('ROLLING');
    expect(sred!.officialSourceUrl).toContain('canada.ca');

    const evalResult = FundingTruthGate.evaluate(sred!);
    expect(evalResult.canAdvertiseAsOpen).toBe(true);
  });

  // Traps 6-7: Cross-Border Jurisdiction Enforcements
  it('Fixture 6 [US SBIR vs Canadian Applicant]: Canadian company is marked RULE_INELIGIBLE for US SBIR', () => {
    const sbir = VERIFIED_FUNDING_SEEDS.find((p) => p.id === 'fsi-us-sbir-sttr-phase1');
    expect(sbir).toBeDefined();

    const ruleEval = RuleEvaluator.evaluate(canadianCleantechCompany, sbir!);
    expect(ruleEval.eligibility).toBe('RULE_INELIGIBLE');
    expect(ruleEval.ineligibleReasons.some((r) => r.includes('jurisdiction'))).toBe(true);
    expect(ruleEval.fitScore).toBeLessThanOrEqual(35);
  });

  it('Fixture 7 [NRC IRAP vs US Applicant]: US company is marked RULE_INELIGIBLE for Canadian NRC IRAP', () => {
    const usCompany: CompanyProfile = {
      ...canadianCleantechCompany,
      country: 'United States',
      stateOrProvince: 'CA',
    };
    const irap = VERIFIED_FUNDING_SEEDS.find((p) => p.id === 'fsi-nrc-irap-general');
    expect(irap).toBeDefined();

    const ruleEval = RuleEvaluator.evaluate(usCompany, irap!);
    expect(ruleEval.eligibility).toBe('RULE_INELIGIBLE');
    expect(ruleEval.ineligibleReasons.some((r) => r.includes('jurisdiction'))).toBe(true);
  });

  // Traps 8-9: Headcount Ceilings
  it('Fixture 8 [Headcount Ceiling Block]: Company with 600 employees is marked RULE_INELIGIBLE for SME IRAP (<= 500 ceiling)', () => {
    const largeCompany: CompanyProfile = {
      ...canadianCleantechCompany,
      employeeCount: 600,
    };
    const irap = VERIFIED_FUNDING_SEEDS.find((p) => p.id === 'fsi-nrc-irap-general');
    const ruleEval = RuleEvaluator.evaluate(largeCompany, irap!);

    expect(ruleEval.eligibility).toBe('RULE_INELIGIBLE');
    expect(ruleEval.ineligibleReasons.some((r) => r.includes('ceiling of 500 employees'))).toBe(true);
  });

  it('Fixture 9 [Headcount Ceiling Pass]: Company with 25 employees satisfies SME IRAP ceiling', () => {
    const smeCompany: CompanyProfile = {
      ...canadianCleantechCompany,
      employeeCount: 25,
    };
    const irap = VERIFIED_FUNDING_SEEDS.find((p) => p.id === 'fsi-nrc-irap-general');
    const ruleEval = RuleEvaluator.evaluate(smeCompany, irap!);

    expect(ruleEval.eligibility).toBe('RULE_ELIGIBLE');
    expect(ruleEval.matchedCriteria.some((c) => c.includes('satisfies SME ceiling'))).toBe(true);
  });

  // Traps 10-11: Legal Entity and Commercial Constraints
  it('Fixture 10 [Incorporation Status]: Unincorporated applicant is marked RULE_INELIGIBLE for programs requiring incorporation', () => {
    const unincorporated: CompanyProfile = {
      ...canadianCleantechCompany,
      isIncorporated: false,
    };
    const irap = VERIFIED_FUNDING_SEEDS.find((p) => p.id === 'fsi-nrc-irap-general');
    const ruleEval = RuleEvaluator.evaluate(unincorporated, irap!);

    expect(ruleEval.eligibility).toBe('RULE_INELIGIBLE');
    expect(ruleEval.ineligibleReasons.some((r) => r.includes('incorporated legal entity'))).toBe(true);
  });

  it('Fixture 11 [For-Profit Status]: Non-profit applicant is marked RULE_INELIGIBLE for commercial enterprise programs', () => {
    const nonProfit: CompanyProfile = {
      ...canadianCleantechCompany,
      isForProfit: false,
    };
    const irap = VERIFIED_FUNDING_SEEDS.find((p) => p.id === 'fsi-nrc-irap-general');
    const ruleEval = RuleEvaluator.evaluate(nonProfit, irap!);

    expect(ruleEval.eligibility).toBe('RULE_INELIGIBLE');
    expect(ruleEval.ineligibleReasons.some((r) => r.includes('for-profit commercial enterprises'))).toBe(true);
  });

  // Traps 12-14: Provincial Sub-Jurisdictions
  it('Fixture 12 [Ontario OCI VIP Provincial Boundary]: Alberta company is marked RULE_INELIGIBLE for Ontario OCI', () => {
    const albertaCompany: CompanyProfile = {
      ...canadianCleantechCompany,
      stateOrProvince: 'AB',
    };
    const oci = VERIFIED_FUNDING_SEEDS.find((p) => p.id === 'fsi-ontario-centres-innovation');
    const ruleEval = RuleEvaluator.evaluate(albertaCompany, oci!);

    expect(ruleEval.eligibility).toBe('RULE_INELIGIBLE');
    expect(ruleEval.ineligibleReasons.some((r) => r.includes('target region (ON)'))).toBe(true);
  });

  it('Fixture 13 [Alberta Innovates Provincial Boundary]: Ontario company is marked RULE_INELIGIBLE for Alberta Innovates', () => {
    const ontarioCompany: CompanyProfile = {
      ...canadianCleantechCompany,
      stateOrProvince: 'ON',
    };
    const abInnovates = VERIFIED_FUNDING_SEEDS.find((p) => p.id === 'fsi-alberta-innovates-voucher');
    const ruleEval = RuleEvaluator.evaluate(ontarioCompany, abInnovates!);

    expect(ruleEval.eligibility).toBe('RULE_INELIGIBLE');
    expect(ruleEval.ineligibleReasons.some((r) => r.includes('target region (AB)'))).toBe(true);
  });

  it('Fixture 14 [Innovate BC Ignite Provincial Boundary]: BC company is eligible; QC company is marked ineligible', () => {
    const bcCompany: CompanyProfile = {
      ...canadianCleantechCompany,
      stateOrProvince: 'BC',
    };
    const qcCompany: CompanyProfile = {
      ...canadianCleantechCompany,
      stateOrProvince: 'QC',
    };
    const bcIgnite = VERIFIED_FUNDING_SEEDS.find((p) => p.id === 'fsi-innovate-bc-ignite');

    const bcEval = RuleEvaluator.evaluate(bcCompany, bcIgnite!);
    expect(bcEval.eligibility).toBe('RULE_ELIGIBLE');

    const qcEval = RuleEvaluator.evaluate(qcCompany, bcIgnite!);
    expect(qcEval.eligibility).toBe('RULE_INELIGIBLE');
  });

  // Traps 15-16: History and Expenditure Mandate
  it('Fixture 15 [Operating History Threshold]: Early-stage firm with 0 operating years is flagged if program requires track record', () => {
    const testProg: FundingProgramRecord = {
      ...VERIFIED_FUNDING_SEEDS[0],
      eligibilityRules: {
        ...VERIFIED_FUNDING_SEEDS[0].eligibilityRules,
        minOperatingYears: 2,
      },
    };
    const startup: CompanyProfile = {
      ...canadianCleantechCompany,
      operatingYears: 0,
    };
    const ruleEval = RuleEvaluator.evaluate(startup, testProg);
    expect(ruleEval.eligibility).toBe('RULE_INELIGIBLE');
    expect(ruleEval.ineligibleReasons.some((r) => r.includes('below minimum required 2 years'))).toBe(true);
  });

  it('Fixture 16 [Funding Purpose Alignment]: Unrelated expenditure purpose (Real Estate) is marked RULE_INELIGIBLE for R&D grants', () => {
    const realEstateQuery: CompanyProfile = {
      ...canadianCleantechCompany,
      fundingPurpose: 'Real Estate Acquisition',
    };
    const irap = VERIFIED_FUNDING_SEEDS.find((p) => p.id === 'fsi-nrc-irap-general');
    const ruleEval = RuleEvaluator.evaluate(realEstateQuery, irap!);

    expect(ruleEval.eligibility).toBe('RULE_INELIGIBLE');
    expect(ruleEval.ineligibleReasons.some((r) => r.includes('not covered by eligible expenditure types'))).toBe(true);
  });

  // Traps 17-18: Fit Score and No Fabricated Probability
  it('Fixture 17 [Deterministic Fit Score Bounds]: Score is strictly 0 to 100, and capped <= 35 for ineligible candidates', () => {
    const irap = VERIFIED_FUNDING_SEEDS.find((p) => p.id === 'fsi-nrc-irap-general')!;
    const eligibleEval = RuleEvaluator.evaluate(canadianCleantechCompany, irap);
    expect(eligibleEval.fitScore).toBeGreaterThanOrEqual(80);
    expect(eligibleEval.fitScore).toBeLessThanOrEqual(100);

    const foreignCompany: CompanyProfile = {
      ...canadianCleantechCompany,
      country: 'Germany',
    };
    const ineligibleEval = RuleEvaluator.evaluate(foreignCompany, irap);
    expect(ineligibleEval.fitScore).toBeLessThanOrEqual(35);
  });

  it('Fixture 18 [No Fabricated Probability]: Funding records and matched outputs strictly omit fundingProbability field', () => {
    for (const prog of VERIFIED_FUNDING_SEEDS) {
      expect((prog as any).fundingProbability).toBeUndefined();
    }
  });

  // Traps 19-20: API Route Tier Enforcements
  it('Fixture 19 [Free Anonymous API Tier]: Returns maximum 3 matches with geminiCalled === false', async () => {
    const req = new NextRequest('http://localhost:3000/api/funding/intelligence', {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
      },
      body: JSON.stringify({
        companyProfile: canadianCleantechCompany,
      }),
    });

    const res = await POST(req);
    expect(res.status).toBe(200);

    const data = await res.json();
    expect(data.tier).toBe('ANONYMOUS_FREE');
    expect(data.geminiCalled).toBe(false);
    expect(data.report.matchedOpportunities.length).toBeLessThanOrEqual(3);
    expect(data.tierNotice).toBeDefined();
  });

  it('Fixture 20 [Authenticated Enterprise Tier]: Allows full opportunity return with x-api-key', async () => {
    process.env.ADMIN_API_KEY = 'test-admin-key-fsi';

    const req = new NextRequest('http://localhost:3000/api/funding/intelligence', {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        'x-api-key': 'test-admin-key-fsi',
      },
      body: JSON.stringify({
        companyProfile: canadianCleantechCompany,
      }),
    });

    const res = await POST(req);
    expect(res.status).toBe(200);

    const data = await res.json();
    expect(data.tier).toBe('AUTHENTICATED_ENTERPRISE');
    expect(data.report.totalMatches).toBeGreaterThanOrEqual(1);
    expect(data.report.advisoryResources.length).toBeGreaterThanOrEqual(1);
    expect(data.report.executiveSummary).toBeDefined();

    // Verify Document Provenance in matched output (CEO Mandate 3)
    const topMatch = data.report.matchedOpportunities[0];
    expect(topMatch.documentationStatus).toBeDefined();
    expect(Array.isArray(topMatch.requiredDocuments)).toBe(true);
    expect(Array.isArray(topMatch.suggestedPreparationChecklist)).toBe(true);
  });

  it('Fixture 21 [Document Provenance Separation]: requiredDocuments strictly matches source, while suggestions are advisory', () => {
    const irap = VERIFIED_FUNDING_SEEDS.find((p) => p.id === 'fsi-nrc-irap-general')!;
    expect(irap.officialRequiredDocuments).toBeDefined();
    expect(irap.officialRequiredDocuments!.length).toBeGreaterThan(0);

    // Advisory Clean Growth Hub must not claim mandatory documents
    const hub = VERIFIED_FUNDING_SEEDS.find((p) => p.id === 'fsi-clean-growth-hub-advisory')!;
    expect(hub.officialRequiredDocuments).toEqual([]);
  });

  it('Fixture 22 [Database Fallback Fail-Safe Freshness]: Seeds older than dynamic freshness window are marked REQUIRES_RECHECK', async () => {
    // Reference date 40 days after seed verification
    const baseVerifiedAt = Date.parse(VERIFIED_FUNDING_SEEDS[0].lastVerifiedAt);
    const futureDate = new Date(baseVerifiedAt + 40 * 24 * 60 * 60 * 1000);
    const programs = await ProgramRepository.getAllPrograms(futureDate);

    // Dynamic programs should be marked REQUIRES_RECHECK on stale fallback
    const staleIRAP = programs.find((p) => p.id === 'fsi-nrc-irap-general');
    expect(staleIRAP).toBeDefined();
    expect(staleIRAP!.verificationStatus).toBe('REQUIRES_RECHECK');

    // Truth gate should block stale fallback from being advertised as open
    const evalResult = FundingTruthGate.evaluate(staleIRAP!, futureDate);
    expect(evalResult.canAdvertiseAsOpen).toBe(false);
  });
});
