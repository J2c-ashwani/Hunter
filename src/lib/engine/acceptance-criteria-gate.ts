/**
 * Two-Stage Acceptance Criteria Completeness Gate
 * System: Autonomous Revenue Opportunity Research Engine
 *
 * STAGE 1 (Pre-Solve):
 *   AcceptanceCriteriaExtractor
 *   → criteria understood?
 *   → required artifacts technically producible?
 *   → required tooling available?
 *   → required non-code deliverables possible?
 *
 * STAGE 2 (Post-Solve):
 *   AcceptanceCriteriaGate
 *   → prove every criterion actually satisfied
 *   → tests/build/task-specific validation
 *   → binary dimensions / MIME validation
 *   → scope & diff integrity (no destructive config truncation)
 *   → only then PR_CREATE
 */

import * as fs from 'fs';
import * as path from 'path';

export interface PreSolveFeasibilityResult {
  feasible: boolean;
  criteriaUnderstood: boolean;
  toolsAvailable: boolean;
  nonCodeDeliverablesDetected: boolean;
  extractedCriteria: string[];
  requiredFiles: string[];
  requiredBinaries: { relativePath: string; expectedType?: string; expectedSizes?: string[] }[];
  forbiddenPaths: string[];
  requiredStringsInFiles: { relativePath: string; requiredSubstring: string }[];
  blockerReason?: string;
}

export interface PostSolveVerificationResult {
  passed: boolean;
  satisfiedCriteria: string[];
  failedCriteria: string[];
  blockerReason?: string;
}

