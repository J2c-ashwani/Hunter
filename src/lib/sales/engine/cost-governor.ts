/**
 * Cost Governor — Hard Revenue-per-Dollar-Spent Gate
 * System: Autonomous AI Sales & Revenue Agent
 *
 * Tracks AI spend per conversation, per channel. Calculates net contribution.
 * Auto-pauses channels that consistently lose money AFTER minimum sample
 * size and observation window are met (prevents premature shutdown).
 */

import { getDb } from '@/lib/db';
import { getSalesSettings } from '../config/sales-settings';

export interface CostReport {
  totalAiCost: number;
  totalChannelCost: number;
  totalCost: number;
  totalRevenue: number;
  netContribution: number;
  costPerConversation: number;
  costPerProspect: number;
  revenuePerConversation: number;
  conversationCount: number;
  prospectCount: number;
}

export interface ChannelCostReport {
  channel: string;
  aiCost: number;
  revenue: number;
  netContribution: number;
  conversationCount: number;
  sampleDays: number;
  shouldPause: boolean;
  pauseReason?: string;
}

/**
 * Records an AI cost entry for tracking spend.
 */
export async function recordAiCost(entry: {
  model: string;
  tokensInput: number;
  tokensOutput: number;
  cost: number;
  purpose: string;
  prospectId?: string;
  conversationId?: string;
}): Promise<void> {
  const db = getDb();
  const { randomUUID } = await import('crypto');
  const id = `aicost-${randomUUID().slice(0, 8)}`;

  await db.execute(`
    INSERT INTO sales_ai_cost_log (id, model, tokens_input, tokens_output, cost, purpose, prospect_id, conversation_id)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?)
  `, [id, entry.model, entry.tokensInput, entry.tokensOutput, entry.cost, entry.purpose, entry.prospectId || null, entry.conversationId || null]);
}

/**
 * Gets today's total AI spend.
 */
export async function getTodayAiSpend(): Promise<number> {
  const db = getDb();
  const row = await db.queryOne(`
    SELECT COALESCE(SUM(cost), 0) as total
    FROM sales_ai_cost_log
    WHERE timestamp >= CURRENT_DATE
  `);
  return Number(row?.total || 0);
}

/**
 * Checks if the daily AI budget has been exceeded.
 */
export async function isBudgetExceeded(): Promise<boolean> {
  const settings = await getSalesSettings();
  const spent = await getTodayAiSpend();
  return spent >= settings.maxAiSpendPerDay;
}

/**
 * Gets an overall cost report for a date range.
 */
export async function getCostReport(days: number = 30): Promise<CostReport> {
  const db = getDb();

  // Total AI cost
  const costRow = await db.queryOne(`
    SELECT COALESCE(SUM(cost), 0) as total_cost
    FROM sales_ai_cost_log
    WHERE timestamp >= CURRENT_DATE - INTERVAL '${days} days'
  `);

  // Total revenue (confirmed only)
  const revRow = await db.queryOne(`
    SELECT COALESCE(SUM(net_amount), 0) as total_revenue
    FROM sales_revenue_events
    WHERE event_type = 'CONFIRMED_REVENUE'
    AND created_at >= CURRENT_DATE - INTERVAL '${days} days'
  `);

  // Conversation count
  const convRow = await db.queryOne(`
    SELECT COUNT(*) as count
    FROM sales_conversations
    WHERE created_at >= CURRENT_DATE - INTERVAL '${days} days'
  `);

  // Prospect count
  const prospRow = await db.queryOne(`
    SELECT COUNT(*) as count
    FROM sales_prospects
    WHERE created_at >= CURRENT_DATE - INTERVAL '${days} days'
  `);

  const totalAiCost = Number(costRow?.total_cost || 0);
  const totalRevenue = Number(revRow?.total_revenue || 0);
  const conversationCount = Number(convRow?.count || 0);
  const prospectCount = Number(prospRow?.count || 0);

  return {
    totalAiCost,
    totalChannelCost: 0, // No paid channels in MVP
    totalCost: totalAiCost,
    totalRevenue,
    netContribution: totalRevenue - totalAiCost,
    costPerConversation: conversationCount > 0 ? totalAiCost / conversationCount : 0,
    costPerProspect: prospectCount > 0 ? totalAiCost / prospectCount : 0,
    revenuePerConversation: conversationCount > 0 ? totalRevenue / conversationCount : 0,
    conversationCount,
    prospectCount,
  };
}

/**
 * Evaluates whether a channel should be auto-paused based on negative ROI.
 *
 * IMPORTANT: Does NOT pause immediately. Requires:
 * - minimum sample size (default 20 conversations)
 * - minimum observation window (default 7 days)
 *
 * This prevents a first conversation costing $0.40 with $0 revenue from
 * immediately shutting down the channel.
 */
export async function evaluateChannelHealth(channel: string): Promise<ChannelCostReport> {
  const db = getDb();
  const settings = await getSalesSettings();

  // AI cost for this channel
  const costRow = await db.queryOne(`
    SELECT COALESCE(SUM(c.cost), 0) as ai_cost, COUNT(DISTINCT c.conversation_id) as conv_count
    FROM sales_ai_cost_log c
    INNER JOIN sales_conversations sc ON c.conversation_id = sc.id
    WHERE sc.channel = ?
  `, [channel]);

  // Revenue for this channel
  const revRow = await db.queryOne(`
    SELECT COALESCE(SUM(net_amount), 0) as revenue
    FROM sales_revenue_events
    WHERE event_type = 'CONFIRMED_REVENUE'
    AND channel = ?
  `, [channel]);

  // Days since first conversation on this channel
  const ageRow = await db.queryOne(`
    SELECT MIN(created_at) as first_date
    FROM sales_conversations
    WHERE channel = ?
  `, [channel]);

  const aiCost = Number(costRow?.ai_cost || 0);
  const revenue = Number(revRow?.revenue || 0);
  const conversationCount = Number(costRow?.conv_count || 0);
  const netContribution = revenue - aiCost;

  let sampleDays = 0;
  if (ageRow?.first_date) {
    const first = new Date(ageRow.first_date);
    sampleDays = Math.floor((Date.now() - first.getTime()) / (1000 * 60 * 60 * 24));
  }

  // Should we auto-pause?
  let shouldPause = false;
  let pauseReason: string | undefined;

  if (
    settings.costGovernorEnabled &&
    conversationCount >= settings.costGovernorMinSampleSize &&
    sampleDays >= settings.costGovernorMinObservationDays &&
    netContribution < 0
  ) {
    shouldPause = true;
    pauseReason = `Negative ROI: ${conversationCount} conversations over ${sampleDays} days. ` +
      `AI cost: $${aiCost.toFixed(2)}, Revenue: $${revenue.toFixed(2)}, ` +
      `Net: -$${Math.abs(netContribution).toFixed(2)}`;
  }

  return {
    channel,
    aiCost,
    revenue,
    netContribution,
    conversationCount,
    sampleDays,
    shouldPause,
    pauseReason,
  };
}
