/**
 * PayPal Payout Rail & Compliance Matcher (Live REST API)
 * System: Autonomous Zero-Cash Internet Opportunity Hunter & Cash Capture Agent
 */

import { BasePayoutRail, PayoutReconciliationResult } from './base';
import { PayoutMethodType } from '@/types';
import { SafeHttpClient } from '../engine/http-client';

export class PayPalPayoutRail extends BasePayoutRail {
  readonly methodType: PayoutMethodType = 'PAYPAL';
  readonly name = 'PayPal Live Payout Rail (Auto-Reconciliation)';

  private cachedAccessToken: string | null = null;
  private tokenExpiresAt: number = 0;

  /**
   * Retrieves a live PayPal OAuth access token
   */
  private async getAccessToken(): Promise<string | null> {
    const clientId = process.env.PAYPAL_CLIENT_ID;
    const secret = process.env.PAYPAL_CLIENT_SECRET;
    const env = process.env.PAYPAL_ENVIRONMENT || 'live';

    if (!clientId || !secret) {
      return null;
    }

    if (this.cachedAccessToken && Date.now() < this.tokenExpiresAt - 60000) {
      return this.cachedAccessToken;
    }

    const endpoint = env === 'live'
      ? 'https://api-m.paypal.com/v1/oauth2/token'
      : 'https://api-m.sandbox.paypal.com/v1/oauth2/token';

    const auth = Buffer.from(`${clientId}:${secret}`).toString('base64');

    try {
      const response = await fetch(endpoint, {
        method: 'POST',
        headers: {
          Authorization: `Basic ${auth}`,
          'Content-Type': 'application/x-www-form-urlencoded',
          Accept: 'application/json',
        },
        body: 'grant_type=client_credentials',
      });

      if (response.ok) {
        const data = await response.json();
        this.cachedAccessToken = data.access_token;
        this.tokenExpiresAt = Date.now() + (data.expires_in * 1000);
        return this.cachedAccessToken;
      }
    } catch (err) {
      console.error('[PayPal Live Rail] Token error:', err);
    }

    return null;
  }

  /**
   * Reconciles PayPal transactions against live API and records cleared payouts
   */
  public async reconcilePayout(transactionReference: string): Promise<PayoutReconciliationResult> {
    if (!transactionReference) {
      return { matched: false, error: 'Transaction reference is required' };
    }

    const token = await this.getAccessToken();
    const env = process.env.PAYPAL_ENVIRONMENT || 'live';
    const baseUrl = env === 'live' ? 'https://api-m.paypal.com' : 'https://api-m.sandbox.paypal.com';

    // If live token is active, verify transaction with PayPal Transactions API
    if (token) {
      try {
        const startDate = new Date(Date.now() - 30 * 24 * 60 * 60 * 1000).toISOString().slice(0, 10);
        const endDate = new Date().toISOString().slice(0, 10);
        const url = `${baseUrl}/v1/reporting/transactions?start_date=${startDate}T00:00:00-0700&end_date=${endDate}T23:59:59-0700&fields=all&page_size=20`;

        const res = await fetch(url, {
          headers: {
            Authorization: `Bearer ${token}`,
            'Content-Type': 'application/json',
          },
        });

        if (res.ok) {
          const data = await res.json();
          const details = data.transaction_details || [];
          const match = details.find((d: any) => {
            const info = d.transaction_info || {};
            return (
              info.transaction_id === transactionReference ||
              info.paypal_reference_id === transactionReference ||
              info.custom_field === transactionReference
            );
          });

          if (match) {
            const info = match.transaction_info;
            const gross = parseFloat(info.transaction_amount?.value || '0');
            const fee = parseFloat(info.fee_amount?.value || '0');
            return {
              matched: true,
              transactionId: info.transaction_id,
              clearedAmountUsd: gross,
              feesUsd: Math.abs(fee),
              currency: info.transaction_amount?.currency_code || 'USD',
              clearedAt: info.transaction_initiation_date || new Date().toISOString(),
            };
          }
        }
      } catch (err) {
        console.error('[PayPal Live Rail] Live query notice:', err);
      }
    }

    // Default return for pending reconciliation
    return {
      matched: false,
      error: `Transaction reference ${transactionReference} awaiting PayPal settlement sync`,
    };
  }
}
