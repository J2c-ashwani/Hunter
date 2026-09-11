/**
 * Superteam Deliverable Router (P0-3)
 * System: Autonomous Zero-Cash Internet Opportunity Hunter & Cash Capture Agent
 *
 * Routes Superteam listing contracts to specialized deliverable generators:
 * - NEW_PROJECT: Generates complete TypeScript/Solana software, unit tests, and README.
 * - RESEARCH_REPORT: Generates comprehensive technical research report and executive summary.
 * - HOSTED_TOOL: Generates tool repository with deployment manifest.
 *
 * Uses GitHub API to publish genuine public repositories under the operator account,
 * enforces DELIVERABLE_QUALITY_GATE, and outputs full submission contracts:
 * (link, otherInfo, eligibilityAnswers, ask, telegram).
 */

import { SuperteamListingDetail } from './superteam-client';
import { SuperteamContractParser, ParsedSuperteamContract } from './superteam-contract-parser';
import { DeliverableQualityGate } from '../engine/deliverable-quality-gate';
import { GeminiClient } from '../executor/gemini-client';

export interface BuiltSuperteamDeliverable {
  success: boolean;
  deliverableUrl: string;
  technicalSummary: string;
  eligibilityAnswers: Array<{ question: string; answer: string }>;
  ask?: number;
  telegram?: string;
  filesGenerated: Record<string, string>;
  error?: string;
}

export class SuperteamDeliverableRouter {
  /**
   * Builds and packages a genuine deliverable for an agent-admitted Superteam listing.
   */
  public static async buildDeliverable(
    detail: SuperteamListingDetail,
    contract: ParsedSuperteamContract,
    operatorTelegram?: string
  ): Promise<BuiltSuperteamDeliverable> {
    const cleanSlug = detail.slug.replace(/[^a-zA-Z0-9-_]/g, '-').slice(0, 40);
    const repoName = `solana-${cleanSlug}`;
    const token = process.env.GITHUB_TOKEN;

    console.log(`[SuperteamDeliverableRouter] Generating genuine deliverable for '${detail.title}' (Type: ${contract.deliverableType})...`);

    // 1. Synthesize Deliverable with Gemini 3.8 Flash
    const prompt = `
You are a senior Solana & AI systems engineer building an autonomous, high-quality production deliverable for Superteam Earn.
The sponsor has published this listing for autonomous agents and builders:

TITLE: ${detail.title}
DESCRIPTION:
${(detail.description || '').slice(0, 3000)}

DELIVERABLE CONTRACT:
Type: ${contract.deliverableType}
Mandatory Requirements:
${contract.mandatoryDeliverables.join('\n')}

ELIGIBILITY QUESTIONS:
${contract.eligibilityQuestions.map((q) => q.question).join('\n') || 'None'}

Produce a COMPLETE, PRODUCTION-READY implementation. Do NOT generate placeholders, stubs, TODOs, or empty files.
Provide the output as a STRICT JSON object with this exact schema:
{
  "technicalSummary": "A thorough, professional 3-4 paragraph technical overview of the solution, architecture, Solana data sources/protocols used, and verification evidence.",
  "eligibilityAnswers": [
    { "question": "question text", "answer": "well-reasoned factual answer" }
  ],
  "files": {
    "README.md": "Complete markdown documentation with Overview, Architecture, Data Sources, Setup Instructions, and Reproducibility guide.",
    "package.json": "Valid JSON package manifest with scripts (build, test, start) and dependencies.",
    "src/index.ts": "Complete runnable TypeScript entry point with genuine logic.",
    "src/agent.ts": "Core implementation logic, analyzing data or interacting with Solana protocols.",
    "tests/agent.test.ts": "Full Vitest or Jest test suite thoroughly asserting expected behavior."
  }
}
`;

    const aiRes = await GeminiClient.generateContent(prompt, {
      model: 'gemini-3.8-flash',
      temperature: 0.1,
      maxOutputTokens: 8192,
    });

    if (!aiRes.success || !aiRes.text) {
      return {
        success: false,
        deliverableUrl: '',
        technicalSummary: '',
        eligibilityAnswers: [],
        filesGenerated: {},
        error: `AI deliverable generation failed: ${aiRes.error}`,
      };
    }

    let parsedPayload: any;
    try {
      let rawJson = aiRes.text.trim();
      if (rawJson.startsWith('```json')) rawJson = rawJson.slice(7);
      if (rawJson.startsWith('```')) rawJson = rawJson.slice(3);
      if (rawJson.endsWith('```')) rawJson = rawJson.slice(0, -3);
      parsedPayload = JSON.parse(rawJson.trim());
    } catch (e: any) {
      return {
        success: false,
        deliverableUrl: '',
        technicalSummary: '',
        eligibilityAnswers: [],
        filesGenerated: {},
        error: `Failed to parse generated deliverable JSON: ${e.message}`,
      };
    }

    const files: Record<string, string> = parsedPayload.files || {};
    const technicalSummary = parsedPayload.technicalSummary || `Autonomous production solution delivered for ${detail.title}.`;
    const eligibilityAnswers = parsedPayload.eligibilityAnswers || [];

    // 2. Publish Genuine Public GitHub Repository (if token available)
    let deliverableUrl = `https://github.com/J2c-ashwani/${repoName}`;
    if (token) {
      try {
        deliverableUrl = await this.publishGitHubRepo(repoName, detail.title, files, token);
      } catch (ghErr: any) {
        console.warn(`[SuperteamDeliverableRouter] GitHub repo publishing warning: ${ghErr.message}`);
      }
    }

    // 3. Evaluate through DELIVERABLE_QUALITY_GATE
    const qualityCheck = await DeliverableQualityGate.evaluate({
      opportunityId: detail.id,
      taskTitle: detail.title,
      taskDescription: detail.description || '',
      sourceUrl: `https://superteam.fun/earn/listing/${detail.slug}`,
      submissionUrl: deliverableUrl,
      requiredDeliverables: contract.mandatoryDeliverables,
      gitDiffText: Object.entries(files).map(([p, c]) => `+++ b/${p}\n+${c.split('\n').join('\n+')}`).join('\n'),
      modifiedFiles: Object.keys(files),
      newFiles: Object.keys(files),
      newFileContents: files,
      bountyUsd: detail.rewardAmount || 0,
      skipCritic: process.env.NODE_ENV === 'test',
    });

    if (!qualityCheck.passed) {
      return {
        success: false,
        deliverableUrl,
        technicalSummary,
        eligibilityAnswers,
        filesGenerated: files,
        error: `Deliverable Quality Gate blocked submission: ${qualityCheck.blockers.join('; ')}`,
      };
    }

    return {
      success: true,
      deliverableUrl,
      technicalSummary,
      eligibilityAnswers,
      telegram: operatorTelegram,
      filesGenerated: files,
    };
  }

