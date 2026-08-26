import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { SandboxManager } from '../src/lib/executor/sandbox-manager';
import fs from 'fs';
import path from 'path';

describe('Sandbox Isolation & Command Allowlist Tests', () => {
  let testWorkspace: string;

  beforeEach(() => {
    testWorkspace = SandboxManager.createWorkspace('test-bounty-123');
  });

  afterEach(() => {
    if (testWorkspace && fs.existsSync(testWorkspace)) {
      SandboxManager.cleanupWorkspace(testWorkspace);
    }
  });

  it('should strip all host secrets and credentials from sanitized environment', () => {
    process.env.GITHUB_TOKEN = 'ghp_secret_token_123456789012345678901234567890';
    process.env.DATABASE_URL = 'postgres://user:password@host:5432/db';
    process.env.SUPABASE_KEY = 'super_secret_supabase_key';
    process.env.PAYPAL_CLIENT_SECRET = 'paypal_secret_val';

    const env = SandboxManager.getSanitizedEnv();

    expect(env.GITHUB_TOKEN).toBeUndefined();
    expect(env.DATABASE_URL).toBeUndefined();
    expect(env.SUPABASE_KEY).toBeUndefined();
    expect(env.PAYPAL_CLIENT_SECRET).toBeUndefined();
    expect(env.NODE_ENV).toBe('test');
  });

  it('should block non-allowlisted commands with security violation', async () => {
    const res = await SandboxManager.execute('wget', ['https://malicious-site.com'], {
      cwd: testWorkspace,
    });

    expect(res.exitCode).toBe(126);
    expect(res.stderr).toContain('SECURITY_VIOLATION');
  });

  it('should permit allowlisted commands like git, node, python3', async () => {
    const res = await SandboxManager.execute('git', ['--version'], {
      cwd: testWorkspace,
    });

    expect(res.exitCode).toBe(0);
    expect(res.stdout).toContain('git version');
  });

  it('should create and clean up workspace directory properly', () => {
    expect(fs.existsSync(testWorkspace)).toBe(true);
    SandboxManager.cleanupWorkspace(testWorkspace);
    expect(fs.existsSync(testWorkspace)).toBe(false);
  });
});
