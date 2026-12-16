/**
 * Dynamic Model Router with Live Health Probes & Circuit Breakers
 * System: Autonomous Zero-Cash Internet Opportunity Hunter & Cash Capture Agent
 *
 * Directives:
 * 1. Primary Coding: gemini-3.8-flash (GA, optimized for software engineering & autonomous agents)
 * 2. Fast Fallback: gemini-3.7-flash
 * 3. Secondary Fallback: gemini-3.6-flash
 * 4. Deep Escalation / Critic: gemini-3.1-pro-preview
 * 5. Dynamic Health Probes: live verification before allocating heavy jobs
 * 6. Circuit breaker per model: auto-trips on consecutive errors and bypasses degraded models
 */

export interface ModelPricing {
  inputPer1M: number;
  outputPer1M: number;
}

export interface ModelHealthState {
  healthy: boolean;
  lastChecked: number;
  consecutiveFailures: number;
  lastError?: string;
  circuitBreakerUntil?: number;
}

export type ModelTier = 'coding' | 'critic' | 'fast';

export interface ModelErrorClassification {
  action: 'BACKOFF' | 'DISABLE_MODEL' | 'FATAL_AUTH' | 'CIRCUIT_BREAKER' | 'RETRY';
  retryAfterMs?: number;
  status?: number;
  reason: string;
}

export class ModelRouter {
  // Production pricing table (as of Sept 2026 introductory & GA rates)
  public static readonly PRICING: Record<string, ModelPricing> = {
    'gemini-3.8-flash': { inputPer1M: 0.75, outputPer1M: 3.75 },
    'gemini-3.7-flash': { inputPer1M: 0.75, outputPer1M: 3.75 },
    'gemini-3.6-flash': { inputPer1M: 0.15, outputPer1M: 0.60 },
    'gemini-3.5-flash': { inputPer1M: 0.15, outputPer1M: 0.60 },
    'gemini-3.5-flash-lite': { inputPer1M: 0.075, outputPer1M: 0.30 },
    'gemini-3.1-flash-lite': { inputPer1M: 0.075, outputPer1M: 0.30 },
    'gemini-3.1-pro-preview': { inputPer1M: 1.25, outputPer1M: 10.00 },
  };

  // Primary model tiers: Prioritizes active, verified paid-tier Gemini 3.x models
  private static readonly FAST_TIER = [
    'gemini-3.5-flash-lite',
    'gemini-3.5-flash',
    'gemini-3.6-flash',
  ];

  private static readonly CODING_TIER = [
    'gemini-3.6-flash',
    'gemini-3.5-flash',
    'gemini-3.5-flash-lite',
    'gemini-3.8-flash',
    'gemini-3.7-flash',
  ];

  private static readonly CRITIC_TIER = [
    'gemini-3.6-flash',
    'gemini-3.5-flash',
    'gemini-3.1-pro-preview',
    'gemini-3.8-flash',
  ];

  // In-memory health cache
  private static healthRegistry = new Map<string, ModelHealthState>();
  private static readonly HEALTH_TTL_MS = 5 * 60 * 1000; // 5 minutes
  private static readonly CIRCUIT_BREAKER_COOLDOWN_MS = 3 * 60 * 1000; // 3 minutes cooldown

  /**
   * Returns healthy, prioritized candidate models for a given execution tier.
   */
  public static getCandidateModels(tier: ModelTier = 'coding', requestedModel?: string): string[] {
    const basePool =
      tier === 'critic'
        ? this.CRITIC_TIER
        : tier === 'fast'
        ? this.FAST_TIER
        : this.CODING_TIER;
    const initialList = requestedModel ? [requestedModel, ...basePool] : basePool;
    const unique = Array.from(new Set(initialList));

    const now = Date.now();
    const available = unique.filter((model) => {
      const state = this.healthRegistry.get(model);
      if (!state) return true;
      if (state.circuitBreakerUntil && now < state.circuitBreakerUntil) {
        return false; // Circuit breaker active
      }
      return true;
    });

    return available.length > 0 ? available : unique;
  }

  /**
   * Computes the estimated cost in USD for token consumption.
   */
  public static calculateCost(model: string, promptTokens: number, completionTokens: number): number {
    const pricing = this.PRICING[model] || this.PRICING['gemini-3.8-flash'];
    const inputCost = (promptTokens / 1_000_000) * pricing.inputPer1M;
    const outputCost = (completionTokens / 1_000_000) * pricing.outputPer1M;
    return Number((inputCost + outputCost).toFixed(6));
  }

  /**
   * Records a successful execution for a model, resetting failure counts.
   */
  public static recordSuccess(model: string): void {
    const state = this.healthRegistry.get(model) || {
      healthy: true,
      lastChecked: Date.now(),
      consecutiveFailures: 0,
    };
    state.healthy = true;
    state.consecutiveFailures = 0;
    state.lastChecked = Date.now();
    state.circuitBreakerUntil = undefined;
    this.healthRegistry.set(model, state);
  }

