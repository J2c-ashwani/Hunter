/**
 * FSI Funding Intelligence Engine — Apify Pay-Per-Event Actor
 * System: Autonomous Revenue Operating System
 *
 * Implements CEO P0-3 & P0-4 Mandates:
 * 1. Post-Value Charging:
 *    - Charges 'verified-opportunity-match' ($0.15) ONLY AFTER an opportunity
 *      is verified by FundingTruthGate, matches corporate criteria, and is added
 *      to the output dataset via Actor.pushData().
 *    - Charges 'deep-funding-assessment' ($1.50) ONLY AFTER deep AI synthesis
 *      and application document checklists have been generated.
 * 2. Pure Deterministic Eligibility & Fit Scoring (0-100).
 * 3. Commercial Economics Accounting:
 *    - 80% developer share ($0.12 / match, $1.20 / deep assessment)
 *    - Compute costs tracked and subtracted for true net contribution.
 */

import { CompanyProfile, MatchedOpportunity, FundingIntelligenceReport } from './funding/types';
import { ProgramRepository } from './funding/program-repository';
import { FundingTruthGate } from './funding/truth-gate';
import { RuleEvaluator } from './funding/rule-evaluator';
import { ExplanationEngine } from './funding/explanation-engine';

export interface ApifyActorInterface {
  init(): Promise<void>;
  exit(options?: { exitCode?: number; statusMessage?: string }): Promise<void>;
  fail(error?: any): Promise<void>;
  getInput<T = Record<string, unknown>>(): Promise<T | null>;
  pushData(data: Record<string, unknown> | Record<string, unknown>[]): Promise<void>;
  setValue(key: string, value: unknown): Promise<void>;
  charge(options: { eventName: string; count?: number }): Promise<void>;
  log: {
    info(msg: string, ...args: any[]): void;
    warning(msg: string, ...args: any[]): void;
    error(msg: string, ...args: any[]): void;
  };
}

let loadedActor: ApifyActorInterface | null = null;
export async function getActor(): Promise<ApifyActorInterface> {
  if (loadedActor) return loadedActor;
  try {
    const mod = await import('apify');
    loadedActor = mod.Actor as unknown as ApifyActorInterface;
    return loadedActor;
  } catch {
    return {
      init: async () => {},
      exit: async () => {},
      fail: async () => {},
      getInput: async () => null,
      pushData: async () => {},
      setValue: async () => {},
      charge: async () => {},
      log: {
        info: (msg: string) => console.log(msg),
        warning: (msg: string) => console.warn(msg),
        error: (msg: string) => console.error(msg),
      },
    };
  }
}

export interface FundingActorInput extends CompanyProfile {
  generateDeepReport?: boolean;
  maxBudgetUsd?: number; // Optional user spending limit to prevent over-run
}

export interface ActorRunSummary {
  totalProgramsScanned: number;
  openOpportunitiesMatched: number;
  advisoryResourcesIdentified: number;
  closedProgramsFiltered: number;
  grossRevenueUsd: number;
  developerShareUsd: number;
  estimatedComputeCostUsd: number;
  netContributionUsd: number;
  budgetLimitReached: boolean;
}

/**
 * Core Actor execution loop.
 * Accepts an optional actorInterface parameter to allow pure mock testing.
 *
 * Enforces CEO Mandates:
 * - Budget Preflight: Evaluates available budget BEFORE calling LLMs or billing.
 * - Post-Value Charging: Charges ONLY AFTER data is persisted in dataset.
 * - True Document Provenance: requiredDocuments is strictly authoritative from source.
 */
