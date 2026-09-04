/**
 * Circuit-Breaker Diff Safety Auditor
 * System: Autonomous Zero-Cash Internet Opportunity Hunter & Cash Capture Agent
 *
 * Enforces strict diff safety envelopes:
 * 1. Line limits (<= 250 lines changed)
 * 2. File limits (<= 5 files changed)
 * 3. Forbidden paths (workflows, env, secrets, keys)
 * 4. Secret entropy & token scanner (no credentials in diff)
 */

import { SandboxManager } from './sandbox-manager';
import { DiffAuditReport } from '@/types';

export class DiffSafetyAuditor {
  private static readonly MAX_LINES_CHANGED = 250;
  private static readonly MAX_FILES_CHANGED = 5;

  private static readonly FORBIDDEN_FILE_PATTERNS = [
    /\.env/i,
    /\.github\/workflows\//i,
    /\.gitlab-ci/i,
    /\.circleci\//i,
    /\.pem$/i,
    /\.key$/i,
    /\.pfx$/i,
    /id_rsa/i,
    /credentials/i,
    /secret/i,
  ];

  private static readonly SENSITIVE_TOKEN_PATTERNS = [
    /ghp_[a-zA-Z0-9]{36}/,
    /github_pat_[a-zA-Z0-9_]{82}/,
    /sk_live_[a-zA-Z0-9]{24}/,
    /AIzaSy[a-zA-Z0-9_-]{33}/,
    /-----BEGIN[ A-Z0-9_-]+PRIVATE KEY-----/,
    /Bearer\s+[a-zA-Z0-9_\-\.]{20,}/,
    /postgres:\/\/[^:]+:[^@]+@/,
  ];

  private static readonly DUMMY_ASSERTION_PATTERNS = [
    /expect\(\s*true\s*\)\.to(?:Be|Equal)\(\s*true\s*\)/i,
    /expect\(\s*1\s*\)\.to(?:Be|Equal)\(\s*1\s*\)/i,
    /assert\s+(?:True|1\s*==\s*1)\b/,
    /assert\.strictEqual\(\s*(?:true|1)\s*,\s*(?:true|1)\s*\)/i,
    /assertEquals\(\s*(?:true|1)\s*,\s*(?:true|1)\s*\)/i,
  ];

  /**
   * Audits the git diff of a workspace against safety circuit breakers.
   */
  public static async auditDiff(workspaceDir: string): Promise<DiffAuditReport> {
    // 1. Get list of modified files
    const statusResult = await SandboxManager.execute('git', ['status', '--porcelain'], {
      cwd: workspaceDir,
    });

    const modifiedFiles: string[] = [];
    for (const line of statusResult.stdout.split('\n')) {
      const trimmed = line.trim();
      if (!trimmed) continue;
      // Porcelain format: ' M path/to/file' or '?? path/to/file' or 'A  path/to/file'
      const filePath = trimmed.slice(3).trim();
      if (filePath) modifiedFiles.push(filePath);
    }

    // 1.5 Track new/untracked files so they appear in git diff
    await SandboxManager.execute('git', ['add', '-N', '.'], {
      cwd: workspaceDir,
    });

    // 2. Get full git diff
    const diffResult = await SandboxManager.execute('git', ['diff', 'HEAD'], {
      cwd: workspaceDir,
    });

    const diffText = diffResult.stdout;

    // 3. Count additions and deletions
    let linesAdded = 0;
    let linesDeleted = 0;
    for (const line of diffText.split('\n')) {
      if (line.startsWith('+') && !line.startsWith('+++')) {
        linesAdded++;
      } else if (line.startsWith('-') && !line.startsWith('---')) {
        linesDeleted++;
      }
    }
    const totalLinesChanged = linesAdded + linesDeleted;

    // 4. Check forbidden paths
    const matchedForbiddenFiles: string[] = [];
    for (const file of modifiedFiles) {
      for (const pattern of this.FORBIDDEN_FILE_PATTERNS) {
        if (pattern.test(file)) {
          matchedForbiddenFiles.push(file);
          break;
        }
      }
    }

    // 5. Check sensitive pattern leakage in diff
    const sensitiveMatches: string[] = [];
    for (const pattern of this.SENSITIVE_TOKEN_PATTERNS) {
      if (pattern.test(diffText)) {
        sensitiveMatches.push(pattern.source);
      }
    }

    // 5.5 Check for dummy placeholder assertions
    let dummyAssertionFound = false;
    for (const pattern of this.DUMMY_ASSERTION_PATTERNS) {
      if (pattern.test(diffText)) {
        dummyAssertionFound = true;
        break;
      }
    }

    // 6. Evaluate circuit breakers
    let circuitBreakerTripped = false;
    let circuitBreakerReason: string | undefined;

    if (totalLinesChanged > this.MAX_LINES_CHANGED) {
      circuitBreakerTripped = true;
      circuitBreakerReason = `Diff exceeds line limit: ${totalLinesChanged} lines changed (max allowed: ${this.MAX_LINES_CHANGED}).`;
    } else if (modifiedFiles.length > this.MAX_FILES_CHANGED) {
      circuitBreakerTripped = true;
      circuitBreakerReason = `Diff exceeds file limit: ${modifiedFiles.length} files modified (max allowed: ${this.MAX_FILES_CHANGED}).`;
    } else if (matchedForbiddenFiles.length > 0) {
      circuitBreakerTripped = true;
      circuitBreakerReason = `Forbidden files modified: [${matchedForbiddenFiles.join(', ')}].`;
    } else if (sensitiveMatches.length > 0) {
      circuitBreakerTripped = true;
      circuitBreakerReason = `Potential secret leakage detected in diff: [${sensitiveMatches.join(', ')}].`;
    } else if (dummyAssertionFound) {
      circuitBreakerTripped = true;
      circuitBreakerReason = 'Dummy placeholder assertion detected in diff (e.g. expect(true).toBe(true)). Meaningless test patches are prohibited.';
    } else if (totalLinesChanged === 0) {
      circuitBreakerTripped = true;
      circuitBreakerReason = 'Zero lines modified. Patch is empty.';
    }

    const passed = !circuitBreakerTripped;

    return {
      passed,
      linesAdded,
      linesDeleted,
      totalLinesChanged,
      filesModifiedCount: modifiedFiles.length,
      filesModified: modifiedFiles,
      sensitivePatternsMatched: sensitiveMatches,
      circuitBreakerTripped,
      circuitBreakerReason,
      diffText,
    };
  }

