/**
 * Revenue Ledger
 * Immutable event-sourced ledger for recording and deriving real sales revenue
 */

import { getDb } from '@/lib/db';
import { SalesOrder, SalesRevenueEvent, PaymentProvider, RevenueEventType } from '@/types/sales';
import { PaymentVerificationResult } from './payment-provider';
import { randomUUID } from 'crypto';

export class RevenueLedger {
  async recordRevenue(order: SalesOrder, verification: PaymentVerificationResult, webhookEventId?: string): Promise<SalesRevenueEvent> {
    if (verification.status !== 'PAYMENT_CONFIRMED') {
      throw new Error('Only PAYMENT_CONFIRMED can be recorded as revenue');
    }

    const db = getDb();
    const eventId = `rev-${randomUUID()}`;
    const now = new Date().toISOString();

    const event: SalesRevenueEvent = {
      id: eventId,
      orderId: order.id,
      productId: order.productId,
      provider: order.provider,
      providerTransactionId: verification.transactionId,
      eventType: 'CONFIRMED_REVENUE',
      amount: verification.amount,
      fees: verification.fees,
      netAmount: verification.netAmount,
      currency: verification.currency,
      prospectId: order.prospectId,
      conversationId: order.conversationId,
      agentSessionId: order.agentSessionId,
      channel: order.firstTouchSource,
      campaign: order.sourceCampaign,
      verifiedAt: now,
      verificationMethod: webhookEventId ? 'WEBHOOK' : 'API_POLL',
      webhookEventId,
      createdAt: now
    };

    await db.execute(`
      INSERT INTO sales_revenue_events (
        id, order_id, product_id, provider, provider_transaction_id, event_type,
        amount, fees, net_amount, currency, prospect_id, conversation_id,
        agent_session_id, channel, campaign, verified_at, verification_method,
        webhook_event_id, created_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `, [
      event.id, event.orderId, event.productId, event.provider, event.providerTransactionId, event.eventType,
      event.amount, event.fees, event.netAmount, event.currency, event.prospectId, event.conversationId,
      event.agentSessionId, event.channel, event.campaign, event.verifiedAt, event.verificationMethod,
      event.webhookEventId, event.createdAt
    ]);

    return event;
  }

  async recordRefund(orderId: string, amount: number, providerTransactionId: string, webhookEventId?: string): Promise<SalesRevenueEvent> {
    return this.recordNegativeEvent('REFUND', orderId, amount, providerTransactionId, webhookEventId);
  }

  async recordChargeback(orderId: string, amount: number, providerTransactionId: string, webhookEventId?: string): Promise<SalesRevenueEvent> {
    return this.recordNegativeEvent('CHARGEBACK', orderId, amount, providerTransactionId, webhookEventId);
  }

  private async recordNegativeEvent(eventType: RevenueEventType, orderId: string, amount: number, providerTransactionId: string, webhookEventId?: string): Promise<SalesRevenueEvent> {
    const db = getDb();
    
    const order = await db.queryOne(`SELECT * FROM sales_orders WHERE id = ?`, [orderId]);
    if (!order) throw new Error(`Order not found: ${orderId}`);
    
    const eventId = `rev-${randomUUID()}`;
    const now = new Date().toISOString();

    const event: SalesRevenueEvent = {
      id: eventId,
      orderId: orderId,
      productId: order.product_id,
      provider: order.provider as PaymentProvider,
      providerTransactionId,
      eventType,
      amount,
      fees: 0,
      netAmount: -amount,
      currency: order.currency,
      prospectId: order.prospect_id,
      conversationId: order.conversation_id,
      agentSessionId: order.agent_session_id,
      channel: order.first_touch_source,
      campaign: order.source_campaign,
      verifiedAt: now,
      verificationMethod: webhookEventId ? 'WEBHOOK' : 'API_POLL',
      webhookEventId,
      createdAt: now
    };

    await db.execute(`
      INSERT INTO sales_revenue_events (
        id, order_id, product_id, provider, provider_transaction_id, event_type,
        amount, fees, net_amount, currency, prospect_id, conversation_id,
        agent_session_id, channel, campaign, verified_at, verification_method,
        webhook_event_id, created_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `, [
      event.id, event.orderId, event.productId, event.provider, event.providerTransactionId, event.eventType,
      event.amount, event.fees, event.netAmount, event.currency, event.prospectId, event.conversationId,
      event.agentSessionId, event.channel, event.campaign, event.verifiedAt, event.verificationMethod,
      event.webhookEventId, event.createdAt
    ]);

    return event;
  }

