/**
 * Issue Solver & Code Modification Engine
 * System: Autonomous Zero-Cash Internet Opportunity Hunter & Cash Capture Agent
 *
 * Requirements:
 * 1. Operates strictly inside the zero-credential sandbox.
 * 2. Has ZERO access to GitHub write tokens or database secrets.
 * 3. Localizes target files, applies surgical edits, and authors regression tests.
 */

import fs from 'fs';
import path from 'path';

export interface CodePatch {
  filePath: string;
  originalContent: string;
  modifiedContent: string;
  description: string;
}

export interface SolveResult {
  success: boolean;
  patchesApplied: CodePatch[];
  regressionTestFilePath?: string;
  error?: string;
}

export class IssueSolver {
  /**
   * Applies localized code patches to the workspace directory.
   */
  public static async applyPatches(
    workspaceDir: string,
    patches: CodePatch[]
  ): Promise<SolveResult> {
    try {
      const applied: CodePatch[] = [];

      for (const patch of patches) {
        const fullPath = path.isAbsolute(patch.filePath)
          ? patch.filePath
          : path.join(workspaceDir, patch.filePath);

        // Security check: ensure file path remains inside workspace directory
        const normalized = path.normalize(fullPath);
        if (!normalized.startsWith(path.normalize(workspaceDir))) {
          return {
            success: false,
            patchesApplied: applied,
            error: `SECURITY_VIOLATION: Attempted path traversal outside workspace (${patch.filePath}).`,
          };
        }

        // Ensure parent directory exists
        const parentDir = path.dirname(normalized);
        if (!fs.existsSync(parentDir)) {
          fs.mkdirSync(parentDir, { recursive: true });
        }

        fs.writeFileSync(normalized, patch.modifiedContent, 'utf8');
        applied.push(patch);
      }

      return {
        success: true,
        patchesApplied: applied,
      };
    } catch (err: any) {
      return {
        success: false,
        patchesApplied: [],
        error: `Failed to apply code patches: ${err.message}`,
      };
    }
  }

  /**
   * Creates a dedicated regression test file in the workspace.
   */
  public static async createRegressionTest(
    workspaceDir: string,
    relativeTestPath: string,
    testCode: string
  ): Promise<{ success: boolean; fullPath?: string; error?: string }> {
    try {
      const fullPath = path.join(workspaceDir, relativeTestPath);
      const parentDir = path.dirname(fullPath);
      if (!fs.existsSync(parentDir)) {
        fs.mkdirSync(parentDir, { recursive: true });
      }

      fs.writeFileSync(fullPath, testCode, 'utf8');
      return { success: true, fullPath };
    } catch (err: any) {
      return { success: false, error: err.message };
    }
  }
}
