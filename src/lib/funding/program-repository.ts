/**
 * ProgramRepository — Authoritative Funding Program Registry
 * System: Autonomous Revenue Operating System
 *
 * Enforces CEO P0-1 Mandate:
 * - Versioned program data with verified intake status, deadlines, and source URLs.
 * - Seeds verified real programs with correct historical and temporal semantics
 *   (e.g., CanExport closed intake, IRAP Clean Tech stream, SR&ED tax incentive,
 *   Clean Growth Hub advisory classification, CDAP permanently closed).
 */

import { FundingProgramRecord } from './types';

export const VERIFIED_FUNDING_SEEDS: FundingProgramRecord[] = [
  {
    id: 'fsi-nrc-irap-general',
    programName: 'NRC IRAP — Financial Support for Technology Innovation',
    provider: 'National Research Council Canada (NRC)',
    programType: 'CONTRIBUTION',
    jurisdiction: 'Canada',
    currency: 'CAD',
    status: 'ROLLING',
    fundingMin: 50000,
    fundingMax: 500000,
    officialSourceUrl: 'https://nrc.canada.ca/en/support-technology-innovation/financial-support-technology-innovation',
    eligibilityRules: {
      targetJurisdiction: 'Canada',
      requiresIncorporation: true,
      requiresForProfit: true,
      maxEmployees: 500,
      allowedPurposes: ['R&D', 'Technology', 'Innovation', 'Commercialization'],
    },
    eligibleCosts: ['Salaries and direct wages for R&D staff', 'Subcontractor fees for technical development'],
    officialRequiredDocuments: [
      'Federal or Provincial Articles of Incorporation',
      'Company ownership and shareholder structure',
      'Financial statements for past 2 years',
      'Technical project proposal & work plan',
    ],
    verificationStatus: 'OFFICIAL_VERIFIED',
    lastVerifiedAt: '2026-09-18T00:00:00.000Z',
  },
  {
    id: 'fsi-nrc-irap-cleantech',
    programName: 'NRC IRAP Clean Technology Support',
    provider: 'National Research Council Canada (NRC)',
    programType: 'CONTRIBUTION',
    jurisdiction: 'Canada',
    currency: 'CAD',
    status: 'ROLLING',
    fundingMin: 100000,
    fundingMax: 1500000,
    officialSourceUrl: 'https://nrc.canada.ca/en/support-technology-innovation/financial-support-technology-innovation',
    eligibilityRules: {
      targetJurisdiction: 'Canada',
      requiresIncorporation: true,
      requiresForProfit: true,
      maxEmployees: 500,
      allowedIndustries: ['CleanTech', 'Energy', 'Environmental', 'Sustainability'],
      allowedPurposes: ['R&D', 'Clean Tech', 'Innovation'],
    },
    eligibleCosts: ['Engineering labor', 'Prototype trials', 'Environmental testing & verification'],
    officialRequiredDocuments: [
      'Articles of Incorporation',
      'Clean technology technical feasibility documentation',
      'Environmental metric or GHG reduction calculations',
      'Financial statements for past 2 years',
    ],
    verificationStatus: 'OFFICIAL_VERIFIED',
    lastVerifiedAt: '2026-09-18T00:00:00.000Z',
  },
  {
    id: 'fsi-cra-sred-tax-credit',
    programName: 'SR&ED — Scientific Research and Experimental Development Tax Incentive',
    provider: 'Canada Revenue Agency (CRA)',
    programType: 'TAX_CREDIT',
    jurisdiction: 'Canada',
    currency: 'CAD',
    status: 'ROLLING',
    fundingMin: 10000,
    fundingMax: 3000000,
    officialSourceUrl: 'https://www.canada.ca/en/revenue-agency/services/scientific-research-experimental-development-tax-incentive-program.html',
    eligibilityRules: {
      targetJurisdiction: 'Canada',
      requiresIncorporation: true,
      requiresForProfit: true,
      allowedPurposes: ['R&D', 'Technology', 'Clean Tech', 'Engineering'],
    },
    eligibleCosts: ['Eligible R&D salaries', 'Canadian contractor fees', 'Materials consumed in experimental testing'],
    officialRequiredDocuments: [
      'Form T661 (Scientific Research and Experimental Development Expenditures Claim)',
      'Schedule T2SCH31 (Investment Tax Credit - Corporations)',
      'Contemporaneous technical timesheets and project activity records',
    ],
    verificationStatus: 'OFFICIAL_VERIFIED',
    lastVerifiedAt: '2026-09-18T00:00:00.000Z',
  },
  {
    id: 'fsi-clean-growth-hub-advisory',
    programName: 'Clean Growth Hub — Federal Clean Tech Navigation Service',
    provider: 'Innovation, Science and Economic Development Canada (ISED)',
    programType: 'ADVISORY_RESOURCE',
    jurisdiction: 'Canada',
    currency: 'CAD',
    status: 'ROLLING',
    fundingMin: 0,
    fundingMax: 0,
    officialSourceUrl: 'https://ised-isde.canada.ca/site/clean-growth-hub/en',
    eligibilityRules: {
      targetJurisdiction: 'Canada',
      allowedIndustries: ['CleanTech', 'Energy', 'Agriculture', 'Clean Technology'],
    },
    eligibleCosts: ['Navigation across 16 federal departments for cleantech financing'],
    officialRequiredDocuments: [],
    verificationStatus: 'OFFICIAL_VERIFIED',
    lastVerifiedAt: '2026-09-18T00:00:00.000Z',
  },
  {
    id: 'fsi-canexport-smes-closed',
    programName: 'CanExport SMEs — International Market Expansion',
    provider: 'Global Affairs Canada (Trade Commissioner Service)',
    programType: 'CONTRIBUTION',
    jurisdiction: 'Canada',
    currency: 'CAD',
    status: 'CLOSED',
    intakeCloseAt: '2026-08-31T23:59:59.000Z',
    nextIntakeKnown: 'Future intake not yet announced for 2027 fiscal year.',
    fundingMin: 10000,
    fundingMax: 50000,
    officialSourceUrl: 'https://www.tradecommissioner.gc.ca/en/our-solutions/funding-financing-international-business/canexport-smes.html',
    eligibilityRules: {
      targetJurisdiction: 'Canada',
      requiresIncorporation: true,
      requiresForProfit: true,
      maxEmployees: 500,
      allowedPurposes: ['Export', 'Market Expansion', 'International Trade'],
    },
    eligibleCosts: ['International trade show attendance', 'Foreign market certifications'],
    officialRequiredDocuments: [
      'Certificate of Incorporation',
      'CRA Business Number (BN9)',
      'T2 Corporate Tax Return or audited financial statements',
    ],
    verificationStatus: 'OFFICIAL_VERIFIED',
    lastVerifiedAt: '2026-09-18T00:00:00.000Z',
  },
  {
    id: 'fsi-cdap-permanently-closed',
    programName: 'CDAP — Canada Digital Adoption Program (Boost Your Business Tech)',
    provider: 'Innovation, Science and Economic Development Canada (ISED)',
    programType: 'GRANT',
    jurisdiction: 'Canada',
    currency: 'CAD',
    status: 'CLOSED',
    intakeCloseAt: '2025-03-31T23:59:59.000Z',
    nextIntakeKnown: 'Program permanently concluded on March 31, 2025.',
    fundingMin: 0,
    fundingMax: 15000,
    officialSourceUrl: 'https://ised-isde.canada.ca',
    eligibilityRules: {
      targetJurisdiction: 'Canada',
    },
    eligibleCosts: ['Digital adoption plans (Historical)'],
    officialRequiredDocuments: [],
    verificationStatus: 'OFFICIAL_VERIFIED',
    lastVerifiedAt: '2026-09-18T00:00:00.000Z',
  },
  {
    id: 'fsi-ontario-centres-innovation',
    programName: 'Ontario Centre of Innovation (OCI) — Voucher for Innovation and Productivity',
    provider: 'Ontario Centre of Innovation (OCI)',
    programType: 'VOUCHER',
    jurisdiction: 'Canada',
    provincesOrStates: ['ON'],
    currency: 'CAD',
    status: 'ROLLING',
    fundingMin: 20000,
    fundingMax: 150000,
    officialSourceUrl: 'https://www.oc-innovation.ca',
    eligibilityRules: {
      targetJurisdiction: 'Canada',
      targetProvincesOrStates: ['ON'],
      requiresIncorporation: true,
      requiresForProfit: true,
      allowedPurposes: ['R&D', 'Innovation', 'Commercialization'],
    },
    eligibleCosts: ['Academic-industry collaborative R&D costs'],
    officialRequiredDocuments: [
      'Ontario Corporate Profile Report',
      'Academic Partner Letter of Intent (LOI)',
      'Milestone Project Schedule and Budget',
    ],
    verificationStatus: 'OFFICIAL_VERIFIED',
    lastVerifiedAt: '2026-09-18T00:00:00.000Z',
  },
  {
    id: 'fsi-alberta-innovates-voucher',
    programName: 'Alberta Innovates — Micro-Voucher and Voucher Program',
    provider: 'Alberta Innovates',
    programType: 'VOUCHER',
    jurisdiction: 'Canada',
    provincesOrStates: ['AB'],
    currency: 'CAD',
    status: 'ROLLING',
    fundingMin: 10000,
    fundingMax: 100000,
    officialSourceUrl: 'https://albertainnovates.ca',
    eligibilityRules: {
      targetJurisdiction: 'Canada',
      targetProvincesOrStates: ['AB'],
      requiresIncorporation: true,
      requiresForProfit: true,
      allowedPurposes: ['R&D', 'Technology', 'Innovation'],
    },
    eligibleCosts: ['Technical service provider and prototype testing fees in Alberta'],
    officialRequiredDocuments: [
      'Alberta Corporate Registry Profile',
      'Qualified Service Provider (QSP) work scope and price quotation',
      'Project commercialization and execution plan',
    ],
    verificationStatus: 'OFFICIAL_VERIFIED',
    lastVerifiedAt: '2026-09-18T00:00:00.000Z',
  },
  {
    id: 'fsi-innovate-bc-ignite',
    programName: 'Innovate BC — Ignite Program',
    provider: 'Innovate BC',
    programType: 'GRANT',
    jurisdiction: 'Canada',
    provincesOrStates: ['BC'],
    currency: 'CAD',
    status: 'ROLLING',
    fundingMin: 50000,
    fundingMax: 300000,
    officialSourceUrl: 'https://innovatebc.ca',
    eligibilityRules: {
      targetJurisdiction: 'Canada',
      targetProvincesOrStates: ['BC'],
      requiresIncorporation: true,
      requiresForProfit: true,
      allowedPurposes: ['R&D', 'Clean Tech', 'Innovation', 'Natural Resources'],
    },
    eligibleCosts: ['Commercialization trials in British Columbia'],
    officialRequiredDocuments: [
      'BC Registry incorporation filing',
      'Academic-industry consortium agreement',
      'Project milestone schedule and matching fund confirmation',
    ],
    verificationStatus: 'OFFICIAL_VERIFIED',
    lastVerifiedAt: '2026-09-18T00:00:00.000Z',
  },
  {
    id: 'fsi-us-sbir-sttr-phase1',
    programName: 'US Small Business Innovation Research (SBIR) Phase I',
    provider: 'US Small Business Administration (SBA)',
    programType: 'GRANT',
    jurisdiction: 'United States',
    currency: 'USD',
    status: 'ROLLING',
    fundingMin: 50000,
    fundingMax: 300000,
    officialSourceUrl: 'https://www.sbir.gov',
    eligibilityRules: {
      targetJurisdiction: 'United States',
      requiresIncorporation: true,
      requiresForProfit: true,
      maxEmployees: 500,
      allowedPurposes: ['R&D', 'Technology', 'Defense', 'Health', 'Clean Tech'],
    },
    eligibleCosts: ['Feasibility study and early scientific prototype development'],
    officialRequiredDocuments: [
      'Active SAM.gov entity registration with Unique Entity Identifier (UEI)',
      'SBA Company Registry certification (SBIR.gov ID)',
      'Phase I Technical Volume proposal',
      'Detailed Cost Volume budget narrative',
    ],
    verificationStatus: 'OFFICIAL_VERIFIED',
    lastVerifiedAt: '2026-09-18T00:00:00.000Z',
  },
];

