/**
 * FSI Funding Intelligence API Route
 * Endpoint: POST /api/funding/intelligence
 * System: Autonomous Revenue Operating System
 *
 * Implements CEO P0-5 Mandates:
 * 1. Anonymous / Free Tier: Max 3 deterministic matches, ZERO Gemini spend.
 * 2. Authenticated / Enterprise Tier (x-api-key): Full opportunity matching with AI synthesis.
 * 3. Strict Truth Gate enforcement (no closed/stale programs advertised as open).
 * 4. Deterministic fit scoring (0-100) and rule evaluation.
 */

import { NextRequest, NextResponse } from 'next/server';
import crypto from 'crypto';
import { CompanyProfile, MatchedOpportunity, FundingIntelligenceReport } from '@/lib/funding/types';
import { ProgramRepository } from '@/lib/funding/program-repository';
import { FundingTruthGate } from '@/lib/funding/truth-gate';
import { RuleEvaluator } from '@/lib/funding/rule-evaluator';
import { ExplanationEngine } from '@/lib/funding/explanation-engine';
import { getCanonicalBaseUrl } from '@/lib/config/canonical-url';

// Simple in-memory rate limiter for anonymous callers: 15 calls / hour / IP
interface RateLimitRecord {
  count: number;
  resetAt: number;
}
const rateLimitMap = new Map<string, RateLimitRecord>();

function checkRateLimit(ip: string): { allowed: boolean; remaining: number; resetInSec: number } {
  const now = Date.now();
  const windowMs = 60 * 60 * 1000;
  const maxRequests = 15;

  let record = rateLimitMap.get(ip);
  if (!record || now > record.resetAt) {
    record = { count: 1, resetAt: now + windowMs };
    rateLimitMap.set(ip, record);
    return { allowed: true, remaining: maxRequests - 1, resetInSec: Math.ceil(windowMs / 1000) };
  }

  if (record.count >= maxRequests) {
    return { allowed: false, remaining: 0, resetInSec: Math.ceil((record.resetAt - now) / 1000) };
  }

  record.count += 1;
  return { allowed: true, remaining: maxRequests - record.count, resetInSec: Math.ceil((record.resetAt - now) / 1000) };
}

function isAuthenticated(req: NextRequest): boolean {
  const apiKey = req.headers.get('x-api-key');
  const authHeader = req.headers.get('authorization');
  const validKeys = [
    process.env.FSI_API_KEY,
    process.env.ADMIN_API_KEY,
    process.env.HUNTER_SECRET,
  ].filter(Boolean) as string[];

  if (apiKey && validKeys.includes(apiKey)) {
    return true;
  }

  if (authHeader && authHeader.startsWith('Bearer ')) {
    const token = authHeader.slice(7).trim();
    if (validKeys.includes(token)) {
      return true;
    }
  }

  return false;
}

export async function GET(req: NextRequest) {
  const origin = getCanonicalBaseUrl();
  return NextResponse.json({
    service: 'FSI Funding Intelligence Engine',
    version: '1.0.0',
    description: 'Deterministic and AI-powered intelligence engine for North American public grants, tax incentives, and contributions.',
    documentation: `${origin}/llms.txt`,
    endpoints: {
      discovery: `${origin}/api/funding/intelligence`,
      apifyActor: 'https://apify.com/store/fsi-funding-intelligence',
      prAuditGateway: `${origin}/api/paid/pr-audit`,
    },
    tiers: {
      anonymous: {
        maxResults: 3,
        llmSynthesis: false,
        rateLimit: '15 requests / hour',
        cost: 'Free',
      },
      authenticated: {
        maxResults: 'Unlimited',
        llmSynthesis: true,
        authRequired: 'Header x-api-key or Bearer token',
      },
    },
    samplePayload: {
      country: 'Canada',
      stateOrProvince: 'ON',
      industry: 'CleanTech',
      businessStage: 'Growth',
      employeeCount: 25,
      isForProfit: true,
      isIncorporated: true,
      operatingYears: 3,
      fundingPurpose: 'R&D',
      fundingAmountNeeded: 250000,
      companyDescription: 'Developing next-generation AI energy optimization microcontrollers.',
    },
  });
}

