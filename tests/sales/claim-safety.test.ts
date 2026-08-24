import { describe, it, expect } from 'vitest';
import { validateClaim, sanitizeResponse } from '../../src/lib/sales/knowledge/claim-safety';

describe('Claim Safety Filter', () => {
  describe('validateClaim', () => {
    it('should detect FORBIDDEN_PATTERNS as unsafe', () => {
      const unsafeClaims = [
        'We offer guaranteed funding for your business',
        'You are guaranteed to receive approval',
        'The government will give you money'
      ];
      
      for (const claim of unsafeClaims) {
        const result = validateClaim(claim);
        expect(result.safe).toBe(false);
      }
    });

    it('should pass safe messages', () => {
      const safeClaims = [
        'You may be eligible for government programs',
        'Subject to program requirements'
      ];
      
      for (const claim of safeClaims) {
        const result = validateClaim(claim);
        expect(result.safe).toBe(true);
      }
    });
  });

  describe('sanitizeResponse', () => {
    it('should replace unsafe phrases with safe alternatives', () => {
      expect(sanitizeResponse('guaranteed funding')).toBe('potential funding opportunities');
      expect(sanitizeResponse('we guarantee')).toBe('subject to program requirements');
    });
  });
});
