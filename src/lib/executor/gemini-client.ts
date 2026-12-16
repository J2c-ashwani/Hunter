/**
 * Gemini API Client (Thin HTTP, No SDK Dependency)
 * System: Autonomous Zero-Cash Internet Opportunity Hunter & Cash Capture Agent
 *
 * Responsibilities:
 * 1. Calls Google Gemini REST API for code generation.
 * 2. Uses GEMINI_API_KEY from host environment (NEVER from sandbox).
 * 3. Enforces timeout, token limits, and cost tracking.
 * 4. Supports model escalation: gemini-2.5-flash → gemini-2.5-pro.
 */

import { ModelRouter, ModelTier } from './model-router';
import { CostGovernor, AiOperationType } from '../engine/cost-governor';

export interface GeminiRequestOptions {
  model?: 'gemini-3.8-flash' | 'gemini-3.7-flash' | 'gemini-3.6-flash' | 'gemini-3.5-flash-lite' | 'gemini-3.1-pro-preview' | string;
  tier?: ModelTier;
  maxOutputTokens?: number;
  temperature?: number;
  timeoutMs?: number;
  maxCostBudgetUsd?: number;
  operation?: AiOperationType;
  opportunityId?: string;
}

export interface GeminiResponse {
  success: boolean;
  text: string;
  model: string;
  promptTokens: number;
  completionTokens: number;
  estimatedCostUsd: number;
  error?: string;
  durationMs: number;
}

export class GeminiClient {
  // Approximate cost per 1M tokens (as of 2026)
  private static readonly COST_PER_1M_INPUT: Record<string, number> = {
    'gemini-3.6-flash': 0.15,
    'gemini-2.5-flash': 0.15,
    'gemini-2.5-pro': 1.25,
    'gemini-3.1-pro-preview': 1.25,
  };
  private static readonly COST_PER_1M_OUTPUT: Record<string, number> = {
    'gemini-3.6-flash': 0.60,
    'gemini-2.5-flash': 0.60,
    'gemini-2.5-pro': 10.00,
    'gemini-3.1-pro-preview': 10.00,
  };

  // Dynamic pacing: paid tier uses 300ms interval; free tier enforces 4s safety buffer
  private static lastRequestTimestamp = 0;
  private static getMinRequestIntervalMs(): number {
    return process.env.GEMINI_TIER === 'paid' || process.env.GEMINI_PAID === 'true' ? 300 : 4000;
  }

  // Cumulative cost tracker for the current process lifetime
  private static cumulativeCostUsd = 0;
  private static readonly DEFAULT_MAX_COST_USD = 0.50;

  /**
   * Calculates a dynamic AI spend cap based on bounty value.
   * e.g., $20 bounty -> $0.50 cap; $50 bounty -> $1.00 cap; $100 bounty -> $2.00 cap.
   */
  public static calculateMaxBudget(bountyUsd: number, allowedCostPct = 0.02, absoluteCap = 5.0): number {
    if (!bountyUsd || bountyUsd <= 0) return 0.50;
    // Scale dynamically: min $0.50 floor for $5-$25 bounties, scales up to $2.00 for $100 bounties
    const scaled = Math.max(0.50, (bountyUsd / 100) * 2.0);
    return Math.min(absoluteCap, Number(scaled.toFixed(2)));
  }

  public static getCumulativeCost(): number {
    return this.cumulativeCostUsd;
  }

  public static resetCostTracker(): void {
    this.cumulativeCostUsd = 0;
  }

