/**
 * Zero-Trust Session & API Authentication Guard
 * System: Autonomous Zero-Cash Internet Opportunity Hunter & Cash Capture Agent
 * Enforces:
 * - Secure HTTP-only HMAC signed session cookies for Browser UI
 * - Header-based API Keys (OWNER_API_KEY, EMERGENCY_STOP_KEY, INTERNAL_WORKER_SECRET) for Server-to-Server
 */

import { NextRequest } from 'next/server';
import { createHmac, timingSafeEqual } from 'crypto';
import { getEnv } from '../config/env';

export const SESSION_COOKIE_NAME = '__session_pasteur_owner';
const SESSION_TTL_MS = 24 * 60 * 60 * 1000; // 24 hours

function constantTimeEquals(a: string, b: string): boolean {
  if (!a || !b) return false;
  const bufA = Buffer.from(a);
  const bufB = Buffer.from(b);
  if (bufA.length !== bufB.length) return false;
  return timingSafeEqual(bufA, bufB);
}

export interface AuthContext {
  authenticated: boolean;
  actor: 'OWNER_SESSION' | 'OWNER_API_KEY' | 'INTERNAL_WORKER' | 'EMERGENCY_CONTROL' | 'ANONYMOUS';
  error?: string;
}

/**
 * Generates an HMAC signature for a session payload
 */
export function signSession(ownerId: string, timestamp: number): string {
  const env = getEnv();
  const secret = env.AUTH_SECRET;
  const payload = `${ownerId}:${timestamp}`;
  const hmac = createHmac('sha256', secret).update(payload).digest('hex');
  return `${payload}.${hmac}`;
}

/**
 * Verifies an HMAC signed session cookie token
 */
export function verifySession(token: string): { valid: boolean; ownerId?: string } {
  if (!token) return { valid: false };

  try {
    const env = getEnv();
    const secret = env.AUTH_SECRET;
    const parts = token.split('.');
    if (parts.length !== 2) return { valid: false };

    const [payload, signature] = parts;
    const [ownerId, timestampStr] = payload.split(':');
    const timestamp = parseInt(timestampStr, 10);

    if (timestamp > Date.now() + 60000) {
      return { valid: false }; // Future timestamp (clock skew tolerance: 1 minute)
    }

    if (isNaN(timestamp) || Date.now() - timestamp > SESSION_TTL_MS) {
      return { valid: false }; // Expired session
    }

    const expectedHmac = createHmac('sha256', secret).update(payload).digest('hex');
    const sigBuffer = Buffer.from(signature, 'hex');
    const expectedBuffer = Buffer.from(expectedHmac, 'hex');

    if (sigBuffer.length !== expectedBuffer.length || !timingSafeEqual(sigBuffer, expectedBuffer)) {
      return { valid: false };
    }

    return { valid: true, ownerId };
  } catch (err) {
    return { valid: false };
  }
}

/**
 * Validates request authentication across session cookies, Bearer tokens, and dedicated API keys
 */
export function validateApiAuth(
  req: NextRequest,
  options?: {
    allowEmergencyKey?: boolean;
    allowWorkerSecret?: boolean;
  }
): AuthContext {
  const env = getEnv();

  // 1. Check Browser Session Cookie (Primary UI Authentication)
  const sessionCookie = req.cookies.get(SESSION_COOKIE_NAME)?.value;
  if (sessionCookie) {
    const sessionCheck = verifySession(sessionCookie);
    if (sessionCheck.valid) {
      return { authenticated: true, actor: 'OWNER_SESSION' };
    }
  }

  // 2. Check Authorization Header (Bearer <OWNER_API_KEY> or Bearer <AUTH_SECRET>)
  const authHeader = req.headers.get('authorization');
  if (authHeader?.startsWith('Bearer ')) {
    const token = authHeader.slice(7).trim();
    if (constantTimeEquals(token, env.OWNER_API_KEY) || constantTimeEquals(token, env.AUTH_SECRET)) {
      return { authenticated: true, actor: 'OWNER_API_KEY' };
    }
  }

  // 3. Check x-api-key Header (Server-to-Server)
  const apiKeyHeader = req.headers.get('x-api-key');
  if (apiKeyHeader && constantTimeEquals(apiKeyHeader, env.OWNER_API_KEY)) {
    return { authenticated: true, actor: 'OWNER_API_KEY' };
  }

  // 4. Check x-worker-secret Header (Internal Vercel <-> Render Worker Communication)
  if (options?.allowWorkerSecret) {
    const workerSecret = req.headers.get('x-worker-secret');
    if (workerSecret && constantTimeEquals(workerSecret, env.INTERNAL_WORKER_SECRET)) {
      return { authenticated: true, actor: 'INTERNAL_WORKER' };
    }
  }

  // 5. Check x-emergency-key Header (Dedicated 1-Click Atomic Emergency Stop)
  if (options?.allowEmergencyKey) {
    const emergencyKey = req.headers.get('x-emergency-key');
    if (emergencyKey && (constantTimeEquals(emergencyKey, env.EMERGENCY_STOP_KEY) || constantTimeEquals(emergencyKey, env.OWNER_API_KEY))) {
      return { authenticated: true, actor: 'EMERGENCY_CONTROL' };
    }
  }

  // In development / test environment, if running vitest, allow test keys
  if (process.env.NODE_ENV === 'test' || process.env.VITEST === 'true') {
    if (req.headers.get('x-test-auth') === 'true') {
      return { authenticated: true, actor: 'OWNER_API_KEY' };
    }
  }

  return {
    authenticated: false,
    actor: 'ANONYMOUS',
    error: 'UNAUTHORIZED: Authentication required. Provide valid session cookie or Authorization header.',
  };
}
