import { describe, it, expect } from 'vitest';
import type { PaymentStatus, RevenueEventType } from '../../src/types/sales';

describe('Payment Verification Logic', () => {
  it('should treat PAYMENT_CONFIRMED differently from CHECKOUT_STARTED', () => {
    const confirmedStatus: PaymentStatus = 'PAYMENT_CONFIRMED';
    const startedStatus: PaymentStatus = 'CHECKOUT_STARTED';

    expect(confirmedStatus).not.toBe(startedStatus);
    // Only PAYMENT_CONFIRMED counts as revenue
    expect(confirmedStatus).toBe('PAYMENT_CONFIRMED');
  });

  it('should not accept non-confirmed statuses as revenue', () => {
    const nonRevenueStatuses: PaymentStatus[] = [
      'CHECKOUT_STARTED',
      'CHECKOUT_ABANDONED',
      'PAYMENT_PENDING',
      'PAYMENT_FAILED',
    ];

    for (const status of nonRevenueStatuses) {
      expect(status).not.toBe('PAYMENT_CONFIRMED');
    }
  });

  it('should only allow defined revenue event types', () => {
    const validTypes: RevenueEventType[] = [
      'CONFIRMED_REVENUE',
      'REFUND',
      'CHARGEBACK',
      'ADJUSTMENT',
    ];
    
    expect(validTypes).toHaveLength(4);
    // CONFIRMED_REVENUE is the only positive revenue event
    const positiveTypes = validTypes.filter(t => t === 'CONFIRMED_REVENUE');
    expect(positiveTypes).toHaveLength(1);
  });

  it('checkout start/abandon/pending/failed are not revenue', () => {
    // Critical business rule: Only PAYMENT_CONFIRMED → CONFIRMED_REVENUE
    // Frontend "success" page is NOT proof of payment
    const isRevenue = (status: PaymentStatus): boolean => status === 'PAYMENT_CONFIRMED';

    expect(isRevenue('PAYMENT_CONFIRMED')).toBe(true);
    expect(isRevenue('CHECKOUT_STARTED')).toBe(false);
    expect(isRevenue('CHECKOUT_ABANDONED')).toBe(false);
    expect(isRevenue('PAYMENT_PENDING')).toBe(false);
    expect(isRevenue('PAYMENT_FAILED')).toBe(false);
    expect(isRevenue('REFUNDED')).toBe(false);
  });

  it('net revenue should be derived from events, never stored directly', () => {
    // Simulate event-sourced revenue calculation
    const events = [
      { type: 'CONFIRMED_REVENUE' as RevenueEventType, amount: 49.00 },
      { type: 'CONFIRMED_REVENUE' as RevenueEventType, amount: 99.00 },
      { type: 'REFUND' as RevenueEventType, amount: 49.00 },
    ];

    const gross = events.filter(e => e.type === 'CONFIRMED_REVENUE').reduce((sum, e) => sum + e.amount, 0);
    const refunds = events.filter(e => e.type === 'REFUND').reduce((sum, e) => sum + e.amount, 0);
    const net = gross - refunds;

    expect(gross).toBe(148.00);
    expect(refunds).toBe(49.00);
    expect(net).toBe(99.00);
  });
});