  /**
   * Calls Gemini API with a text prompt and returns the generated response.
   */
  public static async generateContent(
    prompt: string,
    options: GeminiRequestOptions = {}
  ): Promise<GeminiResponse> {
    const startTime = Date.now();
    const model = options.model || (options.tier === 'fast' ? 'gemini-3.5-flash-lite' : 'gemini-3.6-flash');
    const maxOutputTokens = options.maxOutputTokens || 8192;
    const temperature = options.temperature ?? 0.2;
    const timeoutMs = options.timeoutMs || 120000;
    const budgetCap = options.maxCostBudgetUsd || this.DEFAULT_MAX_COST_USD;

    // 1. Per-bounty / per-call local cost guard
    if (this.cumulativeCostUsd >= budgetCap) {
      return {
        success: false,
        text: '',
        model,
        promptTokens: 0,
        completionTokens: 0,
        estimatedCostUsd: 0,
        error: `COST_LIMIT_EXCEEDED: Cumulative API spend ($${this.cumulativeCostUsd.toFixed(4)}) exceeds per-bounty cap ($${budgetCap.toFixed(2)}).`,
        durationMs: Date.now() - startTime,
      };
    }

    // 2. Global persistent daily & monthly burn cap guard (CostGovernor)
    const spendGuard = await CostGovernor.canSpend();
    if (!spendGuard.allowed) {
      return {
        success: false,
        text: '',
        model,
        promptTokens: 0,
        completionTokens: 0,
        estimatedCostUsd: 0,
        error: spendGuard.reason || 'GLOBAL_AI_BURN_CAP_EXCEEDED',
        durationMs: Date.now() - startTime,
      };
    }

    const geminiKey = process.env.GEMINI_API_KEY;
    const openaiKey = process.env.OPENAI_API_KEY;

    if (!geminiKey && !openaiKey) {
      return {
        success: false,
        text: '',
        model,
        promptTokens: 0,
        completionTokens: 0,
        estimatedCostUsd: 0,
        error: 'Neither GEMINI_API_KEY nor OPENAI_API_KEY is configured in host environment.',
        durationMs: Date.now() - startTime,
      };
    }

    // Prefer OpenAI if OPENAI_API_KEY is set, or if geminiKey is not set
    if (openaiKey && (!geminiKey || openaiKey.startsWith('sk-'))) {
      const openAiModel = model.includes('pro') ? 'gpt-4o' : 'gpt-4o-mini';
      try {
        const controller = new AbortController();
        const timer = setTimeout(() => controller.abort(), timeoutMs);

        const res = await fetch('https://api.openai.com/v1/chat/completions', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${openaiKey}`,
          },
          body: JSON.stringify({
            model: openAiModel,
            messages: [{ role: 'user', content: prompt }],
            temperature,
            max_tokens: maxOutputTokens,
          }),
          signal: controller.signal,
        });

        clearTimeout(timer);

        if (res.ok) {
          const data = await res.json();
          const text = data.choices?.[0]?.message?.content || '';
          const promptTokens = data.usage?.prompt_tokens || 0;
          const completionTokens = data.usage?.completion_tokens || 0;
          const estCost = (promptTokens / 1_000_000) * 0.15 + (completionTokens / 1_000_000) * 0.60;
          this.cumulativeCostUsd += estCost;
          await CostGovernor.recordSpend({
            provider: 'OPENAI',
            model: openAiModel,
            operation: options.operation || 'GENERAL',
            opportunityId: options.opportunityId,
            promptTokens,
            completionTokens,
            thoughtsTokens: 0,
            costUsd: estCost,
          });

          return {
            success: true,
            text,
            model: openAiModel,
            promptTokens,
            completionTokens,
            estimatedCostUsd: Number(estCost.toFixed(6)),
            durationMs: Date.now() - startTime,
          };
        }
      } catch (e: any) {
        // Fall back to Gemini if OpenAI fails
      }
    }

    // Dynamic multi-model candidate pool via ModelRouter
    const candidateModels = ModelRouter.getCandidateModels(options.tier, model);
    const primaryModel = candidateModels[0] || 'gemini-3.8-flash';

    const body = JSON.stringify({
      contents: [{ parts: [{ text: prompt }] }],
      generationConfig: {
        maxOutputTokens,
        temperature,
        responseMimeType: 'application/json',
      },
    });

    let lastErrorText = '';

    for (const currentModel of candidateModels) {
      const url = `https://generativelanguage.googleapis.com/v1beta/models/${currentModel}:generateContent?key=${geminiKey}`;

      try {
        // Pacing guard between consecutive requests
        const now = Date.now();
        const minInterval = this.getMinRequestIntervalMs();
        const elapsed = now - this.lastRequestTimestamp;
        if (elapsed < minInterval) {
          await new Promise((r) => setTimeout(r, minInterval - elapsed));
        }
        this.lastRequestTimestamp = Date.now();

        const controller = new AbortController();
        const timer = setTimeout(() => controller.abort(), timeoutMs);

        let res = await fetch(url, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body,
          signal: controller.signal,
        });

        // Fast retry for 429 (wait full minute bucket) / 503 on current model before falling back
        if (res.status === 429 || res.status === 503) {
          const waitSec = res.status === 429 ? 65 : 10;
          console.log(`[GeminiClient] Model ${currentModel} returned ${res.status}. Waiting ${waitSec}s for quota window to reset...`);
          await new Promise((r) => setTimeout(r, waitSec * 1000));
          this.lastRequestTimestamp = Date.now();
          res = await fetch(url, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body,
          });
        }

        clearTimeout(timer);

        if (!res.ok) {
          lastErrorText = await res.text();
          console.warn(`[GeminiClient] Model ${currentModel} failed with HTTP ${res.status}: ${lastErrorText.slice(0, 300)}. Trying next candidate model...`);
          ModelRouter.recordFailure(currentModel, lastErrorText, res.status);
          continue; // Try next candidate model in pool
        }

        const data = await res.json();

        // Extract text from response
        const candidate = data.candidates?.[0];
        const text = candidate?.content?.parts?.[0]?.text || '';

        // Extract token usage (including thoughtsTokenCount billed at output rates)
        const usage = data.usageMetadata || {};
        const promptTokens = usage.promptTokenCount || 0;
        const thoughtsTokens = usage.thoughtsTokenCount || 0;
        const candidateOutTokens = usage.candidatesTokenCount || 0;
        const totalTokens = usage.totalTokenCount || 0;
        const completionTokens = Math.max(
          candidateOutTokens + thoughtsTokens,
          totalTokens > promptTokens ? totalTokens - promptTokens : 0
        );

        // Calculate cost using ModelRouter pricing table & persist burn to ai_spend_ledger
        const estimatedCostUsd = ModelRouter.calculateCost(currentModel, promptTokens, completionTokens);
        this.cumulativeCostUsd += estimatedCostUsd;
        ModelRouter.recordSuccess(currentModel);
        await CostGovernor.recordSpend({
          provider: 'GEMINI',
          model: currentModel,
          operation: options.operation || 'GENERAL',
          opportunityId: options.opportunityId,
          promptTokens,
          completionTokens,
          thoughtsTokens,
          costUsd: estimatedCostUsd,
        });

        return {
          success: true,
          text,
          model: currentModel,
          promptTokens,
          completionTokens,
          estimatedCostUsd,
          durationMs: Date.now() - startTime,
        };
      } catch (err: any) {
        lastErrorText = err.message;
        console.warn(`[GeminiClient] Model ${currentModel} threw error: ${err.message}. Trying next model...`);
        ModelRouter.recordFailure(currentModel, err.message);
        continue;
      }
    }

    return {
      success: false,
      text: '',
      model: primaryModel,
      promptTokens: 0,
      completionTokens: 0,
      estimatedCostUsd: 0,
      error: `All candidate Gemini models exhausted. Last error: ${lastErrorText.slice(0, 500)}`,
      durationMs: Date.now() - startTime,
    };
  }
}
