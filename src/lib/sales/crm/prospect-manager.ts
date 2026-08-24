import { randomUUID } from 'crypto';
import { getDb } from '@/lib/db';
import { Prospect, ConsentStatus, ProspectSource } from '@/types/sales';

/**
 * Creates a new prospect with consent tracking.
 */
export async function createProspect(data: Partial<Prospect>): Promise<Prospect> {
  const id = `prospect-${randomUUID().slice(0, 8)}`;
  const now = new Date().toISOString();
  
  const prospect: Prospect = {
    id,
    source: data.source || 'WEBSITE_CHAT',
    consentStatus: data.consentStatus || 'IMPLICIT',
    email: data.email,
    name: data.name,
    company: data.company,
    country: data.country,
    industry: data.industry,
    companySize: data.companySize,
    need: data.need,
    productInterest: data.productInterest,
    intentScore: data.intentScore ?? 0,
    qualificationScore: data.qualificationScore ?? 0,
    salesScore: data.salesScore ?? 0,
    conversationState: data.conversationState || 'NEW',
    lastContactAt: data.lastContactAt,
    nextFollowupAt: data.nextFollowupAt,
    totalFollowups: data.totalFollowups ?? 0,
    maxFollowupsReached: data.maxFollowupsReached ?? false,
    createdAt: now,
    updatedAt: now,
  };

  const db = await getDb();
  await db.execute(
    `INSERT INTO sales_prospects (
      id, source, consent_status, email, name, company, country, industry, company_size, need, product_interest,
      intent_score, qualification_score, sales_score, conversation_state, last_contact_at, next_followup_at,
      total_followups, max_followups_reached, created_at, updated_at
    ) VALUES (
      ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?,
      ?, ?, ?, ?, ?, ?,
      ?, ?, ?, ?
    )`,
    [
      prospect.id, prospect.source, prospect.consentStatus, prospect.email || null, prospect.name || null,
      prospect.company || null, prospect.country || null, prospect.industry || null, prospect.companySize || null,
      prospect.need || null, prospect.productInterest || null, prospect.intentScore, prospect.qualificationScore,
      prospect.salesScore, prospect.conversationState, prospect.lastContactAt || null, prospect.nextFollowupAt || null,
      prospect.totalFollowups, prospect.maxFollowupsReached ? 1 : 0, prospect.createdAt, prospect.updatedAt
    ]
  );

  return prospect;
}

/**
 * Gets a prospect by ID.
 */
