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

export interface GeminiRequestOptions {
  model?: 'gemini-3.6-flash' | 'gemini-2.5-flash' | 'gemini-2.5-pro' | 'gemini-3.1-pro-preview' | string;
  maxOutputTokens?: number;
  temperature?: number;
  timeoutMs?: number;
  maxCostBudgetUsd?: number;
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

  // Free-tier pacing: enforce minimum interval between LLM calls to stay within 20 RPM free ceiling
  private static lastRequestTimestamp = 0;
  private static readonly MIN_REQUEST_INTERVAL_MS = 4000;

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
    const model = options.model || 'gemini-3.6-flash';
    const maxOutputTokens = options.maxOutputTokens || 8192;
    const temperature = options.temperature ?? 0.2;
    const timeoutMs = options.timeoutMs || 120000;
    const budgetCap = options.maxCostBudgetUsd || this.DEFAULT_MAX_COST_USD;

    // Cost guard: refuse if cumulative cost exceeds budget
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

    // Gemini API call
    const activeGeminiModel = model.startsWith('gemini') ? model : 'gemini-3.6-flash';
    const url = `https://generativelanguage.googleapis.com/v1beta/models/${activeGeminiModel}:generateContent?key=${geminiKey}`;

    const body = JSON.stringify({
      contents: [{ parts: [{ text: prompt }] }],
      generationConfig: {
        maxOutputTokens,
        temperature,
        responseMimeType: 'application/json',
      },
    });

    try {
      // Free-tier pacing: ensure at least 4s between consecutive requests
      const now = Date.now();
      const elapsed = now - this.lastRequestTimestamp;
      if (elapsed < this.MIN_REQUEST_INTERVAL_MS) {
        await new Promise((r) => setTimeout(r, this.MIN_REQUEST_INTERVAL_MS - elapsed));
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

      // Dynamic 429/503 backoff retry (up to 5 attempts for 429, 3 for 503)
      let rateLimitRetries = 0;
      while ((res.status === 429 || res.status === 503) && rateLimitRetries < 5) {
        rateLimitRetries++;
        if (res.status === 429) {
          const errText = await res.clone().text();
          const retryMatch = errText.match(/retry in ([0-9.]+)s/i);
          const waitSec = retryMatch ? Math.ceil(parseFloat(retryMatch[1])) + 8 : 65;
          console.log(`[GeminiClient] Free tier rate limit (429). Waiting ${waitSec}s for window reset (attempt ${rateLimitRetries}/5)...`);
          await new Promise((r) => setTimeout(r, waitSec * 1000));
        } else {
          // 503: service overloaded — shorter backoff
          const waitSec = 15 * rateLimitRetries;
          console.log(`[GeminiClient] Service unavailable (503). Waiting ${waitSec}s (attempt ${rateLimitRetries}/3)...`);
          if (rateLimitRetries > 3) break;
          await new Promise((r) => setTimeout(r, waitSec * 1000));
        }
        this.lastRequestTimestamp = Date.now();
        res = await fetch(url, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body,
        });
      }

      clearTimeout(timer);

      if (!res.ok) {
        const errText = await res.text();
        return {
          success: false,
          text: '',
          model,
          promptTokens: 0,
          completionTokens: 0,
          estimatedCostUsd: 0,
          error: `Gemini API error (${res.status}): ${errText.slice(0, 500)}`,
          durationMs: Date.now() - startTime,
        };
      }

      const data = await res.json();

      // Extract text from response
      const candidate = data.candidates?.[0];
      const text = candidate?.content?.parts?.[0]?.text || '';

      // Extract token usage
      const usage = data.usageMetadata || {};
      const promptTokens = usage.promptTokenCount || 0;
      const completionTokens = usage.candidatesTokenCount || usage.totalTokenCount
        ? (usage.totalTokenCount || 0) - promptTokens
        : 0;

      // Calculate cost
      const inputCost = (promptTokens / 1_000_000) * (this.COST_PER_1M_INPUT[model] || 0.15);
      const outputCost = (completionTokens / 1_000_000) * (this.COST_PER_1M_OUTPUT[model] || 0.60);
      const estimatedCostUsd = Number((inputCost + outputCost).toFixed(6));

      this.cumulativeCostUsd += estimatedCostUsd;

      return {
        success: true,
        text,
        model,
        promptTokens,
        completionTokens,
        estimatedCostUsd,
        durationMs: Date.now() - startTime,
      };
    } catch (err: any) {
      return {
        success: false,
        text: '',
        model,
        promptTokens: 0,
        completionTokens: 0,
        estimatedCostUsd: 0,
        error: `Gemini API request failed: ${err.message}`,
        durationMs: Date.now() - startTime,
      };
    }
  }
}
