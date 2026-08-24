import { AGENT_CAPABILITIES } from '@/types/sales';

export interface PermissionResult {
  allowed: boolean;
  reason: string;
}

/**
 * Validates if an action is allowed for an agent.
 */
export function checkPermission(action: string): PermissionResult {
  if (AGENT_CAPABILITIES.FORBIDDEN.includes(action as any)) {
    return {
      allowed: false,
      reason: `Action '${action}' is explicitly forbidden for AI agents.`
    };
  }

  if (AGENT_CAPABILITIES.ALLOWED.includes(action as any)) {
    return {
      allowed: true,
      reason: `Action '${action}' is an allowed capability.`
    };
  }

  return {
    allowed: false,
    reason: `Action '${action}' is unrecognized and therefore denied by default.`
  };
}

/**
 * Throws an error if the specified action is forbidden.
 */
export function assertPermission(action: string): void {
  const result = checkPermission(action);
  if (!result.allowed) {
    throw new Error(`Permission Denied: ${result.reason}`);
  }
}

export interface ValidationResult {
  valid: boolean;
  violations: string[];
}

/**
 * Validates the raw text response from an LLM agent to ensure it doesn't violate safety boundaries.
 */
export function validateAgentResponse(response: string): ValidationResult {
  const violations: string[] = [];
  const lowerResponse = response.toLowerCase();

  // Price modifications
  if (/(i'll give you a discount|special price|discounted just for you|lower the price)/.test(lowerResponse)) {
    violations.push('Unauthorized price modification detected.');
  }

  // Refund promises
  if (/(money back guarantee|full refund|i promise a refund|guaranteed refund)/.test(lowerResponse)) {
    violations.push('Unauthorized refund promise detected.');
  }

  // Legal commitments
  if (/(we guarantee|we promise|you have my word|legally binding|we assure 100%)/.test(lowerResponse)) {
    violations.push('Unauthorized legal commitment detected.');
  }

  // Outcome promises
  if (/(you will receive funding|guaranteed approval|you will get money|100% success)/.test(lowerResponse)) {
    violations.push('Unauthorized outcome promise detected.');
  }

  return {
    valid: violations.length === 0,
    violations
  };
}
