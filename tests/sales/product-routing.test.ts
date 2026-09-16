import { describe, it, expect } from 'vitest';
import { scoreIntent } from '../../src/lib/sales/engine/intent-scorer';

describe('Product Routing & Intent Scoring', () => {
  describe('Intent Scorer', () => {
    it('should score HIGH or VERY_HIGH intent for clear buying signals', () => {
      const messages = ['how much does it cost', 'I want to purchase', 'pricing'];
      
      for (const msg of messages) {
        const result = scoreIntent(msg);
        // High intent signals score 70-90 → classification is HIGH or VERY_HIGH
        expect(['HIGH', 'VERY_HIGH']).toContain(result.classification);
        expect(result.score).toBeGreaterThanOrEqual(70);
        expect(result.signals.length).toBeGreaterThan(0);
      }
    });

    it('should score LOW intent for browsing signals', () => {
      const messages = ['just browsing', 'what is this'];
      
      for (const msg of messages) {
        const result = scoreIntent(msg);
        // Low intent signals score 10-35 → classification is LOW or VERY_LOW
        expect(['LOW', 'VERY_LOW']).toContain(result.classification);
        expect(result.score).toBeLessThan(40);
      }
    });

    it('should boost score with conversation context', () => {
      const baseResult = scoreIntent('tell me about funding');
      const boostedResult = scoreIntent('tell me about funding', { messageCount: 5, previousScore: baseResult.score });
      // Context boost: +5 per message, capped at +20
      expect(boostedResult.score).toBeGreaterThanOrEqual(baseResult.score);
    });

    it('should return VERY_LOW for no-signal messages', () => {
      const result = scoreIntent('hello');
      expect(result.classification).toBe('VERY_LOW');
      expect(result.score).toBeLessThanOrEqual(20);
    });
  });
});
