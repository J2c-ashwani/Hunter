/**
 * Superteam Listing Contract Parser
 * System: Autonomous Zero-Cash Internet Opportunity Hunter & Cash Capture Agent
 *
 * Extracts structured deliverable contracts from Superteam listing details:
 * - Identifies primary deliverable type (NEW_PROJECT, EXISTING_REPO_CHANGE, RESEARCH, HOSTED_TOOL, ASSETS)
 * - Detects mandatory deliverables (README, repo, tests, hosted link)
 * - Identifies eligibility questions requiring answers
 * - Flags unexecutable tasks (physical attendance, video/phone interview, human KYC)
 */

import { SuperteamListingDetail } from './superteam-client';

export type SuperteamDeliverableType =
  | 'NEW_PROJECT'
  | 'EXISTING_REPO_CHANGE'
  | 'RESEARCH_REPORT'
  | 'HOSTED_TOOL'
  | 'ASSETS_DESIGN'
  | 'UNSUPPORTED_HUMAN_TASK';

export interface ParsedSuperteamContract {
  slug: string;
  deliverableType: SuperteamDeliverableType;
  requiresRepository: boolean;
  requiresHostedTool: boolean;
  requiresReadme: boolean;
  requiresTests: boolean;
  requiresResearchDoc: boolean;
  mandatoryDeliverables: string[];
  eligibilityQuestions: Array<{ question: string; required?: boolean }>;
  isAutonomousExecutable: boolean;
  rejectionReason?: string;
}

export class SuperteamContractParser {
  private static readonly HUMAN_TASK_SIGNALS = [
    'film yourself',
    'record a video',
    'facecam',
    'voice recording',
    'podcast host',
    'irl attendance',
    'meet in person',
    'physical delivery',
    'wear a t-shirt',
    'print merch',
    'booth attendant',
  ];

  public static parseContract(detail: SuperteamListingDetail): ParsedSuperteamContract {
    const title = (detail.title || '').toLowerCase();
    const desc = (detail.description || '').toLowerCase();
    const fullText = `${title} ${desc}`;

    // 1. Human-Only Physical / Video Task Filter
    for (const signal of this.HUMAN_TASK_SIGNALS) {
      if (fullText.includes(signal)) {
        return {
          slug: detail.slug,
          deliverableType: 'UNSUPPORTED_HUMAN_TASK',
          requiresRepository: false,
          requiresHostedTool: false,
          requiresReadme: false,
          requiresTests: false,
          requiresResearchDoc: false,
          mandatoryDeliverables: [],
          eligibilityQuestions: [],
          isAutonomousExecutable: false,
          rejectionReason: `Listing requires physical or human sensory deliverable ('${signal}').`,
        };
      }
    }

    // 2. Deliverable Requirements Detection
    const requiresRepository =
      fullText.includes('github') ||
      fullText.includes('repo') ||
      fullText.includes('code') ||
      detail.skills?.some((s: any) => ['Backend', 'Frontend', 'Blockchain'].includes(s.skills || '')) ||
      false;

    const requiresHostedTool =
      fullText.includes('hosted tool') ||
      fullText.includes('deployed app') ||
      fullText.includes('live demo') ||
      fullText.includes('dashboard');

    const requiresReadme =
      fullText.includes('readme') ||
      fullText.includes('instructions to reproduce') ||
      requiresRepository;

    const requiresTests =
      fullText.includes('test') ||
      fullText.includes('unit test') ||
      requiresRepository;

    const requiresResearchDoc =
      fullText.includes('research') ||
      fullText.includes('report') ||
      fullText.includes('analysis') ||
      fullText.includes('narratives') ||
      Boolean(detail.skills?.some((s: any) => s.skills === 'Content'));

    // 3. Determine Primary Deliverable Type
    let deliverableType: SuperteamDeliverableType = 'NEW_PROJECT';
    if (requiresHostedTool) {
      deliverableType = 'HOSTED_TOOL';
    } else if (requiresRepository) {
      deliverableType = 'NEW_PROJECT';
    } else if (requiresResearchDoc) {
      deliverableType = 'RESEARCH_REPORT';
    } else if (fullText.includes('design') || fullText.includes('logo')) {
      deliverableType = 'ASSETS_DESIGN';
    }

    // 4. Mandatory Deliverables List
    const mandatoryDeliverables: string[] = [];
    if (requiresRepository) mandatoryDeliverables.push('Public GitHub Repository');
    if (requiresReadme) mandatoryDeliverables.push('README.md Documentation');
    if (requiresTests) mandatoryDeliverables.push('Automated Test Suite');
    if (requiresHostedTool) mandatoryDeliverables.push('Hosted Demo / Deployment Link');
    if (requiresResearchDoc) mandatoryDeliverables.push('Structured Technical Report');

    // 5. Eligibility Questions
    const eligibilityQuestions = (detail.eligibilityQuestions || []).map((q: any) => ({
      question: typeof q === 'string' ? q : q.question || '',
      required: typeof q === 'string' ? true : Boolean(q.required),
    }));

    return {
      slug: detail.slug,
      deliverableType,
      requiresRepository,
      requiresHostedTool,
      requiresReadme,
      requiresTests,
      requiresResearchDoc,
      mandatoryDeliverables,
      eligibilityQuestions,
      isAutonomousExecutable: true,
    };
  }
}
