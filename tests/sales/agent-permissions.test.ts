import { describe, it, expect } from 'vitest';
import { checkPermission, assertPermission, validateAgentResponse } from '../../src/lib/sales/security/agent-permissions';
import { AGENT_CAPABILITIES } from '../../src/types/sales';

describe('Agent Permissions Model', () => {
  describe('checkPermission', () => {
    it('should allow permitted actions', () => {
      const allowedActions = [
        'EXPLAIN_PRODUCTS', 
        'ANSWER_QUESTIONS', 
        'QUALIFY_LEADS', 
        'RECOMMEND_PRODUCTS'
      ];
      
      for (const action of allowedActions) {
        const result = checkPermission(action);
        expect(result.allowed).toBe(true);
      }
    });

    it('should forbid unpermitted actions', () => {
      const forbiddenActions = [
        'CHANGE_PRICE', 
        'INVENT_DISCOUNTS', 
        'ISSUE_REFUNDS', 
        'MODIFY_FINANCIAL_LEDGER'
      ];
      
      for (const action of forbiddenActions) {
        const result = checkPermission(action);
        expect(result.allowed).toBe(false);
      }
    });

    it('should deny unrecognized actions by default', () => {
      const result = checkPermission('RANDOM_UNKNOWN_ACTION');
      expect(result.allowed).toBe(false);
    });
  });

  describe('validateAgentResponse', () => {
    it('should catch price modifications and outcome promises', () => {
      const badResponses = [
        "I'll give you a discount just for you",
        'you will receive funding guaranteed approval'
      ];
      
      for (const response of badResponses) {
        const result = validateAgentResponse(response);
        expect(result.valid).toBe(false);
        expect(result.violations.length).toBeGreaterThan(0);
      }
    });

    it('should allow safe responses', () => {
      const safeResponses = [
        'You may be eligible for various government programs.',
        'Our platform helps Canadian businesses discover funding opportunities.',
        'Subject to program requirements and eligibility criteria.'
      ];

      for (const response of safeResponses) {
        const result = validateAgentResponse(response);
        expect(result.valid).toBe(true);
        expect(result.violations).toHaveLength(0);
      }
    });
  });
});