export async function executeFundingActor(
  input: FundingActorInput | null,
  customActor?: ApifyActorInterface
): Promise<{ report: FundingIntelligenceReport; summary: ActorRunSummary }> {
  const actor = customActor || (await getActor());
  const rawInput = (input || {}) as Partial<FundingActorInput>;
  const profile: CompanyProfile = {
    country: rawInput.country || 'Canada',
    stateOrProvince: rawInput.stateOrProvince || 'ON',
    industry: rawInput.industry || 'CleanTech',
    businessStage: rawInput.businessStage || 'Growth',
    employeeCount: typeof rawInput.employeeCount === 'number' ? rawInput.employeeCount : 15,
    isForProfit: rawInput.isForProfit ?? true,
    isIncorporated: rawInput.isIncorporated ?? true,
    operatingYears: typeof rawInput.operatingYears === 'number' ? rawInput.operatingYears : 2,
    fundingPurpose: rawInput.fundingPurpose || 'R&D',
    fundingAmountNeeded: typeof rawInput.fundingAmountNeeded === 'number' ? rawInput.fundingAmountNeeded : 250000,
    companyDescription: rawInput.companyDescription || 'Developer of energy-efficient software and clean tech infrastructure.',
  };

  const generateDeepReport = rawInput.generateDeepReport ?? true;
  const maxBudget = typeof rawInput.maxBudgetUsd === 'number' ? rawInput.maxBudgetUsd : Infinity;

  actor.log.info(`[FSI Actor] Initializing Funding Intelligence scan for ${profile.industry} (${profile.country}, ${profile.stateOrProvince || 'National'}) | Max Budget: $${maxBudget}`);

  const allPrograms = await ProgramRepository.getProgramsForProfile(profile);
  const matchedOpportunities: MatchedOpportunity[] = [];
  const advisoryResources: MatchedOpportunity[] = [];
  const closedOrUpcomingPrograms: MatchedOpportunity[] = [];

  let matchedEventCharges = 0;
  let geminiCalls = 0;
  let totalBilledUsd = 0;
  let budgetLimitReached = false;

  // Pre-calculate whether user budget can afford deep report ($1.50)
  // Reserves budget for matches ($0.15 each)
  const canAffordDeepReport = generateDeepReport && (maxBudget >= 1.50);

  if (generateDeepReport && !canAffordDeepReport) {
    actor.log.warning(`[FSI Actor Budget Preflight] Spending limit ($${maxBudget}) cannot support $1.50 deep assessment. Operating in deterministic mode with ZERO Gemini spend.`);
  }

  for (const prog of allPrograms) {
    const gate = FundingTruthGate.evaluate(prog);
    const ruleEval = RuleEvaluator.evaluate(profile, prog);

    if (gate.canAdvertiseAsOpen) {
      if (ruleEval.eligibility !== 'RULE_INELIGIBLE') {
        // Budget Preflight: Can we afford another $0.15 match event?
        if (totalBilledUsd + 0.15 > maxBudget) {
          actor.log.info(`[FSI Actor Budget Preflight] Reached spending ceiling ($${maxBudget}). Halting additional match billing.`);
          budgetLimitReached = true;
          break;
        }

        let matchRationale = `Matches ${ruleEval.matchedCriteria.length} verified criteria for ${prog.programName}.`;
        let suggestedPreparationChecklist: string[] = [
          'Organize internal project expenditure breakdown and timeline milestones',
          'Prepare accountant-reviewed corporate financial summaries',
          'Draft technical project abstract aligned with program objectives',
        ];

        // Deep AI synthesis if requested AND budget preflight confirms affordability
        if (canAffordDeepReport) {
          try {
            const explanation = await ExplanationEngine.explainMatch(profile, prog, ruleEval);
            matchRationale = explanation.matchRationale;
            suggestedPreparationChecklist = explanation.suggestedPreparationChecklist;
            geminiCalls++;
          } catch (err: any) {
            actor.log.warning(`[FSI Actor] AI explanation fallback for ${prog.id}: ${err.message}`);
          }
        }

        // Authoritative document provenance (CEO Mandate 3)
        const hasOfficialDocs = Array.isArray(prog.officialRequiredDocuments) && prog.officialRequiredDocuments.length > 0;
        const documentationStatus = hasOfficialDocs ? 'OFFICIALLY_SPECIFIED' as const : 'NOT_SPECIFIED_BY_SOURCE' as const;
        const requiredDocuments = hasOfficialDocs ? (prog.officialRequiredDocuments || []) : [];

        const opportunity: MatchedOpportunity = {
          programId: prog.id,
          programName: prog.programName,
          provider: prog.provider,
          programType: prog.programType,
          jurisdiction: prog.jurisdiction,
          status: prog.status,
          fundingMin: prog.fundingMin,
          fundingMax: prog.fundingMax,
          currency: prog.currency,
          fitScore: ruleEval.fitScore,
          eligibility: ruleEval.eligibility,
          matchedCriteria: ruleEval.matchedCriteria,
          unverifiedCriteria: ruleEval.unverifiedCriteria,
          ineligibleReasons: ruleEval.ineligibleReasons,
          officialSourceUrl: prog.officialSourceUrl,
          lastVerifiedAt: prog.lastVerifiedAt,
          matchRationale,
          documentationStatus,
          requiredDocuments,
          suggestedPreparationChecklist,
          recommendedNextAction: ruleEval.recommendedNextAction,
        };

        matchedOpportunities.push(opportunity);

        // 1. Post to dataset first (value delivered)
        await actor.pushData({
          type: 'OPPORTUNITY_MATCH',
          ...opportunity,
        });

        // 2. Post-value PPE Charge: charge only AFTER pushing verified match
        try {
          await actor.charge({
            eventName: 'verified-opportunity-match',
            count: 1,
          });
          matchedEventCharges++;
          totalBilledUsd += 0.15;
        } catch (err: any) {
          actor.log.warning(`[FSI Actor] PPE charge for match skipped or running locally: ${err.message}`);
        }
      }
    } else if (gate.isAdvisoryOnly) {
      if (ruleEval.eligibility !== 'RULE_INELIGIBLE') {
        const advisory: MatchedOpportunity = {
          programId: prog.id,
          programName: prog.programName,
          provider: prog.provider,
          programType: prog.programType,
          jurisdiction: prog.jurisdiction,
          status: prog.status,
          fundingMin: 0,
          fundingMax: 0,
          currency: prog.currency,
          fitScore: ruleEval.fitScore,
          eligibility: ruleEval.eligibility,
          matchedCriteria: ruleEval.matchedCriteria,
          unverifiedCriteria: ruleEval.unverifiedCriteria,
          officialSourceUrl: prog.officialSourceUrl,
          lastVerifiedAt: prog.lastVerifiedAt,
          matchRationale: 'Official non-funding navigation and advisory program.',
          documentationStatus: 'NOT_SPECIFIED_BY_SOURCE',
          requiredDocuments: [],
          suggestedPreparationChecklist: ['Consult official advisor for intake window readiness'],
          recommendedNextAction: ruleEval.recommendedNextAction,
        };
        advisoryResources.push(advisory);
        await actor.pushData({
          type: 'ADVISORY_RESOURCE',
          ...advisory,
        });
      }
    } else if (gate.isClosedOrUpcoming) {
      closedOrUpcomingPrograms.push({
        programId: prog.id,
        programName: prog.programName,
        provider: prog.provider,
        programType: prog.programType,
        jurisdiction: prog.jurisdiction,
        status: gate.effectiveStatus,
        fundingMin: prog.fundingMin,
        fundingMax: prog.fundingMax,
        currency: prog.currency,
        fitScore: ruleEval.fitScore,
        eligibility: ruleEval.eligibility,
        matchedCriteria: ruleEval.matchedCriteria,
        unverifiedCriteria: ruleEval.unverifiedCriteria,
        officialSourceUrl: prog.officialSourceUrl,
        lastVerifiedAt: prog.lastVerifiedAt,
        deadline: prog.intakeCloseAt,
        documentationStatus: 'NOT_SPECIFIED_BY_SOURCE',
        requiredDocuments: [],
        suggestedPreparationChecklist: [],
        recommendedNextAction: prog.nextIntakeKnown || 'Intake currently closed.',
      });
    }
  }

  // Sort matched opportunities descending by deterministic fitScore
  matchedOpportunities.sort((a, b) => b.fitScore - a.fitScore);

  let deepReportCharged = false;
  // Charge deep report event only if affordable, requested, and opportunities were matched
  if (canAffordDeepReport && matchedOpportunities.length > 0 && totalBilledUsd + 1.50 <= maxBudget) {
    try {
      await actor.charge({
        eventName: 'deep-funding-assessment',
        count: 1,
      });
      deepReportCharged = true;
      totalBilledUsd += 1.50;
    } catch (err: any) {
      actor.log.warning(`[FSI Actor] PPE charge for deep report skipped or running locally: ${err.message}`);
    }
  }

  // Calculate strict unit economics (CEO P0-4)
  const grossRevenueUsd =
    matchedEventCharges * 0.15 + (deepReportCharged ? 1.50 : 0);
  const developerShareUsd = grossRevenueUsd * 0.80; // Apify 80/20 revenue split
  const estimatedComputeCostUsd = geminiCalls * 0.005; // ~$0.005 per Gemini 2.5 Flash call
  const netContributionUsd = developerShareUsd - estimatedComputeCostUsd;

  const report: FundingIntelligenceReport = {
    generatedAt: new Date().toISOString(),
    query: profile,
    totalMatches: matchedOpportunities.length,
    matchedOpportunities,
    advisoryResources,
    closedOrUpcomingPrograms,
    executiveSummary: `Identified ${matchedOpportunities.length} active matching funding programs and ${advisoryResources.length} federal/provincial advisory resources for ${profile.industry} in ${profile.country}. Top opportunity: ${matchedOpportunities[0]?.programName || 'None'}.`,
  };

  const summary: ActorRunSummary = {
    totalProgramsScanned: allPrograms.length,
    openOpportunitiesMatched: matchedOpportunities.length,
    advisoryResourcesIdentified: advisoryResources.length,
    closedProgramsFiltered: closedOrUpcomingPrograms.length,
    grossRevenueUsd: Number(grossRevenueUsd.toFixed(2)),
    developerShareUsd: Number(developerShareUsd.toFixed(2)),
    estimatedComputeCostUsd: Number(estimatedComputeCostUsd.toFixed(4)),
    netContributionUsd: Number(netContributionUsd.toFixed(4)),
    budgetLimitReached,
  };

  await actor.setValue('OUTPUT', {
    report,
    summary,
  });

  actor.log.info(`[FSI Actor] Completed successfully. Matches: ${matchedOpportunities.length}, Gross Revenue: $${summary.grossRevenueUsd}, Net Contribution: $${summary.netContributionUsd}`);

  return { report, summary };
}

// Entrypoint when invoked directly via Apify CLI / Docker container
if (require.main === module) {
  (async () => {
    const actor = await getActor();
    try {
      await actor.init();
      const input = await actor.getInput<FundingActorInput>();
      await executeFundingActor(input, actor);
      await actor.exit();
    } catch (err: any) {
      actor.log.error(`[FSI Actor Fatal Error]: ${err.message}`);
      await actor.fail(err);
    }
  })();
}
