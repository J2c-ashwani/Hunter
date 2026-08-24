import { randomUUID } from 'crypto';
import { getDb } from '@/lib/db';
import { Conversation, ConversationState, MessageRole, ConversationMessage, ChannelType } from '@/types/sales';

const VALID_TRANSITIONS: Record<ConversationState, ConversationState[]> = {
  NEW: ['ENGAGED', 'DO_NOT_CONTACT', 'LOST'],
  ENGAGED: ['QUALIFYING', 'DO_NOT_CONTACT', 'LOST'],
  QUALIFYING: ['QUALIFIED', 'UNQUALIFIED', 'DO_NOT_CONTACT', 'LOST'],
  QUALIFIED: ['PRODUCT_RECOMMENDED', 'DO_NOT_CONTACT', 'LOST'],
  PRODUCT_RECOMMENDED: ['OBJECTION', 'CHECKOUT_INTENT', 'DO_NOT_CONTACT', 'LOST'],
  OBJECTION: ['PRODUCT_RECOMMENDED', 'LOST', 'DO_NOT_CONTACT'],
  CHECKOUT_INTENT: ['CHECKOUT_STARTED', 'DO_NOT_CONTACT', 'LOST'],
  CHECKOUT_STARTED: ['CHECKOUT_ABANDONED', 'PURCHASE_PENDING', 'DO_NOT_CONTACT', 'LOST'],
  CHECKOUT_ABANDONED: ['CHECKOUT_STARTED', 'LOST', 'DO_NOT_CONTACT'],
  PURCHASE_PENDING: ['PURCHASE_CONFIRMED', 'LOST', 'DO_NOT_CONTACT'],
  PURCHASE_CONFIRMED: ['POST_PURCHASE', 'DO_NOT_CONTACT', 'LOST'],
  POST_PURCHASE: ['DO_NOT_CONTACT', 'LOST'],
  UNQUALIFIED: ['DO_NOT_CONTACT', 'LOST'],
  LOST: ['DO_NOT_CONTACT'],
  DO_NOT_CONTACT: ['LOST']
};

/**
 * Creates a new conversation.
 */
export async function createConversation(
  prospectId: string,
  channel: ChannelType,
  agentSessionId: string
): Promise<Conversation> {
  const id = `conv-${randomUUID().slice(0, 8)}`;
  const now = new Date().toISOString();
  
  const conversation: Conversation = {
    id,
    prospectId,
    channel,
    state: 'NEW',
    funnelStage: 'DISCOVER',
    messageCount: 0,
    lastMessageAt: now,
    agentSessionId,
    createdAt: now,
    updatedAt: now,
  };

  const db = await getDb();
  await db.execute(
    `INSERT INTO sales_conversations (
      id, prospect_id, channel, state, funnel_stage, message_count,
      last_message_at, agent_session_id, created_at, updated_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [
      conversation.id, conversation.prospectId, conversation.channel, conversation.state,
      conversation.funnelStage, conversation.messageCount, conversation.lastMessageAt,
      conversation.agentSessionId, conversation.createdAt, conversation.updatedAt
    ]
  );
  
  return conversation;
}

/**
 * Gets a conversation by ID.
 */
export async function getConversation(id: string): Promise<Conversation | null> {
  const db = await getDb();
  const row = await db.queryOne(`SELECT * FROM sales_conversations WHERE id = ?`, [id]);
  if (!row) return null;
  
  return {
    id: row.id,
    prospectId: row.prospect_id,
    productId: row.product_id,
    channel: row.channel as ChannelType,
    state: row.state as ConversationState,
    funnelStage: row.funnel_stage,
    messageCount: row.message_count,
    lastMessageAt: row.last_message_at,
    agentSessionId: row.agent_session_id,
    summary: row.summary,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

/**
 * Appends a message and updates the conversation.
 */
export async function addMessage(
  conversationId: string,
  role: MessageRole,
  content: string,
  metadata?: Record<string, unknown>
): Promise<ConversationMessage> {
  const db = await getDb();
  const id = `msg-${randomUUID().slice(0, 8)}`;
  const now = new Date().toISOString();
  
  const msg: ConversationMessage = {
    id,
    conversationId,
    role,
    content,
    metadata,
    createdAt: now
  };
  
  await db.execute(
    `INSERT INTO sales_conversation_messages (
      id, conversation_id, role, content, metadata, created_at
    ) VALUES (?, ?, ?, ?, ?, ?)`,
    [id, conversationId, role, content, metadata ? JSON.stringify(metadata) : null, now]
  );
  
  await db.execute(
    `UPDATE sales_conversations 
     SET message_count = message_count + 1, last_message_at = ?, updated_at = ? 
     WHERE id = ?`,
    [now, now, conversationId]
  );
  
  return msg;
}

/**
 * Validates and applies a state transition.
 */
export async function transitionState(conversationId: string, newState: ConversationState): Promise<void> {
  const conv = await getConversation(conversationId);
  if (!conv) throw new Error(`Conversation not found: ${conversationId}`);
  
  const allowed = VALID_TRANSITIONS[conv.state] || [];
  if (!allowed.includes(newState)) {
    throw new Error(`Invalid state transition from ${conv.state} to ${newState}`);
  }
  
  const db = await getDb();
  const now = new Date().toISOString();
  await db.execute(
    `UPDATE sales_conversations SET state = ?, updated_at = ? WHERE id = ?`,
    [newState, now, conversationId]
  );
}

/**
 * Gets all messages for a conversation ordered by creation date.
 */
export async function getConversationHistory(conversationId: string): Promise<ConversationMessage[]> {
  const db = await getDb();
  const rows = await db.query(
    `SELECT * FROM sales_conversation_messages WHERE conversation_id = ? ORDER BY created_at ASC`,
    [conversationId]
  );
  
  return rows.map(r => ({
    id: r.id,
    conversationId: r.conversation_id,
    role: r.role as MessageRole,
    content: r.content,
    metadata: r.metadata ? JSON.parse(r.metadata) : undefined,
    createdAt: r.created_at
  }));
}

/**
 * Lists non-terminal active conversations.
 */
export async function getActiveConversations(filters?: { prospectId?: string }): Promise<Conversation[]> {
  const terminalStates = ['DO_NOT_CONTACT', 'LOST', 'UNQUALIFIED', 'POST_PURCHASE'];
  const placeholders = terminalStates.map(() => '?').join(',');
  const params: any[] = [...terminalStates];
  
  let query = `SELECT id FROM sales_conversations WHERE state NOT IN (${placeholders})`;
  
  if (filters?.prospectId) {
    query += ` AND prospect_id = ?`;
    params.push(filters.prospectId);
  }
  
  const db = await getDb();
  const rows = await db.query(query, params);
  
  const convs: Conversation[] = [];
  for (const row of rows) {
    const c = await getConversation(row.id);
    if (c) convs.push(c);
  }
  return convs;
}