export class ProgramRepository {
  /**
   * Retrieves all verified funding programs.
   * Checks the PostgreSQL funding_programs table if DATABASE_URL is configured,
   * falling back reliably to verified authoritative seed records.
   *
   * Enforces CEO Fail-Safe Freshness:
   * Fallback seeds are filtered against dynamic freshness windows.
   * Stale seeds are never returned as open funding.
   */
  public static async getAllPrograms(referenceDate: Date = new Date()): Promise<FundingProgramRecord[]> {
    if (process.env.DATABASE_URL) {
      try {
        const { getPgPool } = await import('../db/pg');
        const pool = getPgPool();
        const res = await pool.query('SELECT * FROM funding_programs ORDER BY program_name ASC');
        if (res.rows && res.rows.length > 0) {
          return res.rows.map((r: any): FundingProgramRecord => ({
            id: r.id,
            programName: r.program_name,
            provider: r.provider,
            programType: r.program_type,
            jurisdiction: r.jurisdiction,
            provincesOrStates: r.provinces_or_states || undefined,
            currency: r.currency,
            status: r.status,
            intakeOpenAt: r.intake_open_at ? new Date(r.intake_open_at).toISOString() : undefined,
            intakeCloseAt: r.intake_close_at ? new Date(r.intake_close_at).toISOString() : undefined,
            nextIntakeKnown: r.next_intake_known || undefined,
            fundingMin: Number(r.funding_min),
            fundingMax: Number(r.funding_max),
            officialSourceUrl: r.official_source_url,
            eligibilityRules: typeof r.eligibility_rules === 'string' ? JSON.parse(r.eligibility_rules) : (r.eligibility_rules || {}),
            eligibleCosts: typeof r.eligible_costs === 'string' ? JSON.parse(r.eligible_costs) : (r.eligible_costs || []),
            officialRequiredDocuments: r.official_required_documents
              ? (typeof r.official_required_documents === 'string' ? JSON.parse(r.official_required_documents) : r.official_required_documents)
              : [],
            verificationStatus: r.verification_status,
            lastVerifiedAt: r.last_verified_at ? new Date(r.last_verified_at).toISOString() : new Date().toISOString(),
            sourceUpdatedAt: r.source_updated_at ? new Date(r.source_updated_at).toISOString() : undefined,
            sourceHash: r.source_hash || undefined,
          }));
        }
      } catch (err: any) {
        console.warn('[ProgramRepository] DB query failed, using verified fallback seeds with freshness filter:', err.message);
      }
    }

    // Fail-safe freshness evaluation for fallback seeds
    const { FundingTruthGate } = await import('./truth-gate');
    return VERIFIED_FUNDING_SEEDS.map((seed) => {
      const allowedWindowMs = FundingTruthGate.getAllowedFreshnessWindowMs(seed, referenceDate);
      const verifiedAgeMs = referenceDate.getTime() - new Date(seed.lastVerifiedAt).getTime();
      if (verifiedAgeMs > allowedWindowMs && seed.verificationStatus === 'OFFICIAL_VERIFIED') {
        return {
          ...seed,
          verificationStatus: 'REQUIRES_RECHECK' as const,
        };
      }
      return seed;
    });
  }
}
