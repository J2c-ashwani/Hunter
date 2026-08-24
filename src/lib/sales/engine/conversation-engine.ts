import { randomUUID } from 'crypto';
import { getDb } from '@/lib/db';
import { Conversation, Prospect, ConversationState, FunnelStage, ConversationMessage } from '@/types/sales';
// @ts-ignore
import { scoreIntent } from './intent-scorer';
// @ts-ignore
import { classifyObjection, handleObjection } from './objection-handler';
import { FSIDigitalSalesAgent } from '../agents/fsi-digital-agent';
import { TwinGenieSalesAgent } from '../agents/twingenie-agent';

export interface EngineTurnResult {
  response: string;
  newState: ConversationState;
  funnelStage: FunnelStage;
  suggestedAction?: string;
}

/**
 * Conversation Engine
 * Main entry point for processing incoming prospect messages and routing them through the sales funnel.
 */
export class ConversationEngine {
  private fsiAgent = new FSIDigitalSalesAgent();
  private twinGenieAgent = new TwinGenieSalesAgent();

  public async processTurn(
    conversationId: string,
    message: string
  ): Promise<EngineTurnResult> {
    const db = getDb();

    // 1. Load conversation and prospect
    const conversation = await db.queryOne(
      'SELECT * FROM sales_conversations WHERE id = $1',
      [conversationId]
    ) as Conversation | null;

    if (!conversation) {
      throw new Error(`Conversation not found: ${conversationId}`);
    }

    const prospect = await db.queryOne(
      'SELECT * FROM sales_prospects WHERE id = $1',
      [conversation.prospectId]
    ) as Prospect | null;

    if (!prospect) {
      throw new Error(`Prospect not found: ${conversation.prospectId}`);
    }

    // 2. Add prospect message to conversation
    const messageId = `msg-${randomUUID()}`;
    await db.execute(
      'INSERT INTO sales_messages (id, conversation_id, role, content, created_at) VALUES ($1, $2, $3, $4, NOW())',
      [messageId, conversation.id, 'PROSPECT', message]
    );

    const history = await db.query(
      'SELECT * FROM sales_messages WHERE conversation_id = $1 ORDER BY created_at ASC',
      [conversation.id]
    ) as ConversationMessage[];

    // 3. Score intent
    const mockIntentScore = 10; 
    let newIntentScore = prospect.intentScore + mockIntentScore;
    if (newIntentScore > 100) newIntentScore = 100;

    // 4. State machine & routing
    let currentState = conversation.state;
    let agentResponse = '';
    let funnelStage = conversation.funnelStage;
    let suggestedAction = '';

    const productId = conversation.productId || 'fsi-digital'; // default router behavior for MVP
    let agentResult;

    if (currentState === 'OBJECTION') {
      const objectionCategory = classifyObjection(message);
      const objectionResult = await handleObjection(objectionCategory, productId, history);
      agentResponse = objectionResult.response;
      if (objectionResult.resolved) {
        currentState = 'PRODUCT_RECOMMENDED';
      }
    } else if (currentState === 'CHECKOUT_STARTED' || currentState === 'PURCHASE_PENDING') {
      agentResponse = "I'm checking on your payment status. Once confirmed, we'll get you started right away!";
    } else if (currentState === 'PURCHASE_CONFIRMED') {
      agentResponse = "Thank you for your purchase! We are excited to help you achieve your goals.";
      currentState = 'POST_PURCHASE';
    } else {
      // 5. Route to appropriate agent based on product
      if (productId === 'twingenie') {
        agentResult = await this.twinGenieAgent.handleInquiry(prospect, message, history);
      } else {
        agentResult = await this.fsiAgent.handleInquiry(prospect, message, history);
      }
      agentResponse = agentResult.response;
      funnelStage = agentResult.funnelStage;
      suggestedAction = agentResult.suggestedAction;

      // 7. Transition state based on agent output
      if (agentResult.checkoutUrl) {
        currentState = 'CHECKOUT_INTENT';
      } else if (currentState === 'NEW') {
        currentState = 'ENGAGED';
      }
    }

    // 6. Add agent response to conversation
    const agentMsgId = `msg-${randomUUID()}`;
    await db.execute(
      'INSERT INTO sales_messages (id, conversation_id, role, content, created_at) VALUES ($1, $2, $3, $4, NOW())',
      [agentMsgId, conversation.id, 'AGENT', agentResponse]
    );

    // 8. Update conversation and prospect
    await db.execute(
      'UPDATE sales_conversations SET state = $1, funnel_stage = $2, last_message_at = NOW(), message_count = message_count + 2 WHERE id = $3',
      [currentState, funnelStage, conversation.id]
    );

    await db.execute(
      'UPDATE sales_prospects SET intent_score = $1, conversation_state = $2, updated_at = NOW() WHERE id = $3',
      [newIntentScore, currentState, prospect.id]
    );

    // 9. Return response
    return {
      response: agentResponse,
      newState: currentState,
      funnelStage,
      suggestedAction
    };
  }
}
