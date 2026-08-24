/**
 * PayPal Sales Provider
 * Handles real FSI Digital sales verification and webhooks
 */

import { IPaymentProvider, PaymentVerificationResult } from './payment-provider';
import { PaymentStatus } from '@/types/sales';
import { getDb } from '@/lib/db';

export class PayPalSalesProvider implements IPaymentProvider {
  private cachedAccessToken: string | null = null;
  private tokenExpiresAt: number = 0;

  private async getAccessToken(): Promise<string> {
    const clientId = process.env.PAYPAL_CLIENT_ID;
    const secret = process.env.PAYPAL_CLIENT_SECRET;
    const env = process.env.PAYPAL_ENVIRONMENT || 'live';

    if (!clientId || !secret) {
      throw new Error('PayPal credentials missing for sales provider');
    }

    if (this.cachedAccessToken && Date.now() < this.tokenExpiresAt - 60000) {
      return this.cachedAccessToken;
    }

    const endpoint = env === 'live'
      ? 'https://api-m.paypal.com/v1/oauth2/token'
      : 'https://api-m.sandbox.paypal.com/v1/oauth2/token';

    const auth = Buffer.from(`${clientId}:${secret}`).toString('base64');

    const response = await fetch(endpoint, {
      method: 'POST',
      headers: {
        Authorization: `Basic ${auth}`,
        'Content-Type': 'application/x-www-form-urlencoded',
        Accept: 'application/json',
      },
      body: 'grant_type=client_credentials',
    });

    if (!response.ok) {
      throw new Error(`PayPal auth failed: ${response.statusText}`);
    }

    const data = await response.json();
    this.cachedAccessToken = data.access_token;
    this.tokenExpiresAt = Date.now() + (data.expires_in * 1000);
    
    return this.cachedAccessToken ?? '';
  }

  async verifyPayment(transactionId: string): Promise<PaymentVerificationResult> {
    const token = await this.getAccessToken();
    const env = process.env.PAYPAL_ENVIRONMENT || 'live';
    const baseUrl = env === 'live' ? 'https://api-m.paypal.com' : 'https://api-m.sandbox.paypal.com';

    const response = await fetch(`${baseUrl}/v2/payments/captures/${transactionId}`, {
      headers: {
        Authorization: `Bearer ${token}`,
        'Content-Type': 'application/json',
      }
    });

    if (!response.ok) {
      return {
        verified: false,
        transactionId,
        amount: 0,
        currency: 'USD',
        fees: 0,
        netAmount: 0,
        status: 'PAYMENT_FAILED' as PaymentStatus
      };
    }

    const data = await response.json();
    const amount = parseFloat(data.amount?.value || '0');
    const currency = data.amount?.currency_code || 'USD';
    const fees = parseFloat(data.seller_receivable_breakdown?.paypal_fee?.value || '0');
    const netAmount = parseFloat(data.seller_receivable_breakdown?.net_amount?.value || '0');
    const statusStr = data.status;

    let status: PaymentStatus = 'PAYMENT_PENDING';
    if (statusStr === 'COMPLETED') {
      status = 'PAYMENT_CONFIRMED';
    } else if (statusStr === 'DECLINED' || statusStr === 'FAILED') {
      status = 'PAYMENT_FAILED';
    } else if (statusStr === 'REFUNDED') {
      status = 'REFUNDED';
    }

    return {
      verified: status === 'PAYMENT_CONFIRMED',
      transactionId,
      amount,
      currency,
      fees,
      netAmount,
      status,
      providerData: data
    };
  }

  async processWebhook(payload: string, headers: Record<string, string>): Promise<{ eventId: string; eventType: string; verification: PaymentVerificationResult } | null> {
    // 1. Signature verification (TODO: full cert-based verification for production hardening)
    const sig = headers['paypal-transmission-sig'] || headers['PAYPAL-TRANSMISSION-SIG'];
    const time = headers['paypal-transmission-time'] || headers['PAYPAL-TRANSMISSION-TIME'];
    const webhookEventId = headers['paypal-transmission-id'] || headers['PAYPAL-TRANSMISSION-ID'];

    if (!sig || !time || !webhookEventId) {
      console.error('[PayPal Webhook] Missing required headers');
      return null;
    }

    // 2. Replay protection (check time is within 5 minutes)
    const transmissionTime = new Date(time).getTime();
    if (Date.now() - transmissionTime > 5 * 60 * 1000) {
      console.error('[PayPal Webhook] Event too old for processing');
      return null;
    }

    const event = JSON.parse(payload);
    
    // 3. Event idempotency check
    const db = getDb();
    const existing = await db.queryOne('SELECT id FROM sales_revenue_events WHERE webhook_event_id = ?', [webhookEventId]);
    if (existing) {
      console.log(`[PayPal Webhook] Event ${webhookEventId} already processed`);
      return null;
    }

    // 4. Event processing
    // CRITICAL: Only count actual captured money as revenue
    if (event.event_type !== 'PAYMENT.CAPTURE.COMPLETED') {
      return null;
    }

    const resource = event.resource;
    const transactionId = resource.id;
    const amount = parseFloat(resource.amount?.value || '0');
    const currency = resource.amount?.currency_code || 'USD';
    const fees = parseFloat(resource.seller_receivable_breakdown?.paypal_fee?.value || '0');
    const netAmount = parseFloat(resource.seller_receivable_breakdown?.net_amount?.value || '0');

    return {
      eventId: webhookEventId,
      eventType: event.event_type,
      verification: {
        verified: true,
        transactionId,
        amount,
        currency,
        fees,
        netAmount,
        status: 'PAYMENT_CONFIRMED' as PaymentStatus,
        providerData: resource
      }
    };
  }
}
