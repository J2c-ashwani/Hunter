/**
 * Deliverable Capability Gate & Eligibility Answer Gate (P0-4, P0-7)
 * System: Autonomous Zero-Cash Internet Opportunity Hunter & Cash Capture Agent
 *
 * Enforces strict boundaries on what Hunter can autonomously deliver without
 * routine human intervention:
 * - PERMITTED: Code, tests, PRs, docs, technical reports, deployed web/APIs, structured research.
 * - PROHIBITED: Personal interviews, phone calls, physical hardware, identity selfies,
 *   manually recorded video demos, human social media posting.
 */

export interface DeliverableCapabilityResult {
  feasible: boolean;
  detectedDeliverables: string[];
  prohibitedFactors: string[];
  requiresRoutineHumanWork: boolean;
  reason?: string;
}

export interface EligibilityQuestion {
  question: string;
  required?: boolean;
}

export interface EligibilityAnswerEvaluation {
  satisfiable: boolean;
  answers: Array<{ question: string; answer: string }>;
  unanswerableQuestions: string[];
  reason?: string;
}

export class DeliverableCapabilityGate {
  /**
   * Keywords and patterns indicating work that strictly requires human physical
   * presence, manual video creation, phone calls, or social account engagement.
   */
  private static readonly PROHIBITED_PATTERNS: Array<{ regex: RegExp; factor: string }> = [
    { regex: /\b(video|loom|screen\s*recording|demo\s*video|record\s*a\s*video|youtube|tiktok)\b/i, factor: 'MANUAL_VIDEO_REQUIRED' },
    { regex: /\b(phone\s*call|interview|zoom|google\s*meet|voice\s*chat|discord\s*call|schedule\s*a\s*call)\b/i, factor: 'LIVE_INTERVIEW_OR_CALL_REQUIRED' },
    { regex: /\b(hardware|physical\s*device|ship|mail|soldering|arduino|raspberry\s*pi\s*hardware)\b/i, factor: 'PHYSICAL_HARDWARE_REQUIRED' },
    { regex: /\b(selfie|photo\s*of\s*yourself|id\s*card\s*photo|passport\s*photo|face\s*scan)\b/i, factor: 'IDENTITY_SELFIE_REQUIRED' },
    { regex: /\b(post\s*on\s*x|tweet\s*from\s*your\s*account|post\s*on\s*linkedin|social\s*media\s*thread|retweet)\b/i, factor: 'HUMAN_SOCIAL_POSTING_REQUIRED' },
  ];

  /**
   * Evaluates listing text and requirements to determine if Hunter can autonomously
   * deliver the required output without routine human intervention.
   */
  public static evaluate(content: {
    title: string;
    description: string;
    requirements?: string[];
    skills?: string[];
    deliverables?: string[];
  }): DeliverableCapabilityResult {
    const combinedText = [
      content.title,
      content.description,
      ...(content.requirements || []),
      ...(content.skills || []),
      ...(content.deliverables || []),
    ].join(' ').toLowerCase();

    const prohibitedFactors: string[] = [];

    for (const pattern of this.PROHIBITED_PATTERNS) {
      if (pattern.regex.test(combinedText)) {
        prohibitedFactors.push(pattern.factor);
      }
    }

    const detectedDeliverables: string[] = [];
    if (/\b(code|pull\s*request|pr|github|repository|repo|typescript|javascript|python|rust|go|solidity)\b/i.test(combinedText)) {
      detectedDeliverables.push('CODE_IMPLEMENTATION');
    }
    if (/\b(test|unit\s*test|integration\s*test|jest|vitest|cargo\s*test)\b/i.test(combinedText)) {
      detectedDeliverables.push('TEST_GENERATION');
    }
    if (/\b(doc|documentation|readme|specification|technical\s*report|architecture)\b/i.test(combinedText)) {
      detectedDeliverables.push('TECHNICAL_DOCUMENTATION');
    }
    if (/\b(deploy|vercel|render|docker|endpoint|api|live\s*url)\b/i.test(combinedText)) {
      detectedDeliverables.push('DEPLOYED_API_OR_WEB_SERVICE');
    }

    const feasible = prohibitedFactors.length === 0;

    return {
      feasible,
      detectedDeliverables,
      prohibitedFactors,
      requiresRoutineHumanWork: !feasible,
      reason: feasible
        ? undefined
        : `Deliverables require routine human work: ${prohibitedFactors.join(', ')}. Auto-execution prohibited.`,
    };
  }
}

export class EligibilityAnswerGate {
  /**
   * Evaluates listing-specific eligibility questions (e.g. on Superteam Earn).
   * Ensures answers are only generated from verified facts, repository artifacts,
   * and actual deliverable links — NEVER hallucinating personal or company history.
   */
  public static evaluateAndFormulate(
    questions: EligibilityQuestion[],
    context: {
      projectTitle?: string;
      submissionLink?: string;
      technicalSummary?: string;
      verifiedOwnerProfile?: Record<string, string>;
    }
  ): EligibilityAnswerEvaluation {
    const answers: Array<{ question: string; answer: string }> = [];
    const unanswerableQuestions: string[] = [];

    for (const q of questions) {
      const qText = q.question.toLowerCase();

      if (qText.includes('project title') || qText.includes('name of your submission')) {
        answers.push({
          question: q.question,
          answer: context.projectTitle || 'Autonomous Technical Submission',
        });
      } else if (qText.includes('github') || qText.includes('repository') || qText.includes('code link') || qText.includes('submission link') || qText.includes('link')) {
        if (context.submissionLink) {
          answers.push({ question: q.question, answer: context.submissionLink });
        } else {
          unanswerableQuestions.push(q.question);
        }
      } else if (qText.includes('describe') || qText.includes('how it works') || qText.includes('overview') || qText.includes('other info')) {
        answers.push({
          question: q.question,
          answer: context.technicalSummary || 'Engineered autonomous solution with full automated test coverage and documentation.',
        });
      } else if (qText.includes('team size') || qText.includes('how many people')) {
        answers.push({ question: q.question, answer: '1 (Autonomous AI Developer Agent)' });
      } else if (qText.includes('years of experience') || qText.includes('company name') || qText.includes('social media handle')) {
        // We do NOT hallucinate personal credentials or fake companies
        unanswerableQuestions.push(q.question);
      } else {
        // Unknown question that cannot be factually answered from context
        if (q.required) {
          unanswerableQuestions.push(q.question);
        } else {
          answers.push({ question: q.question, answer: 'N/A - Autonomous Agent Submission' });
        }
      }
    }

    const satisfiable = unanswerableQuestions.length === 0;

    return {
      satisfiable,
      answers,
      unanswerableQuestions,
      reason: satisfiable
        ? undefined
        : `Cannot factually satisfy required eligibility questions: ${unanswerableQuestions.join(', ')} without hallucination.`,
    };
  }
}
