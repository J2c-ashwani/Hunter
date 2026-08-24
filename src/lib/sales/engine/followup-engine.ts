/**
 * Follow-up Engine — Configurable, Policy-Driven
 * System: Autonomous AI Sales & Revenue Agent
 *
 * Schedules and processes follow-ups based on configurable policies.
 * Default policy: [0, 1, 3, 7] days, but configurable per product.
 *
 * IMPORTANT: Follow-up is DISABLED by default in the MVP.
 * Only activates after core conversion is proven (settings.followupEnabled = true).
 * Only triggers after abandoned conversations or checkout events — NOT on first contact.
 */

import { getDb } from '@/lib/db';
import { FollowUp, FollowUpPolicy, FollowUpStatus } from '@/types/sales';
import { getSalesSettings } from '../config/sales-settings';
import { randomUUID } from 'crypto';

/** Default follow-up policy. Configurable per product. */
export const DEFAULT_FOLLOWUP_POLICY: FollowUpPolicy = {
  id: 'default',
  sequence: [0, 1, 3, 7],    // Days after last contact
  maxFollowups: 4,
  cooldownHours: 24,
  immediateFollowupEnabled: false,
};

/**
 * Schedules a follow-up sequence for a prospect.
 * Only schedules if follow-up is enabled AND prospect hasn't reached max.
 */
export async function scheduleFollowUp(
  prospectId: string,
  conversationId: string | undefined,
  channel: string,
  policy: FollowUpPolicy = DEFAULT_FOLLOWUP_POLICY
): Promise<FollowUp | null> {
  const settings = await getSalesSettings();

  if (!settings.followupEnabled) {
    return null; // Follow-up disabled globally
  }

  const db = getDb();

  // Check prospect hasn't reached max follow-ups
  const prospectRow = await db.queryOne(
    'SELECT total_followups, max_followups_reached, consent_status FROM sales_prospects WHERE id = ?',
    [prospectId]
  );

  if (!prospectRow) return null;
  if (prospectRow.consent_status === 'DO_NOT_CONTACT' || prospectRow.consent_status === 'OPTED_OUT') return null;
  if (Boolean(prospectRow.max_followups_reached)) return null;
  if (Number(prospectRow.total_followups) >= policy.maxFollowups) {
    await db.execute(
      'UPDATE sales_prospects SET max_followups_reached = TRUE, updated_at = NOW() WHERE id = ?',
      [prospectId]
    );
    return null;
  }

  // Check cooldown — no follow-up within cooldownHours of last contact
  const lastFollowup = await db.queryOne(`
    SELECT MAX(scheduled_at) as last_scheduled
    FROM sales_followups
    WHERE prospect_id = ? AND status IN ('SCHEDULED', 'SENT')
  `, [prospectId]);

  if (lastFollowup?.last_scheduled) {
    const lastTime = new Date(lastFollowup.last_scheduled).getTime();
    const cooldownMs = policy.cooldownHours * 60 * 60 * 1000;
    if (Date.now() - lastTime < cooldownMs) {
      return null; // Still within cooldown
    }
  }

  // Determine next step in sequence
  const currentStep = Number(prospectRow.total_followups);
  if (currentStep >= policy.sequence.length) return null;

  const daysUntilFollowup = policy.sequence[currentStep];
  const scheduledAt = new Date(Date.now() + daysUntilFollowup * 24 * 60 * 60 * 1000);

  const id = `fu-${randomUUID().slice(0, 8)}`;
  const followup: FollowUp = {
    id,
    prospectId,
    conversationId,
    channel: channel as FollowUp['channel'],
    scheduledAt: scheduledAt.toISOString(),
    status: 'SCHEDULED',
    sequenceStep: currentStep,
    content: '', // Content will be generated when the follow-up is processed
    createdAt: new Date().toISOString(),
  };

  await db.execute(`
    INSERT INTO sales_followups (id, prospect_id, conversation_id, channel, scheduled_at, status, sequence_step, content)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?)
  `, [id, prospectId, conversationId || null, channel, followup.scheduledAt, 'SCHEDULED', currentStep, '']);

  return followup;
}

/**
 * Gets the pending follow-up queue (scheduled and past due).
 */
export async function getFollowUpQueue(): Promise<FollowUp[]> {
  const db = getDb();
  const rows = await db.query(`
    SELECT * FROM sales_followups
    WHERE status = 'SCHEDULED' AND scheduled_at <= NOW()
    ORDER BY scheduled_at ASC
    LIMIT 50
  `);

  return rows.map(mapFollowUp);
}

/**
 * Processes all due follow-ups. Called by the sales worker daemon.
 * Returns the count of follow-ups processed.
 */
export async function processScheduledFollowUps(): Promise<number> {
  const settings = await getSalesSettings();
  if (!settings.followupEnabled) return 0;

  const queue = await getFollowUpQueue();
  const db = getDb();
  let processed = 0;

  // Enforce daily limit
  const todayCount = await db.queryOne(`
    SELECT COUNT(*) as count
    FROM sales_followups
    WHERE status = 'SENT' AND sent_at >= CURRENT_DATE
  `);
  const todaySent = Number(todayCount?.count || 0);

  for (const followup of queue) {
    if (todaySent + processed >= settings.maxFollowupsPerDay) break;

    // Re-check consent before sending
    const prospect = await db.queryOne(
      'SELECT consent_status FROM sales_prospects WHERE id = ?',
      [followup.prospectId]
    );
    if (!prospect || prospect.consent_status === 'DO_NOT_CONTACT' || prospect.consent_status === 'OPTED_OUT') {
      await db.execute(
        'UPDATE sales_followups SET status = ?, updated_at = NOW() WHERE id = ?',
        ['CANCELLED', followup.id]
      );
      continue;
    }

    // For MVP: mark as SENT and update prospect follow-up count.
    // Actual channel-specific sending (email, chat) is deferred to post-MVP.
    await db.execute(`
      UPDATE sales_followups SET status = 'SENT', sent_at = NOW() WHERE id = ?
    `, [followup.id]);

    await db.execute(`
      UPDATE sales_prospects
      SET total_followups = total_followups + 1, last_contact_at = NOW(), updated_at = NOW()
      WHERE id = ?
    `, [followup.prospectId]);

    processed++;
  }

  return processed;
}

/**
 * Cancels all pending follow-ups for a prospect.
 */
export async function cancelFollowUps(prospectId: string): Promise<number> {
  const db = getDb();
  const result = await db.execute(`
    UPDATE sales_followups SET status = 'CANCELLED'
    WHERE prospect_id = ? AND status = 'SCHEDULED'
  `, [prospectId]);
  return Number(result?.rowCount || 0);
}

function mapFollowUp(row: Record<string, unknown>): FollowUp {
  return {
    id: row.id as string,
    prospectId: row.prospect_id as string,
    conversationId: row.conversation_id as string | undefined,
    channel: row.channel as FollowUp['channel'],
    scheduledAt: row.scheduled_at as string,
    sentAt: row.sent_at as string | undefined,
    status: row.status as FollowUpStatus,
    sequenceStep: Number(row.sequence_step),
    messageVariantId: row.message_variant_id as string | undefined,
    subject: row.subject as string | undefined,
    content: row.content as string,
    createdAt: row.created_at as string,
  };
}
