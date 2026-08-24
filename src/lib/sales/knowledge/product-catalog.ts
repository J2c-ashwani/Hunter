import { getDb } from '@/lib/db';
import { SalesProduct, ProductStrategy, ProductKnowledgeEntry } from '@/types/sales';

export const FSI_DIGITAL_STRATEGY = {
  productId: '', // Replaced at runtime
  targetCustomer: 'Canadian small and medium businesses looking for government funding',
  problems: ['Lack of funding', 'Complex grant application processes', 'Unsure of eligibility'],
  valueProposition: 'We help you discover and apply for government grants seamlessly.',
  qualificationRules: ['Must be a registered Canadian business', 'Must have a specific project or need'],
  approvedClaims: [
    'You may be eligible for various government programs.',
    'Subject to program requirements.',
    'Our team will guide you through the process.',
  ],
  approvedProducts: ['Grant Discovery', 'Application Writing'],
  pricing: 'Consultation required for pricing',
  checkoutUrl: 'https://www.fsidigital.ca/contact',
  followupPolicy: {
    id: 'fsi-fp',
    sequence: [1, 3, 7],
    maxFollowups: 3,
    cooldownHours: 24,
    immediateFollowupEnabled: true,
  },
  successMetrics: ['Calls booked', 'Eligibility assessments completed'],
};

export const TWINGENIE_STRATEGY = {
  productId: '', // Replaced at runtime
  targetCustomer: 'Everyone',
  problems: ['Prelaunch state'],
  valueProposition: 'Upcoming AI assistant',
  qualificationRules: [],
  approvedClaims: [],
  approvedProducts: [],
  pricing: 'TBD',
  checkoutUrl: '',
  followupPolicy: {
    id: 'tg-fp',
    sequence: [],
    maxFollowups: 0,
    cooldownHours: 24,
    immediateFollowupEnabled: false,
  },
  successMetrics: ['Waitlist signups'],
};

/**
 * Returns a specific product by slug
 */
export async function getProduct(slug: string): Promise<SalesProduct | null> {
  const db = getDb();
  const product = await db.queryOne(
    'SELECT * FROM sales_products WHERE slug = ?',
    [slug]
  ) as SalesProduct | null;
  return product;
}

/**
 * Returns all enabled products
 */
export async function getAllProducts(): Promise<SalesProduct[]> {
  const db = getDb();
  return db.query(
    'SELECT * FROM sales_products WHERE status = ? AND sales_enabled = ?',
    ['LIVE', true]
  ) as Promise<SalesProduct[]>;
}

/**
 * Checks if a product is LIVE and salesEnabled
 */
export async function isProductAvailable(slug: string): Promise<boolean> {
  const product = await getProduct(slug);
  if (!product) return false;
  return product.status === 'LIVE' && product.salesEnabled === true;
}

/**
 * Returns product strategy with approved claims
 */
export async function getProductStrategy(slug: string): Promise<any> {
  const product = await getProduct(slug);
  if (!product) return null;

  if (slug === 'twingenie') {
    return { ...TWINGENIE_STRATEGY, productId: product.id };
  }
  
  return { ...FSI_DIGITAL_STRATEGY, productId: product.id };
}

/**
 * Returns only facts where approval_status = 'APPROVED'
 */
export async function getApprovedFacts(productId: string): Promise<ProductKnowledgeEntry[]> {
  const db = getDb();
  return db.query(
    'SELECT * FROM sales_product_knowledge WHERE product_id = ? AND approval_status = ?',
    [productId, 'APPROVED']
  ) as Promise<ProductKnowledgeEntry[]>;
}

/**
 * Owner action: set approval_status to 'APPROVED'
 */
export async function approveFact(id: string): Promise<void> {
  const db = getDb();
  await db.execute(
    'UPDATE sales_product_knowledge SET approval_status = ?, updated_at = ? WHERE id = ?',
    ['APPROVED', new Date().toISOString(), id]
  );
}

/**
 * Owner action: set approval_status to 'REJECTED'
 */
export async function rejectFact(id: string): Promise<void> {
  const db = getDb();
  await db.execute(
    'UPDATE sales_product_knowledge SET approval_status = ?, updated_at = ? WHERE id = ?',
    ['REJECTED', new Date().toISOString(), id]
  );
}

/**
 * Search approved knowledge base
 */
export async function searchKnowledgeBase(query: string, productId?: string): Promise<ProductKnowledgeEntry[]> {
  const db = getDb();
  const searchPattern = '%' + query + '%';
  
  if (productId) {
    return db.query(
      'SELECT * FROM sales_product_knowledge WHERE approval_status = ? AND product_id = ? AND (title LIKE ? OR topic LIKE ? OR content_summary LIKE ?)',
      ['APPROVED', productId, searchPattern, searchPattern, searchPattern]
    ) as Promise<ProductKnowledgeEntry[]>;
  }

  return db.query(
    'SELECT * FROM sales_product_knowledge WHERE approval_status = ? AND (title LIKE ? OR topic LIKE ? OR content_summary LIKE ?)',
    ['APPROVED', searchPattern, searchPattern, searchPattern]
  ) as Promise<ProductKnowledgeEntry[]>;
}