export async function POST(req: NextRequest) {
  const origin = getCanonicalBaseUrl();
  const clientIp = req.headers.get('x-forwarded-for')?.split(',')[0].trim() || 'unknown-client';
  const authenticated = isAuthenticated(req);

  // Rate limit anonymous users
  if (!authenticated) {
    const rl = checkRateLimit(clientIp);
    if (!rl.allowed) {
      return NextResponse.json(
        {
          error: 'Rate limit exceeded for free tier. Please provide an x-api-key or retry later.',
          resetInSeconds: rl.resetInSec,
        },
        {
          status: 429,
          headers: {
            'Retry-After': String(rl.resetInSec),
          },
        }
      );
    }
  }

  let body: any;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json(
      { error: 'Invalid JSON body. Please provide a companyProfile object.' },
      { status: 400 }
    );
  }

  const profile: CompanyProfile = body.companyProfile || body;

  if (!profile || !profile.country || !profile.industry || !profile.fundingPurpose) {
    return NextResponse.json(
      {
        error: 'Missing required companyProfile fields: country, industry, and fundingPurpose are mandatory.',
      },
      { status: 400 }
    );
  }

  // Retrieve verified program repository + live official government feeds
  const allPrograms = await ProgramRepository.getProgramsForProfile(profile);
  const matchedOpportunities: MatchedOpportunity[] = [];
  const advisoryResources: MatchedOpportunity[] = [];
  const closedOrUpcomingPrograms: MatchedOpportunity[] = [];

  let geminiSpendCount = 0;

  for (const prog of allPrograms) {
    const gate = FundingTruthGate.evaluate(prog);
    const ruleEval = RuleEvaluator.evaluate(profile, prog);

    if (gate.canAdvertiseAsOpen) {
      if (ruleEval.eligibility !== 'RULE_INELIGIBLE') {
        let matchRationale = `Matches ${ruleEval.matchedCriteria.length} verified criteria for ${prog.programName}.`;
        let suggestedPreparationChecklist: string[] = [
          'Organize internal project expenditure breakdown and timeline milestones',
          'Prepare accountant-reviewed corporate financial summaries',
          'Draft technical project abstract aligned with program objectives',
        ];

        // Only invoke Gemini for authenticated/paid tier
        if (authenticated && geminiSpendCount < 5) {
          try {
            const explanation = await ExplanationEngine.explainMatch(profile, prog, ruleEval);
            matchRationale = explanation.matchRationale;
            suggestedPreparationChecklist = explanation.suggestedPreparationChecklist;
            geminiSpendCount++;
          } catch {
            // Keep deterministic fallback
          }
        }

        const hasOfficialDocs = Array.isArray(prog.officialRequiredDocuments) && prog.officialRequiredDocuments.length > 0;
        const documentationStatus = hasOfficialDocs ? 'OFFICIALLY_SPECIFIED' as const : 'NOT_SPECIFIED_BY_SOURCE' as const;
        const requiredDocuments = hasOfficialDocs ? (prog.officialRequiredDocuments || []) : [];

        matchedOpportunities.push({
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
        });
      }
    } else if (gate.isAdvisoryOnly) {
      if (ruleEval.eligibility !== 'RULE_INELIGIBLE') {
        advisoryResources.push({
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
          matchRationale: 'Official non-funding government navigation and advisory resource.',
          documentationStatus: 'NOT_SPECIFIED_BY_SOURCE',
          requiredDocuments: [],
          suggestedPreparationChecklist: ['Consult official advisor for intake window readiness'],
          recommendedNextAction: ruleEval.recommendedNextAction,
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
        recommendedNextAction: prog.nextIntakeKnown
          ? `Intake currently closed. Next known status: ${prog.nextIntakeKnown}`
          : 'Intake is closed. Monitor official portal for new window announcements.',
      });
    }
  }

  // Sort matched opportunities descending by deterministic fitScore
  matchedOpportunities.sort((a, b) => b.fitScore - a.fitScore);

  // Apply Anonymous Tier Limit
  let returnedMatches = matchedOpportunities;
  let tierNotice: string | undefined;

  if (!authenticated) {
    if (matchedOpportunities.length > 3) {
      returnedMatches = matchedOpportunities.slice(0, 3);
      tierNotice = `Showing top 3 of ${matchedOpportunities.length} matches in free tier. Authenticate with x-api-key or run our Apify Actor for the complete dataset and AI synthesis report.`;
    }
  }

  const report: FundingIntelligenceReport = {
    generatedAt: new Date().toISOString(),
    query: profile,
    totalMatches: matchedOpportunities.length,
    matchedOpportunities: returnedMatches,
    advisoryResources: authenticated ? advisoryResources : advisoryResources.slice(0, 2),
    closedOrUpcomingPrograms: authenticated ? closedOrUpcomingPrograms : [],
    executiveSummary: authenticated
      ? `Found ${matchedOpportunities.length} active matching opportunities and ${advisoryResources.length} advisory pathways for ${profile.industry} (${profile.country}). Top match: ${matchedOpportunities[0]?.programName || 'None'}.`
      : undefined,
  };

  // Optional DB telemetry (asynchronous, non-blocking)
  if (process.env.DATABASE_URL) {
    (async () => {
      try {
        const { getPgPool } = await import('@/lib/db/pg');
        const pool = getPgPool();
        const queryId = `fiq-${crypto.randomUUID().slice(0, 8)}`;
        const ipHash = crypto.createHash('sha256').update(clientIp).digest('hex').slice(0, 16);
        await pool.query(`
          INSERT INTO funding_intelligence_queries (
            id, client_type, company_profile, matches_count, gemini_called, cost_usd, revenue_usd, ip_hash
          ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
        `, [
          queryId,
          authenticated ? 'AUTHENTICATED' : 'ANONYMOUS',
          JSON.stringify(profile),
          returnedMatches.length,
          geminiSpendCount > 0,
          geminiSpendCount * 0.005,
          0,
          ipHash,
        ]);
      } catch (err: any) {
        console.warn('[FundingIntelligence API] Telemetry insert failed:', err.message);
      }
    })().catch(() => {});
  }

  return NextResponse.json(
    {
      success: true,
      tier: authenticated ? 'AUTHENTICATED_ENTERPRISE' : 'ANONYMOUS_FREE',
      geminiCalled: geminiSpendCount > 0,
      tierNotice,
      report,
    },
    {
      status: 200,
      headers: {
        'X-FSI-Tier': authenticated ? 'ENTERPRISE' : 'FREE',
        'X-FSI-Matches': String(matchedOpportunities.length),
        'X-Discovery': `${origin}/api/funding/intelligence`,
      },
    }
  );
}
