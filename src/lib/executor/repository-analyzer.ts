/**
 * Repository Structure & Contribution Policy Analyzer
 * System: Autonomous Zero-Cash Internet Opportunity Hunter & Cash Capture Agent
 */

import fs from 'fs';
import path from 'path';

export interface RepoAnalysisResult {
  runtime: 'node' | 'python' | 'go' | 'rust' | 'unknown';
  packageManager: 'npm' | 'pnpm' | 'yarn' | 'bun' | 'pip' | 'poetry' | 'go' | 'cargo' | 'unknown';
  testCommand: { cmd: string; args: string[] };
  installCommand?: { cmd: string; args: string[] };
  buildCommand?: { cmd: string; args: string[] };
  lintCommand?: { cmd: string; args: string[] };
  typecheckCommand?: { cmd: string; args: string[] };
  toolchainAvailable: boolean;
  missingToolchainMessage?: string;
  hasContributingGuide: boolean;
  contributingGuideSnippet?: string;
  hasDcoRequirement: boolean;
  hasClaRequirement: boolean;
  prTemplateSnippet?: string;
}

export class RepositoryAnalyzer {
  /**
   * Check if an executable command is available in the current environment PATH
   */
  public static isToolchainAvailable(cmd: string): boolean {
    // If cmd is git, npm, node - we know they exist
    if (['git', 'npm', 'node'].includes(cmd)) return true;
    try {
      const { execSync } = require('child_process');
      execSync(`command -v ${cmd}`, { stdio: 'ignore' });
      return true;
    } catch {
      return false;
    }
  }