  /**
   * Classifies an execution or API error into actionable router behavior (P0-5).
   */
  public static classifyError(error: Error | string | any, status?: number): ModelErrorClassification {
    const msg = (typeof error === 'string' ? error : (error?.message || String(error))).toLowerCase();
    const effectiveStatus = status || (typeof error?.status === 'number' ? error.status : undefined);

    if (effectiveStatus === 429 || msg.includes('429') || msg.includes('resourceexhausted') || msg.includes('quota exceeded') || msg.includes('rate limit')) {
      return {
        action: 'BACKOFF',
        status: 429,
        retryAfterMs: 65000,
        reason: 'QUOTA_EXCEEDED_RATE_LIMIT',
      };
    }

    if (effectiveStatus === 404 || msg.includes('404') || msg.includes('not found') || msg.includes('decommissioned')) {
      return {
        action: 'DISABLE_MODEL',
        status: 404,
        reason: 'MODEL_NOT_FOUND_OR_DEPRECATED',
      };
    }

    if (effectiveStatus === 401 || effectiveStatus === 403 || msg.includes('401') || msg.includes('403') || msg.includes('unauthenticated') || msg.includes('permission_denied') || msg.includes('invalid api key')) {
      return {
        action: 'FATAL_AUTH',
        status: effectiveStatus || 401,
        reason: 'FATAL_AUTHENTICATION_ERROR',
      };
    }

    if (effectiveStatus === 500 || effectiveStatus === 503 || msg.includes('500') || msg.includes('503') || msg.includes('unavailable') || msg.includes('deadline_exceeded') || msg.includes('internal error')) {
      return {
        action: 'CIRCUIT_BREAKER',
        status: effectiveStatus || 503,
        retryAfterMs: 180000,
        reason: 'TRANSIENT_SERVER_ERROR',
      };
    }

    return {
      action: 'RETRY',
      retryAfterMs: 5000,
      reason: 'TRANSIENT_UNKNOWN_ERROR',
    };
  }

  /**
   * Records an execution failure with classified error semantics (P0-5).
   */
  public static recordFailure(model: string, errorMsg: string, status?: number): void {
    const state = this.healthRegistry.get(model) || {
      healthy: true,
      lastChecked: Date.now(),
      consecutiveFailures: 0,
    };

    state.consecutiveFailures += 1;
    state.lastError = errorMsg;
    state.lastChecked = Date.now();

    const classification = this.classifyError(errorMsg, status);

    if (classification.action === 'DISABLE_MODEL') {
      // Decommissioned or unknown model: permanently disable for process lifetime
      state.healthy = false;
      state.circuitBreakerUntil = Date.now() + 24 * 60 * 60 * 1000;
      console.warn(`[ModelRouter] Model ${model} returned 404 (Not Found / Decommissioned). Disabled permanently.`);
    } else if (classification.action === 'FATAL_AUTH') {
      // Authentication or permission fatal error
      state.healthy = false;
      state.circuitBreakerUntil = Date.now() + 60 * 60 * 1000;
      console.error(`[ModelRouter] FATAL AUTH ERROR for ${model} (${classification.status}): ${errorMsg.slice(0, 150)}`);
    } else if (classification.action === 'BACKOFF') {
      // Quota / Rate-limit window: backoff for 65 seconds
      state.healthy = false;
      state.circuitBreakerUntil = Date.now() + (classification.retryAfterMs || 65000);
      console.warn(`[ModelRouter] Quota rate limit (429) for ${model}. Backing off for 65s.`);
    } else if (state.consecutiveFailures >= 2 || classification.action === 'CIRCUIT_BREAKER') {
      // 5xx or transient errors: trip for 3 minutes
      state.healthy = false;
      state.circuitBreakerUntil = Date.now() + this.CIRCUIT_BREAKER_COOLDOWN_MS;
      console.warn(`[ModelRouter] Circuit breaker TRIPPED for ${model} (${state.consecutiveFailures} consecutive failures). Bypassing for 3m.`);
    }

    this.healthRegistry.set(model, state);
  }

  /**
   * Live health probe: verifies API key and endpoint responsiveness with a tiny generation.
   */
  public static async probeModel(model: string, apiKey: string): Promise<boolean> {
    const now = Date.now();
    const state = this.healthRegistry.get(model);
    if (state && state.healthy && now - state.lastChecked < this.HEALTH_TTL_MS) {
      return true;
    }

    try {
      const url = `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${apiKey}`;
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 8000);

      const res = await fetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          contents: [{ parts: [{ text: 'HEALTH_CHECK' }] }],
          generationConfig: { maxOutputTokens: 5, temperature: 0.0 },
        }),
        signal: controller.signal,
      });

      clearTimeout(timer);

      if (res.ok) {
        this.recordSuccess(model);
        return true;
      } else {
        const errText = await res.text();
        this.recordFailure(model, errText.slice(0, 200), res.status);
        return false;
      }
    } catch (err: any) {
      this.recordFailure(model, err.message);
      return false;
    }
  }
}
