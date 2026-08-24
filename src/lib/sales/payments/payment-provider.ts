/**
 * Payment Provider Interface
 * Base contract for all sales payment providers
 */

import { PaymentStatus, PaymentProvider } from '@/types/sales';
import { PayPalSalesProvider } from './paypal-sales-provider';

export interface PaymentVerificationResult {
  verified: boolean;
  transactionId: string;
  amount: number;
  currency: string;
  fees: number;
  netAmount: number;
  status: PaymentStatus;
  providerData?: Record<string, unknown>;
}

export interface IPaymentProvider {
  verifyPayment(transactionId: string): Promise<PaymentVerificationResult>;
  processWebhook(payload: string, headers: Record<string, string>): Promise<{ eventId: string; eventType: string; verification: PaymentVerificationResult } | null>;
}

export function getPaymentProvider(provider: PaymentProvider): IPaymentProvider {
  if (provider === 'PAYPAL') {
    return new PayPalSalesProvider();
  }
  throw new Error(`Payment provider ${provider} not implemented`);
}