  /**
   * Audits the CUMULATIVE git diff from the base upstream branch (e.g. origin/main)
   * to the current workspace state (including uncommitted changes).
   * Enforces that all accumulated revisions still obey MAX_LINES_CHANGED (250) and MAX_FILES_CHANGED (5).
   */
  public static async auditCumulativeDiff(
    workspaceDir: string,
    baseBranch = 'origin/main'
  ): Promise<DiffAuditReport> {
    // 1. Stage untracked files with intent-to-add so they appear in diff
    await SandboxManager.execute('git', ['add', '-N', '.'], { cwd: workspaceDir });

    // 2. Diff against base branch
    let diffTarget = baseBranch;
    // Verify baseBranch exists, fallback to HEAD~1 or origin/master if needed
    const checkBase = await SandboxManager.execute('git', ['rev-parse', '--verify', baseBranch], { cwd: workspaceDir });
    if (checkBase.exitCode !== 0) {
      const checkMaster = await SandboxManager.execute('git', ['rev-parse', '--verify', 'origin/master'], { cwd: workspaceDir });
      if (checkMaster.exitCode === 0) {
        diffTarget = 'origin/master';
      } else {
        diffTarget = 'HEAD';
      }
    }

    const diffResult = await SandboxManager.execute('git', ['diff', diffTarget], { cwd: workspaceDir });
    const diffText = diffResult.stdout;

    // 3. Name-only files changed compared to base
    const nameOnlyResult = await SandboxManager.execute('git', ['diff', '--name-only', diffTarget], { cwd: workspaceDir });
    const modifiedFiles = nameOnlyResult.stdout
      .split('\n')
      .map((f) => f.trim())
      .filter(Boolean);

    // 4. Count additions and deletions
    let linesAdded = 0;
    let linesDeleted = 0;
    for (const line of diffText.split('\n')) {
      if (line.startsWith('+') && !line.startsWith('+++')) {
        linesAdded++;
      } else if (line.startsWith('-') && !line.startsWith('---')) {
        linesDeleted++;
      }
    }
    const totalLinesChanged = linesAdded + linesDeleted;

    // 5. Check forbidden paths
    const matchedForbiddenFiles: string[] = [];
    for (const file of modifiedFiles) {
      for (const pattern of this.FORBIDDEN_FILE_PATTERNS) {
        if (pattern.test(file)) {
          matchedForbiddenFiles.push(file);
          break;
        }
      }
    }

    // 6. Check sensitive pattern leakage in cumulative diff
    const sensitiveMatches: string[] = [];
    for (const pattern of this.SENSITIVE_TOKEN_PATTERNS) {
      if (pattern.test(diffText)) {
        sensitiveMatches.push(pattern.source);
      }
    }

    // 6.5 Check for dummy placeholder assertions in cumulative diff
    let dummyAssertionFound = false;
    for (const pattern of this.DUMMY_ASSERTION_PATTERNS) {
      if (pattern.test(diffText)) {
        dummyAssertionFound = true;
        break;
      }
    }

    // 7. Evaluate cumulative circuit breakers
    let circuitBreakerTripped = false;
    let circuitBreakerReason: string | undefined;

    if (totalLinesChanged > this.MAX_LINES_CHANGED) {
      circuitBreakerTripped = true;
      circuitBreakerReason = `Cumulative PR diff exceeds line limit: ${totalLinesChanged} lines changed across all revisions (max allowed: ${this.MAX_LINES_CHANGED}).`;
    } else if (modifiedFiles.length > this.MAX_FILES_CHANGED) {
      circuitBreakerTripped = true;
      circuitBreakerReason = `Cumulative PR diff exceeds file limit: ${modifiedFiles.length} files modified across all revisions (max allowed: ${this.MAX_FILES_CHANGED}).`;
    } else if (matchedForbiddenFiles.length > 0) {
      circuitBreakerTripped = true;
      circuitBreakerReason = `Forbidden files modified in cumulative diff: [${matchedForbiddenFiles.join(', ')}].`;
    } else if (sensitiveMatches.length > 0) {
      circuitBreakerTripped = true;
      circuitBreakerReason = `Potential secret leakage detected in cumulative diff: [${sensitiveMatches.join(', ')}].`;
    } else if (dummyAssertionFound) {
      circuitBreakerTripped = true;
      circuitBreakerReason = 'Dummy placeholder assertion detected in cumulative diff (e.g. expect(true).toBe(true)). Meaningless test patches are prohibited.';
    } else if (totalLinesChanged === 0) {
      circuitBreakerTripped = true;
      circuitBreakerReason = 'Zero lines modified across cumulative PR.';
    }

    const passed = !circuitBreakerTripped;

    return {
      passed,
      linesAdded,
      linesDeleted,
      totalLinesChanged,
      filesModifiedCount: modifiedFiles.length,
      filesModified: modifiedFiles,
      sensitivePatternsMatched: sensitiveMatches,
      circuitBreakerTripped,
      circuitBreakerReason,
    };
  }
}
