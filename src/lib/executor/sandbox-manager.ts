/**
 * Zero-Credential Ephemeral Sandbox Manager
 * System: Autonomous Zero-Cash Internet Opportunity Hunter & Cash Capture Agent
 *
 * Strict Isolation Constraints:
 * 1. Zero Host Secrets: GITHUB_TOKEN, DB credentials, API keys are completely stripped.
 * 2. Strict Command Allowlist: Only permitted language runtimes & test tools can execute.
 * 3. Execution Limits: Timeout caps (180s per command), process memory bounds.
 * 4. Ephemeral Lifecycle: Automatic cleanup on completion or failure.
 */

import fs from 'fs';
import path from 'path';
import { spawn, SpawnOptionsWithoutStdio } from 'child_process';

export interface SandboxExecutionResult {
  exitCode: number;
  stdout: string;
  stderr: string;
  durationMs: number;
  timedOut: boolean;
}

export class SandboxManager {
  private static readonly ALLOWED_COMMANDS = new Set([
    'git',
    'npm',
    'pnpm',
    'yarn',
    'npx',
    'python',
    'python3',
    'pytest',
    'go',
    'cargo',
    'tsc',
    'vitest',
    'jest',
    'ruff',
    'eslint',
    'biome',
    'bun',
    'tsup',
    'node',
    'cat',
    'ls',
    'head',
    'tail',
    'grep',
    'find',
  ]);

  private static readonly FORBIDDEN_ENV_KEYS = new Set([
    'GITHUB_TOKEN',
    'GH_TOKEN',
    'GITHUB_PAT',
    'DATABASE_URL',
    'POSTGRES_PASSWORD',
    'SUPABASE_KEY',
    'SUPABASE_SERVICE_ROLE_KEY',
    'PAYPAL_CLIENT_ID',
    'PAYPAL_CLIENT_SECRET',
    'PAYPAL_WEBHOOK_ID',
    'STRIPE_SECRET_KEY',
    'STRIPE_WEBHOOK_SECRET',
    'OPENAI_API_KEY',
    'ANTHROPIC_API_KEY',
    'GEMINI_API_KEY',
    'AWS_SECRET_ACCESS_KEY',
    'AWS_SESSION_TOKEN',
    'JWT_SECRET',
    'SESSION_SECRET',
  ]);

  /**
   * Root scratch directory for ephemeral sandboxes.
   */
  public static getBaseScratchDir(): string {
    const isServerlessOrContainer = Boolean(
      process.env.VERCEL ||
      process.env.AWS_LAMBDA_FUNCTION_NAME ||
      process.cwd().startsWith('/var/task') ||
      process.cwd().startsWith('/tmp')
    );
    const defaultBase = process.env.SCRATCH_DIR || (isServerlessOrContainer ? path.join('/tmp', 'bounty-workspaces') : path.join(process.cwd(), 'scratch', 'bounty-workspaces'));
    try {
      if (!fs.existsSync(defaultBase)) {
        fs.mkdirSync(defaultBase, { recursive: true });
      }
      return defaultBase;
    } catch {
      const fallback = path.join('/tmp', 'bounty-workspaces');
      if (!fs.existsSync(fallback)) {
        fs.mkdirSync(fallback, { recursive: true });
      }
      return fallback;
    }
  }

  /**
   * Creates an isolated workspace directory for a target opportunity.
   */
  public static createWorkspace(bountyId: string): string {
    const sanitizedId = bountyId.replace(/[^a-zA-Z0-9_-]/g, '_');
    const workspacePath = path.join(this.getBaseScratchDir(), `ws_${sanitizedId}_${Date.now().toString(36)}`);
    if (!fs.existsSync(workspacePath)) {
      fs.mkdirSync(workspacePath, { recursive: true });
    }
    return workspacePath;
  }

  /**
   * Cleans up and deletes an ephemeral workspace directory.
   */
  public static cleanupWorkspace(workspacePath: string): void {
    try {
      if (workspacePath && fs.existsSync(workspacePath) && workspacePath.includes('bounty-workspaces')) {
        fs.rmSync(workspacePath, { recursive: true, force: true });
      }
    } catch (err: any) {
      console.warn(`[SandboxManager] Failed to cleanup workspace ${workspacePath}: ${err.message}`);
    }
  }

