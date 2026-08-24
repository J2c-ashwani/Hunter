/**
 * Central Environment Configuration & Schema Validation
 * System: Autonomous Zero-Cash Internet Opportunity Hunter & Cash Capture Agent
 */

import { z } from 'zod';

export const envSchema = z.object({
  // 1. System & Deployment Environment
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  PORT: z.string().default('3000'),
  NEXT_PUBLIC_APP_URL: z.string().url().default('http://localhost:3000'),
  INTERNAL_WORKER_SECRET: z.string().min(16).default('internal-worker-secret-dev-32chars!!'),

  // 2. Database Infrastructure (PostgreSQL & SQLite)
  DATABASE_URL: z.string().optional(), // postgresql://user:pass@host:5432/dbname
  DB_SSL: z.enum(['true', 'false']).default('false'),
  DB_POOL_MAX: z.string().default('10'),

  // 3. Distributed Queue & State (Redis)
  REDIS_URL: z.string().optional(), // redis://default:pass@host:6379

  // 4. Security, Auth & Emergency Controls
  AUTH_SECRET: z.string().min(16).default('auth-secret-development-must-change-in-prod'),
  OWNER_API_KEY: z.string().default('dev-owner-key'),
  EMERGENCY_STOP_KEY: z.string().default('dev-emergency-key'),
  CRON_SECRET: z.string().default('dev-cron-secret'),

  // 5. AI Verification Engine
  GEMINI_API_KEY: z.string().optional(),
  OPENAI_API_KEY: z.string().optional(),
  AI_MODEL_NAME: z.string().default('gemini-2.0-flash'),

  // 6. External Discovery & Source Tokens
  GITHUB_TOKEN: z.string().optional(), // For GitHub Security Advisory rate limits & Sponsors API
  HACKERONE_API_TOKEN: z.string().optional(),
  HACKERONE_USERNAME: z.string().optional(),
  KAGGLE_USERNAME: z.string().optional(),
  KAGGLE_KEY: z.string().optional(),

  // 7. Payment Rails & Settlement Credentials
  PAYPAL_CLIENT_ID: z.string().optional(),
  PAYPAL_CLIENT_SECRET: z.string().optional(),
  PAYPAL_ENVIRONMENT: z.enum(['sandbox', 'live']).default('sandbox'),
  PAYPAL_WEBHOOK_ID: z.string().optional(),
  OWNER_FULL_NAME: z.string().default('Ashwani Kumar'),
  OWNER_PAYPAL_EMAIL: z.string().email().default('ashwani@fsidigital.ca'),
  OWNER_PAN_NUMBER: z.string().optional(),

  // 8. Observability & Monitoring
  SENTRY_DSN: z.string().optional(),
  LOG_LEVEL: z.enum(['debug', 'info', 'warn', 'error']).default('info'),
  ALERT_WEBHOOK_URL: z.string().url().optional(),

  // 9. Sales Engine Configuration
  SALES_PAYPAL_WEBHOOK_ID: z.string().optional(),
  SALES_ALERT_WEBHOOK_URL: z.string().url().optional(),
  SALES_AI_DAILY_BUDGET_USD: z.string().default('5'),
  SALES_EMAIL_API_KEY: z.string().optional(),
  SALES_EMAIL_PROVIDER: z.enum(['resend', 'brevo']).default('resend'),
});

export type EnvConfig = z.infer<typeof envSchema>;

let validatedEnv: EnvConfig | null = null;

export function getEnv(): EnvConfig {
  if (validatedEnv) return validatedEnv;

  const result = envSchema.safeParse(process.env);
  if (!result.success) {
    // In production, REFUSE to start with missing secrets
    if (process.env.NODE_ENV === 'production') {
      console.error('[FATAL] Production environment missing required secrets:', result.error.format());
      throw new Error('[FATAL] Production environment missing required secrets. Refusing to start with dev defaults. Fail closed.');
    }
    console.warn('[EnvConfig] Development environment validation warnings:', result.error.format());
    validatedEnv = envSchema.parse({
      ...process.env,
      NODE_ENV: process.env.NODE_ENV || 'development',
    });
  } else {
    validatedEnv = result.data;
  }

  return validatedEnv;
}
