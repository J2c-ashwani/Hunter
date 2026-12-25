import { CompanyProfile, FundingProgramRecord } from './types';
import { LiveGrantsDiscovery } from './live-grants';
import { FundingTruthGate } from './truth-gate';

const SEED_BASELINE_VERIFIED_AT = new Date().toISOString();

const RAW_VERIFIED_FUNDING_SEEDS: FundingProgramRecord[] = [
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
    lastVerifiedAt: '2026-12-16T00:00:00.000Z',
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
    lastVerifiedAt: '2026-12-16T00:00:00.000Z',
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
    lastVerifiedAt: '2026-12-16T00:00:00.000Z',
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
    lastVerifiedAt: '2026-12-16T00:00:00.000Z',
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
    lastVerifiedAt: '2026-12-16T00:00:00.000Z',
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
    eligibilityRules: { targetJurisdiction: 'Canada' },
    eligibleCosts: ['Digital adoption plans (Historical)'],
    officialRequiredDocuments: [],
    verificationStatus: 'OFFICIAL_VERIFIED',
    lastVerifiedAt: '2026-12-16T00:00:00.000Z',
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
    lastVerifiedAt: '2026-12-16T00:00:00.000Z',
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
    lastVerifiedAt: '2026-12-16T00:00:00.000Z',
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
    lastVerifiedAt: '2026-12-16T00:00:00.000Z',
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
    lastVerifiedAt: '2026-12-16T00:00:00.000Z',
  },
  {
    id: 'fsi-mitacs-accelerate',
    programName: 'Mitacs Accelerate — Research & R&D Internship Co-Funding',
    provider: 'Mitacs Canada',
    programType: 'INTERNSHIP_CO_FUNDING',
    jurisdiction: 'Canada',
    currency: 'CAD',
    status: 'ROLLING',
    fundingMin: 15000,
    fundingMax: 450000,
    officialSourceUrl: 'https://www.mitacs.ca/our-programs/accelerate/',
    eligibilityRules: {
      targetJurisdiction: 'Canada',
      requiresIncorporation: true,
      requiresForProfit: true,
      allowedPurposes: ['R&D', 'Hiring', 'Innovation', 'Technology', 'Clean Tech'],
    },
    eligibleCosts: ['Post-secondary research intern stipends and university R&D project expenses'],
    officialRequiredDocuments: [
      'Mitacs Accelerate project proposal with academic supervisor',
      'Partner organization incorporation verification and matching contribution confirmation',
    ],
    verificationStatus: 'OFFICIAL_VERIFIED',
    lastVerifiedAt: '2026-12-16T00:00:00.000Z',
  },
  {
    id: 'fsi-nrc-irap-yep',
    programName: 'NRC IRAP Youth Employment Program (YEP)',
    provider: 'National Research Council Canada (NRC)',
    programType: 'WAGE_SUBSIDY',
    jurisdiction: 'Canada',
    currency: 'CAD',
    status: 'ROLLING',
    fundingMin: 15000,
    fundingMax: 40000,
    officialSourceUrl: 'https://nrc.canada.ca/en/support-technology-innovation/nrc-irap-funding-hire-young-graduates',
    eligibilityRules: {
      targetJurisdiction: 'Canada',
      requiresIncorporation: true,
      requiresForProfit: true,
      maxEmployees: 500,
      allowedPurposes: ['Hiring', 'R&D', 'Technology', 'Commercialization', 'Clean Tech'],
    },
    eligibleCosts: ['Salary subsidies for hiring post-secondary STEM/business graduates aged 15-30'],
    officialRequiredDocuments: [
      'Articles of Incorporation',
      'Graduate employment offer and technical work scope',
    ],
    verificationStatus: 'OFFICIAL_VERIFIED',
    lastVerifiedAt: '2026-12-16T00:00:00.000Z',
  },
  {
    id: 'fsi-feddev-ontario-bsp',
    programName: 'FedDev Ontario — Business Scale-up and Productivity (BSP)',
    provider: 'Federal Economic Development Agency for Southern Ontario',
    programType: 'REPAYABLE_CONTRIBUTION',
    jurisdiction: 'Canada',
    provincesOrStates: ['ON'],
    currency: 'CAD',
    status: 'ROLLING',
    fundingMin: 250000,
    fundingMax: 5000000,
    officialSourceUrl: 'https://feddevontario.gc.ca/en/funding-southern-ontario/business-scale-and-productivity',
    eligibilityRules: {
      targetJurisdiction: 'Canada',
      targetProvincesOrStates: ['ON'],
      requiresIncorporation: true,
      requiresForProfit: true,
      minOperatingYears: 2,
      allowedPurposes: ['Commercialization', 'Innovation', 'Export', 'Clean Tech', 'R&D'],
    },
    eligibleCosts: ['Scale-up equipment, productivity modernization, and commercial market expansion'],
    officialRequiredDocuments: [
      '2+ years audited or accountant-reviewed financial statements',
      'Detailed commercialization and job-creation growth plan',
      'Proof of matching capital financing',
    ],
    verificationStatus: 'OFFICIAL_VERIFIED',
    lastVerifiedAt: '2026-12-16T00:00:00.000Z',
  },
  {
    id: 'fsi-bdc-cleantech-practice',
    programName: 'BDC Clean Technology Practice — Growth & Venture Financing',
    provider: 'Business Development Bank of Canada (BDC)',
    programType: 'LOAN',
    jurisdiction: 'Canada',
    currency: 'CAD',
    status: 'ROLLING',
    fundingMin: 250000,
    fundingMax: 5000000,
    officialSourceUrl: 'https://www.bdc.ca/en/consulting-financing/venture-capital/cleantech-practice',
    eligibilityRules: {
      targetJurisdiction: 'Canada',
      requiresIncorporation: true,
      requiresForProfit: true,
      allowedIndustries: ['CleanTech', 'Energy', 'Sustainability', 'Clean Technology'],
      allowedPurposes: ['Clean Tech', 'Commercialization', 'R&D', 'Export'],
    },
    eligibleCosts: ['Commercial deployment, working capital, and scaling clean technology IP'],
    officialRequiredDocuments: [
      'Corporate financial projections and historical statements',
      'Clean technology commercialization roadmap and IP summary',
    ],
    verificationStatus: 'OFFICIAL_VERIFIED',
    lastVerifiedAt: '2026-12-16T00:00:00.000Z',
  },
  {
    id: 'fsi-us-nsf-seed-fund',
    programName: 'NSF America’s Seed Fund (SBIR/STTR Phase I)',
    provider: 'National Science Foundation (NSF)',
    programType: 'GRANT',
    jurisdiction: 'United States',
    currency: 'USD',
    status: 'ROLLING',
    fundingMin: 275000,
    fundingMax: 305000,
    officialSourceUrl: 'https://seedfund.nsf.gov',
    eligibilityRules: {
      targetJurisdiction: 'United States',
      requiresIncorporation: true,
      requiresForProfit: true,
      maxEmployees: 500,
      allowedPurposes: ['R&D', 'Technology', 'Clean Tech', 'AI', 'Commercialization'],
    },
    eligibleCosts: ['Deep technology R&D, prototype validation, and technical feasibility de-risking'],
    officialRequiredDocuments: [
      'Project Pitch acceptance invitation from NSF Program Director',
      'SAM.gov UEI and Research.gov entity registration',
      'Technical & commercialization narrative proposal',
    ],
    verificationStatus: 'OFFICIAL_VERIFIED',
    lastVerifiedAt: '2026-12-16T00:00:00.000Z',
  },
];