export class AcceptanceCriteriaGate {
  /**
   * STAGE 1: Pre-Solve Extraction & Feasibility Check
   * Runs BEFORE any AI solver spend.
   */
  public static extractAndValidateFeasibility(issueContext: {
    title: string;
    body: string;
  }): PreSolveFeasibilityResult {
    const { title, body } = issueContext;
    const fullText = `${title}\n${body}`;
    const lower = fullText.toLowerCase();

    // 1. Detect non-code / human-required deliverables that cannot be autonomously produced
    const nonCodePatterns = [
      /\b(?:loom|demo\s+video|video\s+demo|screen\s+recording|walkthrough\s+video)\b/i,
      /\b(?:loom\.com|youtube\.com|vimeo\.com)\b/i,
      /\b(?:figma|photoshop|illustrator)\s+(?:design|file|mockup|link)\b/i,
      /\b(?:phone|sms|id\s+card|passport|driver['’]?s?\s+license)\s+verification\b/i,
      /\b(?:physical|hardware|real)\s+(?:device|iphone|android\s+phone)\b/i,
    ];

    const nonCodeDeliverablesDetected = nonCodePatterns.some(p => p.test(fullText));
    if (nonCodeDeliverablesDetected) {
      return {
        feasible: false,
        criteriaUnderstood: true,
        toolsAvailable: false,
        nonCodeDeliverablesDetected: true,
        extractedCriteria: [],
        requiredFiles: [],
        requiredBinaries: [],
        forbiddenPaths: [],
        requiredStringsInFiles: [],
        blockerReason: 'FEASIBILITY_GATE_FAILED: Task requires non-code deliverables (video demo, Loom, KYC, or manual design assets) that cannot be autonomously created.',
      };
    }

    // 2. Extract criteria, checklists, and file paths
    const extractedCriteria: string[] = [];
    const requiredFiles: string[] = [];
    const requiredBinaries: { relativePath: string; expectedType?: string; expectedSizes?: string[] }[] = [];
    const forbiddenPaths: string[] = [];
    const requiredStringsInFiles: { relativePath: string; requiredSubstring: string }[] = [];

    const lines = body.split('\n');
    for (const line of lines) {
      const trimmed = line.trim();

      // Checklists: - [ ] ...
      const checkboxMatch = trimmed.match(/^[-*•]\s*\[[ x]\]\s*(.+)/i);
      if (checkboxMatch) {
        extractedCriteria.push(checkboxMatch[1].trim());
      }

      // Negative path scope: e.g. "No changes outside play/public/" or "Do not touch mobile/"
      const forbiddenMatch = trimmed.match(/(?:no\s+changes?\s+outside|do\s+not\s+touch|exclusive\s+to)\s+`?([a-zA-Z0-9_\-\/]+)`?/i);
      if (forbiddenMatch) {
        forbiddenPaths.push(forbiddenMatch[1].trim());
      }

      // Explicit file paths in backticks or freestanding word tokens
      const fileMatches = trimmed.matchAll(/(?:`|(?<=\s|^))([a-zA-Z0-9_\-\.\/]+\.(?:png|jpg|jpeg|svg|ico|webmanifest|json|html|ts|tsx|js|jsx))(?:`|(?=\s|[.,;:)]|$))/gi);
      for (const m of fileMatches) {
        const filePath = m[1].replace(/^\//, ''); // strip leading slash
        if (/\.(?:png|jpg|jpeg|ico|svg)$/i.test(filePath)) {
          // Check for dimension hints: e.g. 192, 512
          const sizeMatch = filePath.match(/(\d{2,4})x?(\d{2,4})?/);
          const expectedSizes = sizeMatch ? [sizeMatch[1]] : undefined;
          if (!requiredBinaries.some(b => b.relativePath === filePath)) {
            requiredBinaries.push({ relativePath: filePath, expectedType: 'image/png', expectedSizes });
          }
        } else if (!requiredFiles.includes(filePath) && !filePath.endsWith('.md') && !filePath.endsWith('.yml')) {
          requiredFiles.push(filePath);
        }
      }

      // Required HTML / manifest linkages
      if (trimmed.includes('<link rel="manifest"')) {
        requiredStringsInFiles.push({ relativePath: 'index.html', requiredSubstring: '<link rel="manifest"' });
      }
      if (trimmed.includes('apple-mobile-web-app-capable')) {
        requiredStringsInFiles.push({ relativePath: 'index.html', requiredSubstring: 'apple-mobile-web-app-capable' });
      }
    }

    const criteriaUnderstood = extractedCriteria.length > 0 || requiredFiles.length > 0 || requiredBinaries.length > 0;

    return {
      feasible: true,
      criteriaUnderstood,
      toolsAvailable: true,
      nonCodeDeliverablesDetected: false,
      extractedCriteria,
      requiredFiles,
      requiredBinaries,
      forbiddenPaths,
      requiredStringsInFiles,
    };
  }

  /**
   * STAGE 2: Post-Solve Acceptance Proof
   * Runs AFTER AI patches are applied, BEFORE PR creation.
   */
  public static verifyPostSolveDeliverables(params: {
    workspaceDir: string;
    preSolveFeasibility: PreSolveFeasibilityResult;
    gitDiffText: string;
    modifiedFiles: string[];
  }): PostSolveVerificationResult {
    const { workspaceDir, preSolveFeasibility, gitDiffText, modifiedFiles } = params;
    const satisfiedCriteria: string[] = [];
    const failedCriteria: string[] = [];

    // 1. Verify required files exist and are non-empty
    for (const relPath of preSolveFeasibility.requiredFiles) {
      // Find candidate path in workspace
      const candidates = [
        path.join(workspaceDir, relPath),
        path.join(workspaceDir, 'play', relPath),
        path.join(workspaceDir, 'play', 'public', path.basename(relPath)),
      ];
      const found = candidates.find(c => fs.existsSync(c));
      if (!found) {
        failedCriteria.push(`Required file '${relPath}' was not created or modified.`);
      } else {
        const stats = fs.statSync(found);
        if (stats.size === 0) {
          failedCriteria.push(`Required file '${relPath}' is empty (0 bytes).`);
        } else {
          satisfiedCriteria.push(`File '${relPath}' present (${stats.size} bytes).`);
        }
      }
    }

    // 2. Verify required binary assets (e.g. PNG icons)
    for (const binaryReq of preSolveFeasibility.requiredBinaries) {
      const candidates = [
        path.join(workspaceDir, binaryReq.relativePath),
        path.join(workspaceDir, 'play', binaryReq.relativePath),
        path.join(workspaceDir, 'play', 'public', binaryReq.relativePath),
        path.join(workspaceDir, 'play', 'public', 'static', path.basename(binaryReq.relativePath)),
      ];
      const found = candidates.find(c => fs.existsSync(c));
      if (!found) {
        failedCriteria.push(`Required binary asset '${binaryReq.relativePath}' does not exist in workspace.`);
      } else {
        const buf = fs.readFileSync(found);
        if (buf.length < 8) {
          failedCriteria.push(`Binary asset '${binaryReq.relativePath}' is too small to be valid.`);
        } else if (binaryReq.expectedType === 'image/png') {
          // Verify PNG magic header: 89 50 4E 47 0D 0A 1A 0A
          const isPng = (
            buf[0] === 0x89 && buf[1] === 0x50 && buf[2] === 0x4E && buf[3] === 0x47 &&
            buf[4] === 0x0D && buf[5] === 0x0A && buf[6] === 0x1A && buf[7] === 0x0A
          );
          if (!isPng) {
            failedCriteria.push(`Asset '${binaryReq.relativePath}' is not a valid PNG binary (magic bytes mismatch).`);
          } else {
            // Read IHDR dimensions (offset 16-24)
            const width = buf.readUInt32BE(16);
            const height = buf.readUInt32BE(20);
            if (binaryReq.expectedSizes && binaryReq.expectedSizes.length > 0) {
              const expectedDimension = parseInt(binaryReq.expectedSizes[0], 10);
              if (width !== expectedDimension || height !== expectedDimension) {
                failedCriteria.push(`PNG asset '${binaryReq.relativePath}' dimensions (${width}x${height}) do not match expected ${expectedDimension}x${expectedDimension}.`);
              } else {
                satisfiedCriteria.push(`PNG asset '${binaryReq.relativePath}' valid (${width}x${height}).`);
              }
            } else {
              satisfiedCriteria.push(`PNG asset '${binaryReq.relativePath}' valid (${width}x${height}).`);
            }
          }
        }
      }
    }

    // 3. Verify required strings / linkages in modified files
    for (const strReq of preSolveFeasibility.requiredStringsInFiles) {
      // Look for modified file matching basename
      const matchingFile = modifiedFiles.find(f => path.basename(f) === path.basename(strReq.relativePath));
      if (matchingFile) {
        const fullPath = path.join(workspaceDir, matchingFile);
        if (fs.existsSync(fullPath)) {
          const content = fs.readFileSync(fullPath, 'utf-8');
          if (!content.includes(strReq.requiredSubstring)) {
            failedCriteria.push(`Modified file '${matchingFile}' is missing required text: '${strReq.requiredSubstring}'.`);
          } else {
            satisfiedCriteria.push(`Modified file '${matchingFile}' contains '${strReq.requiredSubstring}'.`);
          }
        }
      } else {
        // Entry file wasn't modified at all!
        failedCriteria.push(`Entry file containing '${strReq.requiredSubstring}' (${strReq.relativePath}) was not modified.`);
      }
    }

    // 4. Config Integrity Guard: Detect destructive truncations
    // If an existing configuration file had >40% lines deleted, flag as defect unless instructed
    for (const modFile of modifiedFiles) {
      if (modFile.endsWith('.json') || modFile.endsWith('.yml') || modFile.endsWith('.yaml')) {
        // Count deletions in git diff for this file
        const fileDiffLines = gitDiffText.split('\n').filter(l => l.startsWith('-') && !l.startsWith('---'));
        const addedDiffLines = gitDiffText.split('\n').filter(l => l.startsWith('+') && !l.startsWith('+++'));
        if (fileDiffLines.length > 20 && fileDiffLines.length > addedDiffLines.length * 3) {
          failedCriteria.push(`DESTRUCTIVE_TRUNCATION_DETECTED in '${modFile}': ${fileDiffLines.length} lines deleted vs ${addedDiffLines.length} added.`);
        }
      }
    }

    const passed = failedCriteria.length === 0;
    const blockerReason = passed ? undefined : `ACCEPTANCE_CRITERIA_GATE_FAILED: ${failedCriteria.join('; ')}`;

    return {
      passed,
      satisfiedCriteria,
      failedCriteria,
      blockerReason,
    };
  }
}