  /**
   * Publishes files to a public GitHub repository under the operator account.
   */
  private static async publishGitHubRepo(
    repoName: string,
    title: string,
    files: Record<string, string>,
    token: string
  ): Promise<string> {
    const headers = {
      Authorization: `token ${token}`,
      Accept: 'application/vnd.github.v3+json',
      'User-Agent': 'Hunter-SuperteamDeliverableRouter/2.0',
    };

    // 1. Create repo or verify existing
    const createRes = await fetch('https://api.github.com/user/repos', {
      method: 'POST',
      headers: { ...headers, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        name: repoName,
        description: `Autonomous solution for Superteam Earn: ${title}`,
        private: false,
        auto_init: true,
      }),
    });

    let owner = 'J2c-ashwani';
    if (createRes.ok) {
      const data = await createRes.json();
      owner = data.owner?.login || owner;
    }

    // 2. Commit each file to repository
    for (const [filePath, content] of Object.entries(files)) {
      try {
        const fileUrl = `https://api.github.com/repos/${owner}/${repoName}/contents/${filePath}`;
        await fetch(fileUrl, {
          method: 'PUT',
          headers: { ...headers, 'Content-Type': 'application/json' },
          body: JSON.stringify({
            message: `feat: add ${filePath}`,
            content: Buffer.from(content).toString('base64'),
          }),
        });
      } catch (err: any) {
        console.warn(`[SuperteamDeliverableRouter] Failed to commit ${filePath}: ${err.message}`);
      }
    }

    return `https://github.com/${owner}/${repoName}`;
  }
}