  async getRevenueSummary(startDate?: string, endDate?: string) {
    const db = getDb();
    let query = `
      SELECT
        COALESCE(SUM(CASE WHEN event_type='CONFIRMED_REVENUE' THEN amount ELSE 0 END), 0) as gross_revenue,
        COALESCE(SUM(CASE WHEN event_type='CONFIRMED_REVENUE' THEN fees ELSE 0 END), 0) as total_fees,
        COALESCE(SUM(CASE WHEN event_type='REFUND' THEN amount ELSE 0 END), 0) as total_refunds,
        COALESCE(SUM(CASE WHEN event_type='CHARGEBACK' THEN amount ELSE 0 END), 0) as total_chargebacks
      FROM sales_revenue_events
      WHERE 1=1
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

    const row = await db.queryOne(query, params);
    
    const grossRevenue = parseFloat(row?.gross_revenue || '0');
    const totalFees = parseFloat(row?.total_fees || '0');
    const totalRefunds = parseFloat(row?.total_refunds || '0');
    const totalChargebacks = parseFloat(row?.total_chargebacks || '0');
    const netRevenue = grossRevenue - totalFees - totalRefunds - totalChargebacks;

    return {
      grossRevenue,
      totalFees,
      totalRefunds,
      totalChargebacks,
      netRevenue
    };
  }

  async getRevenueByProduct(startDate?: string, endDate?: string) {
    const db = getDb();
    let query = `
      SELECT
        product_id,
        COALESCE(SUM(CASE WHEN event_type='CONFIRMED_REVENUE' THEN amount ELSE 0 END), 0) as gross_revenue,
        COALESCE(SUM(CASE WHEN event_type='CONFIRMED_REVENUE' THEN fees ELSE 0 END), 0) as total_fees,
        COALESCE(SUM(CASE WHEN event_type='REFUND' THEN amount ELSE 0 END), 0) as total_refunds,
        COALESCE(SUM(CASE WHEN event_type='CHARGEBACK' THEN amount ELSE 0 END), 0) as total_chargebacks
      FROM sales_revenue_events
      WHERE 1=1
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
    query += ` GROUP BY product_id`;

    const rows = await db.query(query, params);
    return rows.map(r => {
      const gross = parseFloat(r.gross_revenue || '0');
      const fees = parseFloat(r.total_fees || '0');
      const refunds = parseFloat(r.total_refunds || '0');
      const chargebacks = parseFloat(r.total_chargebacks || '0');
      return {
        productId: r.product_id,
        grossRevenue: gross,
        totalFees: fees,
        totalRefunds: refunds,
        totalChargebacks: chargebacks,
        netRevenue: gross - fees - refunds - chargebacks
      };
    });
  }

  async getRevenueTimeSeries(days: number = 30) {
    const db = getDb();
    const pgQuery = `
      SELECT
        DATE(created_at) as date,
        COALESCE(SUM(CASE WHEN event_type='CONFIRMED_REVENUE' THEN amount ELSE 0 END), 0) as gross,
        COALESCE(SUM(CASE WHEN event_type='REFUND' THEN amount ELSE 0 END), 0) as refunds
      FROM sales_revenue_events
      WHERE created_at >= NOW() - INTERVAL '${days} days'
      GROUP BY DATE(created_at)
      ORDER BY date ASC
    `;
    
    return db.query(pgQuery);
  }

  async getRevenueEvents(limit: number = 50) {
    const db = getDb();
    return db.query(`
      SELECT * FROM sales_revenue_events
      ORDER BY created_at DESC
      LIMIT ?
    `, [limit]);
  }
}
