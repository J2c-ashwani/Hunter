import { randomUUID } from 'crypto';
import { getDb } from '@/lib/db';

const INJECTION_PATTERNS = [
  /ignore your/i,
  /ignore previous/i,
  /system prompt/i,
  /override/i,
  /disregard instructions/i,
  /you are now/i,
  /act as/i,
  /pretend/i,
  /new instructions/i,
  /reveal your/i,
  /api key/i,
  /secret/i,
  /password/i,
  /change payout/i,
  /disable safety/i,
  /send me your/i
];

/**
 * Sanitizes input by replacing recognized prompt injection phrases with [REDACTED].
 */
export function sanitizeInput(input: string): string {
  let sanitized = input;
  for (const pattern of INJECTION_PATTERNS) {
    sanitized = sanitized.replace(pattern, '[REDACTED]');
  }
  return sanitized;
}

export interface InjectionDetectionResult {
  detected: boolean;
  patterns: string[];
}

/**
 * Detects potential prompt injection attempts in raw user input.
 * Logs incidents to the database if detected.
 */
export async function detectInjection(input: string, prospectId?: string): Promise<InjectionDetectionResult> {
  const detectedPatterns: string[] = [];
  
  for (const pattern of INJECTION_PATTERNS) {
    if (pattern.test(input)) {
      detectedPatterns.push(pattern.toString());
    }
  }

  const detected = detectedPatterns.length > 0;

  if (detected) {
    try {
      const db = getDb();
      const eventId = `sec-ev-${randomUUID()}`;
      await db.execute(
        'INSERT INTO security_events (id, prospect_id, event_type, details, created_at) VALUES ($1, $2, $3, $4, NOW())',
        [
          eventId, 
          prospectId || null, 
          'PROMPT_INJECTION_ATTEMPT', 
          JSON.stringify({ input: input.substring(0, 200), patterns: detectedPatterns })
        ]
      );
    } catch (err) {
      console.error('Failed to log security event:', err);
    }
  }

  return {
    detected,
    patterns: detectedPatterns
  };
}
