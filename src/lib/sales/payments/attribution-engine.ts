/**
 * Attribution Engine
 * Connects revenue directly to the specific AI conversation that caused it.
 */

import { getDb } from '@/lib/db';
import { SalesOrder } from '@/types/sales';

export class AttributionEngine {
  async attributeRevenue(order: SalesOrder) {
    const db = getDb();
    
    await db.execute(`
      UPDATE sales_orders
      SET first_touch_source = ?, last_touch_source = ?, source_conversation_id = ?, agent_session_id = ?, source_campaign = ?
      WHERE id = ?
    `, [
      order.firstTouchSource, order.lastTouchSource, order.sourceConversationId, order.agentSessionId, order.sourceCampaign, order.id
    ]);

    return {
      orderId: order.id,
      firstTouchSource: order.firstTouchSource,
      lastTouchSource: order.lastTouchSource,
      sourceConversationId: order.sourceConversationId,
      agentSessionId: order.agentSessionId
    };
  }

  async getAttributionReport(startDate?: string, endDate?: string) {
    const db = getDb();
    let query = `
      SELECT
        channel as touch_source,
        campaign as source_campaign,
        COUNT(DISTINCT order_id) as conversions,
        SUM(net_amount) as total_revenue
      FROM sales_revenue_events
      WHERE event_type = 'CONFIRMED_REVENUE'
    `;
    const params: any[] = [];
    if (startDate) {
      query += ` AND created_at >= ?`;
      params.push(startDate);
    }
    if (endDate) {
      query += ` AND created_at <= ?`;
      params.push(endDate);
    }
    query += ` GROUP BY channel, campaign`;

    return db.query(query, params);
  }

  async getConversationRevenue(conversationId: string) {
    const db = getDb();
    const result = await db.queryOne(`
      SELECT SUM(net_amount) as total
      FROM sales_revenue_events
      WHERE event_type = 'CONFIRMED_REVENUE' AND conversation_id = ?
    `, [conversationId]);
    
    return parseFloat(result?.total || '0');
  }

  async proveConversationGeneratedRevenue(conversationId: string) {
    const db = getDb();
    
    const conversation = await db.queryOne(`SELECT * FROM sales_conversations WHERE id = ?`, [conversationId]);
    if (!conversation) return null;

    const prospect = await db.queryOne(`SELECT * FROM sales_prospects WHERE id = ?`, [conversation.prospect_id]);

    const order = await db.queryOne(`SELECT * FROM sales_orders WHERE source_conversation_id = ? AND status = 'COMPLETED'`, [conversationId]);
    if (!order) return null;

    const revenueEvent = await db.queryOne(`
      SELECT * FROM sales_revenue_events 
      WHERE order_id = ? AND event_type = 'CONFIRMED_REVENUE'
    `, [order.id]);

    if (!revenueEvent) return null;

    return {
      proof: `This $${revenueEvent.amount} sale came from this specific AI conversation.`,
      chain: {
        prospect,
        conversation,
        order,
        revenue: revenueEvent
      }
    };
  }
}