  /**
   * Analyzes an unpacked repository directory to identify toolchains, test runners, and contribution rules.
   */
  public static analyzeRepository(repoDir: string): RepoAnalysisResult {
    const files = new Set(fs.existsSync(repoDir) ? fs.readdirSync(repoDir) : []);

    let runtime: RepoAnalysisResult['runtime'] = 'unknown';
    let packageManager: RepoAnalysisResult['packageManager'] = 'unknown';
    let testCommand: RepoAnalysisResult['testCommand'] = { cmd: 'git', args: ['status'] };
    let installCommand: RepoAnalysisResult['installCommand'];
    let buildCommand: RepoAnalysisResult['buildCommand'];
    let lintCommand: RepoAnalysisResult['lintCommand'];
    let typecheckCommand: RepoAnalysisResult['typecheckCommand'];

    // 1. Node / JavaScript / TypeScript Ecosystem
    if (files.has('package.json')) {
      runtime = 'node';
      packageManager = 'npm';
      if (files.has('bun.lockb') || files.has('bun.lock')) packageManager = 'bun';
      else if (files.has('pnpm-lock.yaml')) packageManager = 'pnpm';
      else if (files.has('yarn.lock')) packageManager = 'yarn';

      if (packageManager === 'pnpm') {
        installCommand = { cmd: 'pnpm', args: ['install', '--no-frozen-lockfile'] };
      } else if (packageManager === 'yarn') {
        installCommand = { cmd: 'yarn', args: ['install'] };
      } else if (packageManager === 'bun') {
        installCommand = { cmd: 'bun', args: ['install'] };
      } else {
        installCommand = { cmd: 'npm', args: ['install'] };
      }

      try {
        const pkgJsonPath = path.join(repoDir, 'package.json');
        const pkgData = JSON.parse(fs.readFileSync(pkgJsonPath, 'utf8'));
        const scripts = pkgData.scripts || {};

        if (scripts.test) {
          testCommand = { cmd: packageManager, args: ['test'] };
        } else if (scripts['test:unit']) {
          testCommand = { cmd: packageManager, args: ['run', 'test:unit'] };
        } else if (scripts['format:check']) {
          testCommand = { cmd: packageManager, args: ['run', 'format:check'] };
        } else if (scripts.typecheck || scripts['type-check']) {
          testCommand = { cmd: packageManager, args: ['run', scripts.typecheck ? 'typecheck' : 'type-check'] };
        } else if (scripts.build) {
          testCommand = { cmd: packageManager, args: ['run', 'build'] };
        } else {
          testCommand = { cmd: 'git', args: ['status'] };
        }

        if (scripts.build) {
          buildCommand = { cmd: packageManager, args: ['run', 'build'] };
        }
        if (scripts.lint) {
          lintCommand = { cmd: packageManager, args: ['run', 'lint'] };
        } else if (scripts['format:check']) {
          lintCommand = { cmd: packageManager, args: ['run', 'format:check'] };
        }
        if (scripts.typecheck || scripts['type-check']) {
          typecheckCommand = { cmd: packageManager, args: ['run', scripts.typecheck ? 'typecheck' : 'type-check'] };
        }
      } catch {
        // Fallback to default npm test
      }
    }
    // 2. Python Ecosystem
    else if (files.has('pyproject.toml') || files.has('setup.py') || files.has('requirements.txt') || files.has('Pipfile')) {
      runtime = 'python';
      packageManager = files.has('poetry.lock') ? 'poetry' : 'pip';
      testCommand = { cmd: 'pytest', args: ['-v'] };
      lintCommand = { cmd: 'ruff', args: ['check', '.'] };
    }
    // 3. Go Ecosystem
    else if (files.has('go.mod') || Array.from(files).some(f => f.endsWith('.go'))) {
      runtime = 'go';
      packageManager = 'go';
      testCommand = { cmd: 'go', args: ['test', '-v', './...'] };
      buildCommand = { cmd: 'go', args: ['build', './...'] };
    }
    // 4. Rust Ecosystem
    else if (files.has('Cargo.toml')) {
      runtime = 'rust';
      packageManager = 'cargo';
      testCommand = { cmd: 'cargo', args: ['test'] };
      buildCommand = { cmd: 'cargo', args: ['build'] };
      typecheckCommand = { cmd: 'cargo', args: ['check'] };
    }

    // Contribution Guidelines and Requirements
    let hasContributingGuide = false;
    let contributingGuideSnippet: string | undefined;
    let hasDcoRequirement = false;
    let hasClaRequirement = false;

    const contributingFiles = ['CONTRIBUTING.md', 'CONTRIBUTING', 'contributing.md', '.github/CONTRIBUTING.md'];
    for (const cf of contributingFiles) {
      const fullPath = path.join(repoDir, cf);
      if (fs.existsSync(fullPath)) {
        hasContributingGuide = true;
        try {
          const content = fs.readFileSync(fullPath, 'utf8');
          contributingGuideSnippet = content.slice(0, 1500);
          const lower = content.toLowerCase();
          if (lower.includes('dco') || lower.includes('developer certificate of origin') || lower.includes('signed-off-by')) {
            hasDcoRequirement = true;
          }
          if (lower.includes('cla') || lower.includes('contributor license agreement')) {
            hasClaRequirement = true;
          }
        } catch {
          // ignore
        }
        break;
      }
    }

    // PR Template
    let prTemplateSnippet: string | undefined;
    const prTemplateFiles = [
      '.github/PULL_REQUEST_TEMPLATE.md',
      '.github/PULL_REQUEST_TEMPLATE/pull_request_template.md',
      'PULL_REQUEST_TEMPLATE.md',
    ];
    for (const ptf of prTemplateFiles) {
      const fullPath = path.join(repoDir, ptf);
      if (fs.existsSync(fullPath)) {
        try {
          prTemplateSnippet = fs.readFileSync(fullPath, 'utf8').slice(0, 1000);
        } catch {
          // ignore
        }
        break;
      }
    }

    // Check toolchain availability
    const requiredBinary = testCommand.cmd;
    const toolchainAvailable = this.isToolchainAvailable(requiredBinary);
    const missingToolchainMessage = !toolchainAvailable
      ? `Required toolchain binary '${requiredBinary}' is not installed for ${runtime} ecosystem.`
      : undefined;

    return {
      runtime,
      packageManager,
      testCommand,
      installCommand,
      buildCommand,
      lintCommand,
      typecheckCommand,
      toolchainAvailable,
      missingToolchainMessage,
      hasContributingGuide,
      contributingGuideSnippet,
      hasDcoRequirement,
      hasClaRequirement,
      prTemplateSnippet,
    };
  }
}
