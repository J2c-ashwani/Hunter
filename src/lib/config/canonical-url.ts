/**
 * Canonical Public API Base URL Helper
 * System: Autonomous Revenue Operating System
 *
 * Centralizes the resolution of the public gateway URL for machine-payable
 * endpoints, discovery manifests, and x402 challenge payloads.
 *
 * Precedence:
 * 1. process.env.PUBLIC_API_BASE_URL
 * 2. process.env.NEXT_PUBLIC_APP_URL
 * 3. Fallback: 'https://hunter-eight-ashy.vercel.app'
 */

export function getCanonicalBaseUrl(): string {
  const url =
    process.env.PUBLIC_API_BASE_URL ||
    process.env.NEXT_PUBLIC_APP_URL ||
    'https://hunter-eight-ashy.vercel.app';

  return url.trim().replace(/\/+$/, '');
}
