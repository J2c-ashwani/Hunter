/**
 * Base Payout Rail Interface
 * System: Autonomous Zero-Cash Internet Opportunity Hunter & Cash Capture Agent
 */

import { PayoutMethodType } from '@/types';

export interface PayoutReconciliationResult {
  matched: boolean;
  transactionId?: string;
  clearedAmountUsd?: number;
  feesUsd?: number;
  currency?: string;
  clearedAt?: string;
  error?: string;
}

export abstract class BasePayoutRail {
  abstract readonly methodType: PayoutMethodType;
  abstract readonly name: string;

  /**
   * Reconciles a pending transaction reference against actual account records.
   * Safety constraint: Read-only reconciliation mode. No autonomous money movement.
   */
  abstract reconcilePayout(transactionReference: string): Promise<PayoutReconciliationResult>;
}
