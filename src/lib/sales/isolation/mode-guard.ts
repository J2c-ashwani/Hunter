/**
 * Mode Guard — Hunter / Sales Worker Isolation
 * System: Autonomous AI Sales & Revenue Agent
 *
 * Hard boundary: Hunter worker CANNOT write to sales_* tables.
 * Sales worker CANNOT write to Hunter tables (opportunities, financial_ledger, etc.).
 *
 * This is an application-level enforcement layer. For full protection,
 * configure database-level roles (HUNTER_WORKER_DB_ROLE, SALES_WORKER_DB_ROLE)
 * with least-privilege permissions on the Supabase project.
 */

/** Tables the Hunter worker is allowed to write to. */
const HUNTER_WRITE_TABLES = new Set([
  'owner_profile',
  'opportunities',
  'opportunity_evidence',
  'opportunity_claims',
  'financial_ledger',
  'unmatched_payments',
  'daily_metrics',
  'audit_logs',
  'security_events',
  'system_settings',
  'source_adapters',
]);

/** Tables the Sales worker is allowed to write to. */
const SALES_WRITE_TABLES = new Set([
  'sales_products',
  'sales_product_knowledge',
  'sales_prospects',
  'sales_conversations',
  'sales_conversation_messages',
  'sales_orders',
  'sales_revenue_events',
  'sales_objections',
  'sales_followups',
  'sales_settings',
  'sales_channel_config',
  'sales_ai_cost_log',
  'sales_alerts',
  'sales_daily_metrics',
]);

export type WorkerScope = 'HUNTER' | 'SALES';

/**
 * Validates that the given table is within the worker's write scope.
 * Throws an IsolationViolationError if the worker tries to write to a table
 * outside its permitted scope.
 */
export function assertWriteScope(scope: WorkerScope, tableName: string): void {
  const normalized = tableName.trim().toLowerCase();

  if (scope === 'HUNTER') {
    if (!HUNTER_WRITE_TABLES.has(normalized)) {
      throw new IsolationViolationError(
        `ISOLATION VIOLATION: Hunter worker cannot write to '${tableName}'. ` +
        `Only Hunter tables are permitted: ${[...HUNTER_WRITE_TABLES].join(', ')}`
      );
    }
  } else if (scope === 'SALES') {
    if (!SALES_WRITE_TABLES.has(normalized)) {
      throw new IsolationViolationError(
        `ISOLATION VIOLATION: Sales worker cannot write to '${tableName}'. ` +
        `Only sales_* tables are permitted: ${[...SALES_WRITE_TABLES].join(', ')}`
      );
    }
  }
}

/**
 * Quick check if the sales worker is allowed to write to a table.
 */
export function canSalesWrite(tableName: string): boolean {
  return SALES_WRITE_TABLES.has(tableName.trim().toLowerCase());
}

/**
 * Quick check if the Hunter worker is allowed to write to a table.
 */
export function canHunterWrite(tableName: string): boolean {
  return HUNTER_WRITE_TABLES.has(tableName.trim().toLowerCase());
}

/**
 * Returns tables that both workers can read (all tables).
 * Read access is unrestricted — isolation is only about writes.
 */
export function getReadableTables(): string[] {
  return [...HUNTER_WRITE_TABLES, ...SALES_WRITE_TABLES];
}

export class IsolationViolationError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'IsolationViolationError';
  }
}
