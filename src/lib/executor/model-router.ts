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

export class ModelRouter {
  // Production pricing table (as of Sept 2026 introductory & GA rates)
  public static readonly PRICING: Record<string, ModelPricing> = {
    'gemini-3.8-flash': { inputPer1M: 0.75, outputPer1M: 3.75 },
    'gemini-3.7-flash': { inputPer1M: 0.75, outputPer1M: 3.75 },
    'gemini-3.6-flash': { inputPer1M: 0.15, outputPer1M: 0.60 },
    'gemini-3.5-flash': { inputPer1M: 0.15, outputPer1M: 0.60 },
    'gemini-3.1-pro-preview': { inputPer1M: 1.25, outputPer1M: 10.00 },
  };

  // Primary model tiers
  private static readonly CODING_TIER = [
    'gemini-3.8-flash',
    'gemini-3.7-flash',
    'gemini-3.6-flash',
    'gemini-3.5-flash',
  ];

  private static readonly CRITIC_TIER = [
    'gemini-3.1-pro-preview',
    'gemini-3.8-flash',
    'gemini-3.7-flash',
  ];

  // In-memory health cache
  private static healthRegistry = new Map<string, ModelHealthState>();
  private static readonly HEALTH_TTL_MS = 5 * 60 * 1000; // 5 minutes
  private static readonly CIRCUIT_BREAKER_COOLDOWN_MS = 3 * 60 * 1000; // 3 minutes cooldown

  /**
   * Returns healthy, prioritized candidate models for a given execution tier.
   */
  public static getCandidateModels(tier: ModelTier = 'coding', requestedModel?: string): string[] {
    const basePool = tier === 'critic' ? this.CRITIC_TIER : this.CODING_TIER;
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
   * Records an execution failure. Trips circuit breaker if threshold exceeded.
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

    // Fast trip on fatal errors (404 model removed, 403 denied) or 2+ consecutive rate limits
    if (status === 404 || status === 403 || state.consecutiveFailures >= 2) {
      state.healthy = false;
      state.circuitBreakerUntil = Date.now() + this.CIRCUIT_BREAKER_COOLDOWN_MS;
      console.warn(`[ModelRouter] Circuit breaker TRIPPED for ${model} (${state.consecutiveFailures} failures, status ${status}). Bypassing for 3m.`);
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
