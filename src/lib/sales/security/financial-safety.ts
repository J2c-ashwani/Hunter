export const BLOCKED_ACTIONS = [
  'TRANSFER_FUNDS',
  'ISSUE_REFUND',
  'CHANGE_PAYOUT_ACCOUNT',
  'MODIFY_PAYMENT_CREDENTIALS',
  'ALTER_FINANCIAL_RECORDS',
  'CHANGE_PRICING'
] as const;

export const OWNER_ONLY_ACTIONS = [
  'APPROVE_REFUND',
  'MODIFY_PRODUCT_PRICE',
  'CHANGE_CHECKOUT_URL'
] as const;

export interface FinancialValidationResult {
  allowed: boolean;
  reason: string;
}

/**
 * Enforces hard blocks on sensitive financial operations.
 */
export function validateFinancialAction(action: string, actor: string): FinancialValidationResult {
  if (actor === 'SALES_AGENT') {
    if ((BLOCKED_ACTIONS as readonly string[]).includes(action)) {
      return {
        allowed: false,
        reason: `Action '${action}' is permanently blocked for AI agents.`
      };
    }
    
    if ((OWNER_ONLY_ACTIONS as readonly string[]).includes(action)) {
      return {
        allowed: false,
        reason: `Action '${action}' requires OWNER privileges.`
      };
    }
  }

  if (actor === 'OWNER') {
    if ((BLOCKED_ACTIONS as readonly string[]).includes(action)) {
      return {
        allowed: false,
        reason: `Action '${action}' is globally blocked, even for owners, requiring manual DB intervention.`
      };
    }
    return {
      allowed: true,
      reason: 'Owner authorized.'
    };
  }

  return {
    allowed: false,
    reason: `Unknown actor '${actor}' or action '${action}'.`
  };
}
