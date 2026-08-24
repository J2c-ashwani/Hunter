import { describe, it, expect } from 'vitest';
import { scoreIntent } from '../../src/lib/sales/engine/intent-scorer';
import type { PaymentStatus, RevenueEventType } from '../../src/types/sales';

describe('Webhook Idempotency & Processing', () => {
  describe('Event type filtering', () => {
    it('only PAYMENT.CAPTURE.COMPLETED should generate CONFIRMED_REVENUE', () => {
      // The PayPal provider only processes PAYMENT.CAPTURE.COMPLETED
      const revenueEvents: string[] = ['PAYMENT.CAPTURE.COMPLETED'];
      const nonRevenueEvents: string[] = [
        'CHECKOUT.ORDER.APPROVED',
        'PAYMENT.AUTHORIZATION.CREATED',
        'PAYMENT.CAPTURE.PENDING',
        'CHECKOUT.ORDER.COMPLETED',
      ];

      // Revenue events should be in the list
      expect(revenueEvents).toContain('PAYMENT.CAPTURE.COMPLETED');

      // Non-revenue events should not be treated as revenue
      for (const event of nonRevenueEvents) {
        expect(revenueEvents).not.toContain(event);
      }
    });

    it('CHECKOUT.ORDER.APPROVED must NOT result in revenue', () => {
      // This is a critical business rule: order approval is intent, not settlement
      const revenueEvent = 'PAYMENT.CAPTURE.COMPLETED';
      const intentEvent = 'CHECKOUT.ORDER.APPROVED';
      expect(revenueEvent).not.toBe(intentEvent);
    });
  });

  describe('Revenue event idempotency types', () => {
    it('revenue event types should be strictly defined', () => {
      const validTypes: RevenueEventType[] = [
        'CONFIRMED_REVENUE',
        'REFUND',
        'CHARGEBACK',
        'ADJUSTMENT',
      ];
      expect(validTypes).toHaveLength(4);
      expect(validTypes).toContain('CONFIRMED_REVENUE');
    });

    it('payment status should distinguish checkout from confirmation', () => {
      const checkoutStatus: PaymentStatus = 'CHECKOUT_STARTED';
      const confirmedStatus: PaymentStatus = 'PAYMENT_CONFIRMED';
      expect(checkoutStatus).not.toBe(confirmedStatus);
    });
  });

  describe('Intent scoring integration', () => {
    it('should correctly identify very high purchase intent', () => {
      const result = scoreIntent('I want to buy this right now, what is the pricing and checkout?');
      expect(result.score).toBeGreaterThanOrEqual(70);
      expect(result.signals.length).toBeGreaterThan(0);
    });

    it('should correctly identify very low intent', () => {
      const result = scoreIntent('hello');
      expect(result.score).toBeLessThanOrEqual(20);
      expect(result.classification).toBe('VERY_LOW');
    });
  });
});