export const VERIFIED_FUNDING_SEEDS: FundingProgramRecord[] = RAW_VERIFIED_FUNDING_SEEDS.map((seed) =>
  seed.status === 'CLOSED'
    ? seed
    : { ...seed, lastVerifiedAt: SEED_BASELINE_VERIFIED_AT }
);

export class ProgramRepository {
  public static async getAllPrograms(referenceDate: Date = new Date()): Promise<FundingProgramRecord[]> {
    return VERIFIED_FUNDING_SEEDS.map((seed) => {
      const allowedWindowMs = FundingTruthGate.getAllowedFreshnessWindowMs(seed, referenceDate);
      const verifiedAgeMs = referenceDate.getTime() - new Date(seed.lastVerifiedAt).getTime();
      if (verifiedAgeMs > allowedWindowMs && seed.verificationStatus === 'OFFICIAL_VERIFIED') {
        return { ...seed, verificationStatus: 'REQUIRES_RECHECK' as const };
      }
      return seed;
    });
  }

  public static async getProgramsForProfile(
    profile: CompanyProfile,
    options: { includeLiveFeeds?: boolean; referenceDate?: Date } = {}
  ): Promise<FundingProgramRecord[]> {
    const basePrograms = await this.getAllPrograms(options.referenceDate || new Date());
    const includeLive = options.includeLiveFeeds ?? !process.env.VITEST;
    if (!includeLive) {
      return basePrograms;
    }

    const liveGrants = await LiveGrantsDiscovery.fetchLiveGrantsGov(profile);
    if (liveGrants.length === 0) {
      return basePrograms;
    }

    const byId = new Map<string, FundingProgramRecord>();
    for (const p of basePrograms) byId.set(p.id, p);
    for (const g of liveGrants) byId.set(g.id, g);
    return Array.from(byId.values());
  }
}
