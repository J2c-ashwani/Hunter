import { describe, it, expect } from 'vitest';
import { assertWriteScope, canSalesWrite, canHunterWrite, IsolationViolationError } from '../../src/lib/sales/isolation/mode-guard';

describe('Worker Isolation & Mode Guard', () => {
  describe('Sales Worker', () => {
    it('CAN write to sales_prospects without error', () => {
      expect(canSalesWrite('sales_prospects')).toBe(true);
      expect(() => assertWriteScope('SALES', 'sales_prospects')).not.toThrow();
    });

    it('CAN write to sales_revenue_events without error', () => {
      expect(canSalesWrite('sales_revenue_events')).toBe(true);
      expect(() => assertWriteScope('SALES', 'sales_revenue_events')).not.toThrow();
    });

    it('CANNOT write to opportunities', () => {
      expect(canSalesWrite('opportunities')).toBe(false);
      expect(() => assertWriteScope('SALES', 'opportunities')).toThrowError(IsolationViolationError);
    });

    it('CANNOT write to financial_ledger', () => {
      expect(canSalesWrite('financial_ledger')).toBe(false);
      expect(() => assertWriteScope('SALES', 'financial_ledger')).toThrowError(IsolationViolationError);
    });

    it('CANNOT write to system_settings', () => {
      expect(canSalesWrite('system_settings')).toBe(false);
      expect(() => assertWriteScope('SALES', 'system_settings')).toThrowError(IsolationViolationError);
    });
  });

  describe('Hunter Worker', () => {
    it('CAN write to opportunities without error', () => {
      expect(canHunterWrite('opportunities')).toBe(true);
      expect(() => assertWriteScope('HUNTER', 'opportunities')).not.toThrow();
    });

    it('CANNOT write to sales_products', () => {
      expect(canHunterWrite('sales_products')).toBe(false);
      expect(() => assertWriteScope('HUNTER', 'sales_products')).toThrowError(IsolationViolationError);
    });
  });
});