export async function getProspect(id: string): Promise<Prospect | null> {
  const db = await getDb();
  const row = await db.queryOne(`SELECT * FROM sales_prospects WHERE id = ?`, [id]);
  
  if (!row) return null;
  
  return {
    id: row.id,
    source: row.source as ProspectSource,
    consentStatus: row.consent_status as ConsentStatus,
    email: row.email,
    name: row.name,
    company: row.company,
    country: row.country,
    industry: row.industry,
    companySize: row.company_size,
    need: row.need,
    productInterest: row.product_interest,
    intentScore: row.intent_score,
    qualificationScore: row.qualification_score,
    salesScore: row.sales_score,
    conversationState: row.conversation_state,
    lastContactAt: row.last_contact_at,
    nextFollowupAt: row.next_followup_at,
    totalFollowups: row.total_followups,
    maxFollowupsReached: Boolean(row.max_followups_reached),
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

/**
 * Updates a prospect by ID.
 */
export async function updateProspect(id: string, data: Partial<Prospect>): Promise<Prospect> {
  const existing = await getProspect(id);
  if (!existing) {
    throw new Error(`Prospect with id ${id} not found`);
  }
  
  const now = new Date().toISOString();
  const db = await getDb();
  
  // Data minimization - we do not update if data is undefined in partial
  const updates: Record<string, any> = {};
  if (data.source !== undefined) updates['source'] = data.source;
  if (data.consentStatus !== undefined) updates['consent_status'] = data.consentStatus;
  if (data.email !== undefined) updates['email'] = data.email;
  if (data.name !== undefined) updates['name'] = data.name;
  if (data.company !== undefined) updates['company'] = data.company;
  if (data.country !== undefined) updates['country'] = data.country;
  if (data.industry !== undefined) updates['industry'] = data.industry;
  if (data.companySize !== undefined) updates['company_size'] = data.companySize;
  if (data.need !== undefined) updates['need'] = data.need;
  if (data.productInterest !== undefined) updates['product_interest'] = data.productInterest;
  if (data.intentScore !== undefined) updates['intent_score'] = data.intentScore;
  if (data.qualificationScore !== undefined) updates['qualification_score'] = data.qualificationScore;
  if (data.salesScore !== undefined) updates['sales_score'] = data.salesScore;
  if (data.conversationState !== undefined) updates['conversation_state'] = data.conversationState;
  if (data.lastContactAt !== undefined) updates['last_contact_at'] = data.lastContactAt;
  if (data.nextFollowupAt !== undefined) updates['next_followup_at'] = data.nextFollowupAt;
  if (data.totalFollowups !== undefined) updates['total_followups'] = data.totalFollowups;
  if (data.maxFollowupsReached !== undefined) updates['max_followups_reached'] = data.maxFollowupsReached ? 1 : 0;
  
  updates['updated_at'] = now;

  const setKeys = Object.keys(updates);
  if (setKeys.length === 1) { // Only updated_at
    return existing; // No actual updates
  }

  const setClause = setKeys.map(k => `${k} = ?`).join(', ');
  const values = setKeys.map(k => updates[k]);
  values.push(id);

  await db.execute(`UPDATE sales_prospects SET ${setClause} WHERE id = ?`, values);
  
  return (await getProspect(id))!;
}

/**
 * Finds a prospect by email for deduplication.
 */
export async function findProspectByEmail(email: string): Promise<Prospect | null> {
  const db = await getDb();
  const row = await db.queryOne(`SELECT * FROM sales_prospects WHERE email = ?`, [email]);
  if (!row) return null;
  return getProspect(row.id);
}

/**
 * Lists prospects with pagination and optional filters.
 */
export async function listProspects(filters?: { source?: string, state?: string, minIntent?: number, maxIntent?: number, limit?: number, offset?: number }): Promise<Prospect[]> {
  const db = await getDb();
  let queryStr = `SELECT id FROM sales_prospects WHERE 1=1`;
  const params: any[] = [];
  
  if (filters?.source) {
    queryStr += ` AND source = ?`;
    params.push(filters.source);
  }
  if (filters?.state) {
    queryStr += ` AND conversation_state = ?`;
    params.push(filters.state);
  }
  if (filters?.minIntent !== undefined) {
    queryStr += ` AND intent_score >= ?`;
    params.push(filters.minIntent);
  }
  if (filters?.maxIntent !== undefined) {
    queryStr += ` AND intent_score <= ?`;
    params.push(filters.maxIntent);
  }
  
  queryStr += ` ORDER BY created_at DESC`;
  
  if (filters?.limit) {
    queryStr += ` LIMIT ?`;
    params.push(filters.limit);
  }
  if (filters?.offset) {
    queryStr += ` OFFSET ?`;
    params.push(filters.offset);
  }
  
  const rows = await db.query(queryStr, params);
  const prospects: Prospect[] = [];
  for (const row of rows) {
    const p = await getProspect(row.id);
    if (p) prospects.push(p);
  }
  return prospects;
}

/**
 * Marks a prospect as do not contact.
 */
export async function markDoNotContact(id: string): Promise<void> {
  await updateProspect(id, {
    consentStatus: 'DO_NOT_CONTACT',
    conversationState: 'DO_NOT_CONTACT',
  });
}

/**
 * Hard deletes a prospect for GDPR compliance.
 */
export async function deleteProspect(id: string): Promise<void> {
  const db = await getDb();
  await db.execute(`DELETE FROM sales_prospects WHERE id = ?`, [id]);
}

/**
 * Returns aggregated stats for prospects.
 */
export async function getProspectStats(): Promise<{ total: number, byState: Record<string, number>, bySource: Record<string, number>, avgIntentScore: number }> {
  const db = await getDb();
  
  const totalRow = await db.queryOne(`SELECT COUNT(*) as total, AVG(intent_score) as avg_intent FROM sales_prospects`);
  const total = Number(totalRow?.total || 0);
  const avgIntentScore = Number(totalRow?.avg_intent || 0);
  
  const stateRows = await db.query(`SELECT conversation_state, COUNT(*) as count FROM sales_prospects GROUP BY conversation_state`);
  const byState: Record<string, number> = {};
  for (const row of stateRows) {
    byState[row.conversation_state] = Number(row.count);
  }
  
  const sourceRows = await db.query(`SELECT source, COUNT(*) as count FROM sales_prospects GROUP BY source`);
  const bySource: Record<string, number> = {};
  for (const row of sourceRows) {
    bySource[row.source] = Number(row.count);
  }
  
  return { total, byState, bySource, avgIntentScore };
}