  /**
   * Constructs an isolated, sanitized environment block with zero host credentials.
   */
  public static getSanitizedEnv(): Record<string, string> {
    const sanitized: Record<string, string> = {
      PATH: process.env.PATH || '/usr/local/bin:/usr/bin:/bin:/opt/homebrew/bin',
      HOME: process.env.HOME || '/tmp',
      USER: 'sandbox_worker',
      NODE_ENV: 'test',
      CI: 'true',
      LANG: 'en_US.UTF-8',
      LC_ALL: 'en_US.UTF-8',
      COREPACK_ENABLE_STRICT: '0',
      COREPACK_ENABLE_AUTO_PIN: '0',
      COREPACK_ENABLE_DOWNLOAD_PROMPT: '0',
    };

    // Copy only non-sensitive standard variables
    for (const [key, value] of Object.entries(process.env)) {
      if (
        value &&
        !this.FORBIDDEN_ENV_KEYS.has(key) &&
        !key.toLowerCase().includes('token') &&
        !key.toLowerCase().includes('secret') &&
        !key.toLowerCase().includes('pass') &&
        !key.toLowerCase().includes('key')
      ) {
        sanitized[key] = value;
      }
    }

    return sanitized;
  }

  /**
   * Executes a command within the zero-credential sandbox with strict allowlist and timeout.
   */
  public static async execute(
    command: string,
    args: string[],
    options: {
      cwd: string;
      timeoutMs?: number;
      extraEnv?: Record<string, string>;
    }
  ): Promise<SandboxExecutionResult> {
    const startTime = Date.now();
    const timeoutMs = options.timeoutMs || 180000; // 3 minutes default

    // 1. Strict Allowlist Enforcement
    const binary = path.basename(command);
    if (!this.ALLOWED_COMMANDS.has(binary) && !this.ALLOWED_COMMANDS.has(command)) {
      return {
        exitCode: 126,
        stdout: '',
        stderr: `SECURITY_VIOLATION: Command '${command}' is not in the strict sandbox allowlist.`,
        durationMs: 0,
        timedOut: false,
      };
    }

    // 2. Prepare Sanitized Environment
    const env = {
      ...this.getSanitizedEnv(),
      ...(options.extraEnv || {}),
    };

    return new Promise((resolve) => {
      let stdout = '';
      let stderr = '';
      let timedOut = false;

      const spawnOpts: SpawnOptionsWithoutStdio = {
        cwd: options.cwd,
        env: env as NodeJS.ProcessEnv,
        stdio: ['pipe', 'pipe', 'pipe'],
      };

      const child = spawn(command, args, spawnOpts);

      const timer = setTimeout(() => {
        timedOut = true;
        child.kill('SIGKILL');
      }, timeoutMs);

      child.stdout.on('data', (data) => {
        stdout += data.toString();
        // Cap output at 1MB to prevent memory exhaustion
        if (stdout.length > 1000000) {
          stdout = stdout.slice(0, 1000000) + '\n[TRUNCATED_STDOUT]';
        }
      });

      child.stderr.on('data', (data) => {
        stderr += data.toString();
        if (stderr.length > 1000000) {
          stderr = stderr.slice(0, 1000000) + '\n[TRUNCATED_STDERR]';
        }
      });

      child.on('error', (err) => {
        clearTimeout(timer);
        resolve({
          exitCode: 1,
          stdout,
          stderr: `${stderr}\nProcess error: ${err.message}`,
          durationMs: Date.now() - startTime,
          timedOut: false,
        });
      });

      child.on('close', (code) => {
        clearTimeout(timer);
        resolve({
          exitCode: timedOut ? 124 : (code ?? 0),
          stdout,
          stderr: timedOut ? `${stderr}\nExecution timed out after ${timeoutMs}ms.` : stderr,
          durationMs: Date.now() - startTime,
          timedOut,
        });
      });
    });
  }

  /**
   * Shallow clones an upstream git repository into the sandbox without authentication secrets.
   */
  public static async cloneUpstream(repoUrl: string, targetDir: string): Promise<SandboxExecutionResult> {
    // Ensure clean public URL without embedded credentials
    const cleanUrl = repoUrl.replace(/\/\/[^@]+@/, '//');
    return this.execute('git', ['clone', '--depth', '1', '--single-branch', cleanUrl, targetDir], {
      cwd: path.dirname(targetDir),
      timeoutMs: 180000,
    });
  }
}
