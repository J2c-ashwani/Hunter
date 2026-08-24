/**
 * Sales Settings Manager
 * System: Autonomous AI Sales & Revenue Agent
 *
 * Loads/saves settings from sales_settings table.
 * Separate from Hunter system_settings — complete isolation.
 */

import { getDb } from '@/lib/db';
import { SalesSettings, SalesMode, AcquisitionMode, ProductStatus } from '@/types/sales';

const SETTINGS_ID = 'sales-settings-global';

/**
 * Loads current sales settings from the database.
 */
export async function getSalesSettings(): Promise<SalesSettings> {
  const db = getDb();
  const row = await db.queryOne('SELECT * FROM sales_settings WHERE id = ?', [SETTINGS_ID]);

  if (!row) {
    // Return safe defaults if no row exists yet
    return {
      id: SETTINGS_ID,
      fsiDigitalEnabled: true,
      twinGenieEnabled: true,
      twinGeniePublicStatus: 'PRELAUNCH',
      salesMode: 'SALES_DRY_RUN',
      acquisitionMode: 'INBOUND',
      salesAgentPaused: false,
      maxNewProspectsPerDay: 50,
      maxOutboundConversationsPerDay: 0,
      maxFollowupsPerDay: 10,
      maxMessagesPerProspect: 20,
      maxAiSpendPerDay: 5.0,
      followupEnabled: false,
      costGovernorEnabled: true,
      costGovernorMinSampleSize: 20,
      costGovernorMinObservationDays: 7,
      updatedAt: new Date().toISOString(),
    };
  }

  return {
    id: row.id,
    fsiDigitalEnabled: Boolean(row.fsi_digital_enabled),
    twinGenieEnabled: Boolean(row.twingenie_enabled),
    twinGeniePublicStatus: row.twingenie_public_status as ProductStatus,
    salesMode: row.sales_mode as SalesMode,
    acquisitionMode: row.acquisition_mode as AcquisitionMode,
    salesAgentPaused: Boolean(row.sales_agent_paused),
    maxNewProspectsPerDay: Number(row.max_new_prospects_per_day),
    maxOutboundConversationsPerDay: Number(row.max_outbound_conversations_per_day),
    maxFollowupsPerDay: Number(row.max_followups_per_day),
    maxMessagesPerProspect: Number(row.max_messages_per_prospect),
    maxAiSpendPerDay: Number(row.max_ai_spend_per_day),
    followupEnabled: Boolean(row.followup_enabled),
    costGovernorEnabled: Boolean(row.cost_governor_enabled),
    costGovernorMinSampleSize: Number(row.cost_governor_min_sample_size),
    costGovernorMinObservationDays: Number(row.cost_governor_min_observation_days),
    alertWebhookUrl: row.alert_webhook_url || undefined,
    updatedAt: row.updated_at,
  };
}

/**
 * Updates sales settings. Only provided fields are changed.
 */
export async function updateSalesSettings(updates: Partial<SalesSettings>): Promise<SalesSettings> {
  const db = getDb();
  const current = await getSalesSettings();
  const now = new Date().toISOString();

  await db.execute(`
    UPDATE sales_settings SET
      fsi_digital_enabled = ?,
      twingenie_enabled = ?,
      twingenie_public_status = ?,
      sales_mode = ?,
      acquisition_mode = ?,
      sales_agent_paused = ?,
      max_new_prospects_per_day = ?,
      max_outbound_conversations_per_day = ?,
      max_followups_per_day = ?,
      max_messages_per_prospect = ?,
      max_ai_spend_per_day = ?,
      followup_enabled = ?,
      cost_governor_enabled = ?,
      cost_governor_min_sample_size = ?,
      cost_governor_min_observation_days = ?,
      alert_webhook_url = ?,
      updated_at = ?
    WHERE id = ?
  `, [
    updates.fsiDigitalEnabled ?? current.fsiDigitalEnabled,
    updates.twinGenieEnabled ?? current.twinGenieEnabled,
    updates.twinGeniePublicStatus ?? current.twinGeniePublicStatus,
    updates.salesMode ?? current.salesMode,
    updates.acquisitionMode ?? current.acquisitionMode,
    updates.salesAgentPaused ?? current.salesAgentPaused,
    updates.maxNewProspectsPerDay ?? current.maxNewProspectsPerDay,
    updates.maxOutboundConversationsPerDay ?? current.maxOutboundConversationsPerDay,
    updates.maxFollowupsPerDay ?? current.maxFollowupsPerDay,
    updates.maxMessagesPerProspect ?? current.maxMessagesPerProspect,
    updates.maxAiSpendPerDay ?? current.maxAiSpendPerDay,
    updates.followupEnabled ?? current.followupEnabled,
    updates.costGovernorEnabled ?? current.costGovernorEnabled,
    updates.costGovernorMinSampleSize ?? current.costGovernorMinSampleSize,
    updates.costGovernorMinObservationDays ?? current.costGovernorMinObservationDays,
    updates.alertWebhookUrl ?? current.alertWebhookUrl ?? null,
    now,
    SETTINGS_ID,
  ]);

  return getSalesSettings();
}

/**
 * Checks if the sales agent should be running.
 */
export async function isSalesAgentActive(): Promise<boolean> {
  const settings = await getSalesSettings();
  return !settings.salesAgentPaused && settings.salesMode !== 'SALES_DRY_RUN';
}

/**
 * Checks if outbound acquisition is permitted.
 */
export async function isOutboundPermitted(): Promise<boolean> {
  const settings = await getSalesSettings();
  return settings.acquisitionMode === 'OUTBOUND' && settings.salesMode === 'SALES_LIVE';
}
