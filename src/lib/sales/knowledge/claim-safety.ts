/**
 * Claim Safety Filter
 * System: Autonomous AI Sales & Revenue Agent
 *
 * Validates agent responses against approved facts only.
 * Blocks guaranteed funding claims. Validates pricing against
 * APPROVED catalog entries (not crawled data).
 */

import { getDb } from '@/lib/db';
import { isProductAvailable } from './product-catalog';

export const FORBIDDEN_PATTERNS = [
  /guaranteed\s+funding/i,
  /guaranteed\s+approval/i,
  /government\s+will\s+give\s+you/i,
  /guaranteed\s+to\s+receive/i,
  /you\s+will\s+receive\s+funding/i,
  /we\s+guarantee/i,
];

export const SAFE_REPLACEMENTS: Record<string, string> = {
  'guaranteed funding': 'potential funding opportunities',
  'guaranteed approval': 'subject to program approval',
  'government will give you': 'you may be eligible to apply for',
  'guaranteed to receive': 'could potentially qualify for',
  'you will receive funding': 'you may be eligible for funding',
  'we guarantee': 'subject to program requirements',
};

/**
 * Checks for unsafe claims and returns sanitization details.
 */
export function validateClaim(text: string): { safe: boolean; issues: string[]; sanitizedText: string } {
  let safe = true;
  const issues: string[] = [];
  let sanitizedText = text;

  for (const pattern of FORBIDDEN_PATTERNS) {
    if (pattern.test(text)) {
      safe = false;
      issues.push('Found forbidden pattern: ' + pattern.source);
    }
  }

  // Apply safe replacements
  for (const [unsafePhrase, safePhrase] of Object.entries(SAFE_REPLACEMENTS)) {
    const regex = new RegExp(unsafePhrase, 'gi');
    if (regex.test(sanitizedText)) {
      sanitizedText = sanitizedText.replace(regex, safePhrase);
    }
  }

  return { safe, issues, sanitizedText };
}

/**
 * Replaces forbidden patterns with safe alternatives.
 */
export function sanitizeResponse(text: string): string {
  const { sanitizedText } = validateClaim(text);
  return sanitizedText;
}

/**
 * Verifies price exists in APPROVED product knowledge (not crawled).
 */
export async function validatePricing(price: string, productId: string): Promise<boolean> {
  const db = getDb();
  const entry = await db.queryOne(
    'SELECT id FROM sales_product_knowledge WHERE product_id = ? AND pricing = ? AND approval_status = ? LIMIT 1',
    [productId, price, 'APPROVED']
  );
  return !!entry;
}

/**
 * Checks product is LIVE and salesEnabled before allowing sale claims.
 */
export async function validateProductAvailability(productSlug: string): Promise<boolean> {
  return isProductAvailable(productSlug);
}

/**
 * Checks if a specific claim exists in approved knowledge base.
 */
export async function isApprovedFact(claim: string, productId: string): Promise<boolean> {
  const db = getDb();
  const searchPattern = '%' + claim + '%';
  const entry = await db.queryOne(
    'SELECT id FROM sales_product_knowledge WHERE product_id = ? AND approval_status = ? AND (content_summary LIKE ? OR title LIKE ?) LIMIT 1',
    [productId, 'APPROVED', searchPattern, searchPattern]
  );
  return !!entry;
}
