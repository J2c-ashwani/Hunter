import { randomUUID } from 'crypto';
import { getDb } from '@/lib/db';
import { ObjectionCategory, ConversationMessage } from '@/types/sales';

/**
 * Classifies an incoming message into a known objection category using keyword matching.
 */
export function classifyObjection(message: string): ObjectionCategory {
  const msg = message.toLowerCase();

  if (/(expensive|too much|cost|afford|cheaper)/.test(msg)) return 'TOO_EXPENSIVE';
  if (/(does it work|proof|evidence|results)/.test(msg)) return 'NOT_SURE_IT_WORKS';
  if (/(compare|alternatives|other options|vs)/.test(msg)) return 'NEED_TO_COMPARE';
  if (/(not eligible|qualify|requirements)/.test(msg)) return 'NOT_ELIGIBLE';
  if (/(not now|later|not ready|thinking)/.test(msg)) return 'NOT_NOW';
  if (/(trust|scam|legitimate|real)/.test(msg)) return 'TRUST_CONCERN';
  if (/(privacy|data|personal information)/.test(msg)) return 'PRIVACY_CONCERN';
  if (/(feature|missing|doesn't have)/.test(msg)) return 'FEATURE_CONCERN';
  if (/(payment|secure|refund|money back)/.test(msg)) return 'PAYMENT_CONCERN';
  
  return 'NEED_MORE_INFORMATION';
}

/**
 * Handles an objection by returning an appropriate response and logging the event.
 */
export async function handleObjection(
  category: ObjectionCategory,
  productId: string,
  history: ConversationMessage[]
): Promise<{ response: string; resolved: boolean }> {
  let response = '';
  let resolved = true;

  switch (category) {
    case 'TOO_EXPENSIVE':
      response = "Our pricing is transparent and designed to offer long-term value. While it may seem like an investment upfront, the resources provided aim to significantly streamline your processes.";
      break;
    case 'NOT_SURE_IT_WORKS':
      response = "We rely on factual, verified data for all our tools. Our platforms are built to connect you directly with official resources and tested methods.";
      break;
    case 'NEED_MORE_INFORMATION':
      response = "I'd be happy to provide more details. Our product gives you access to a comprehensive database updated regularly with the latest opportunities.";
      break;
    case 'NEED_TO_COMPARE':
      response = "Compared to other options, our solution focuses on direct, verified data without hidden consulting fees.";
      break;
    case 'NOT_ELIGIBLE':
      response = "Eligibility can vary widely depending on the specific program. Our tools help filter options based on your unique profile.";
      break;
    case 'NOT_NOW':
      response = "No problem at all. Timing is important. Whenever you are ready to explore further, we will be here to assist you.";
      resolved = false;
      break;
    case 'TRUST_CONCERN':
      response = "We are a registered entity committed to transparency. All our data comes from official, publicly verifiable sources.";
      break;
    case 'PRIVACY_CONCERN':
      response = "Your privacy is our priority. We adhere to strict data protection standards and never sell your personal information.";
      break;
    case 'FEATURE_CONCERN':
      response = "Our core features are designed to meet the most critical needs. We are constantly updating our offerings based on real user feedback.";
      break;
    case 'PAYMENT_CONCERN':
      response = "Payments are processed through highly secure, industry-standard providers. We use trusted gateways to ensure your payment info is always safe.";
      break;
    default:
      response = "I understand your concern. Could you clarify what specific information would help you make a decision?";
      resolved = false;
  }

  // Record objection in DB
  const db = getDb();
  const lastMsg = history[history.length - 1];
  
  if (lastMsg) {
    const objectionId = `obj-${randomUUID()}`;
    await db.execute(
      'INSERT INTO sales_objections (id, conversation_id, prospect_id, category, original_message, agent_response, resolved, created_at) VALUES ($1, $2, $3, $4, $5, $6, $7, NOW())',
      [
        objectionId,
        lastMsg.conversationId,
        'system-generated', // Ideally we'd extract prospectId from conversation
        category,
        lastMsg.content,
        response,
        resolved
      ]
    );
  }

  return { response, resolved };
}
