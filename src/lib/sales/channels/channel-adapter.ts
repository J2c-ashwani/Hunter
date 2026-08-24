/**
 * Channel Adapter — Base Interface & Factory
 * System: Autonomous AI Sales & Revenue Agent
 *
 * MVP: Only WEBSITE_CHAT is implemented. Other channels are deferred.
 */

import { ChannelType, ChannelConfig } from '@/types/sales';
import { getDb } from '@/lib/db';

export interface ChannelCapability {
  canDiscover: boolean;
  canContact: boolean;
  canFollowUp: boolean;
  automationAllowed: boolean;
  rateLimit: number;
  consentRequirement: 'OPT_IN' | 'IMPLICIT' | 'EXPLICIT';
}

export interface IChannelAdapter {
  channelType: ChannelType;
  getCapabilities(): ChannelCapability;
  isEnabled(): Promise<boolean>;
}

/**
 * Loads channel configuration from the database.
 */
export async function getChannelConfig(channelType: ChannelType): Promise<ChannelConfig | null> {
  const db = getDb();
  const row = await db.queryOne('SELECT * FROM sales_channel_config WHERE channel_type = ?', [channelType]);
  if (!row) return null;

  return {
    id: row.id,
    channelType: row.channel_type as ChannelType,
    name: row.name,
    enabled: Boolean(row.enabled),
    canDiscover: Boolean(row.can_discover),
    canContact: Boolean(row.can_contact),
    canFollowUp: Boolean(row.can_follow_up),
    automationAllowed: Boolean(row.automation_allowed),
    rateLimit: Number(row.rate_limit),
    consentRequirement: row.consent_requirement as 'OPT_IN' | 'IMPLICIT' | 'EXPLICIT',
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

/**
 * Validates that an action is permitted on a given channel.
 */
export async function validateChannelAction(
  channelType: ChannelType,
  action: 'discover' | 'contact' | 'follow_up'
): Promise<{ allowed: boolean; reason: string }> {
  const config = await getChannelConfig(channelType);

  if (!config) {
    return { allowed: false, reason: `Channel ${channelType} not configured` };
  }
  if (!config.enabled) {
    return { allowed: false, reason: `Channel ${channelType} is disabled` };
  }

  switch (action) {
    case 'discover':
      return config.canDiscover
        ? { allowed: true, reason: 'OK' }
        : { allowed: false, reason: `Channel ${channelType} cannot discover prospects` };
    case 'contact':
      return config.canContact
        ? { allowed: true, reason: 'OK' }
        : { allowed: false, reason: `Channel ${channelType} cannot contact prospects` };
    case 'follow_up':
      return config.canFollowUp
        ? { allowed: true, reason: 'OK' }
        : { allowed: false, reason: `Channel ${channelType} cannot send follow-ups` };
    default:
      return { allowed: false, reason: `Unknown action: ${action}` };
  }
}

/**
 * Lists all enabled channels.
 */
export async function getEnabledChannels(): Promise<ChannelConfig[]> {
  const db = getDb();
  const rows = await db.query('SELECT * FROM sales_channel_config WHERE enabled = TRUE');
  return rows.map((row: Record<string, unknown>) => ({
    id: row.id as string,
    channelType: row.channel_type as ChannelType,
    name: row.name as string,
    enabled: Boolean(row.enabled),
    canDiscover: Boolean(row.can_discover),
    canContact: Boolean(row.can_contact),
    canFollowUp: Boolean(row.can_follow_up),
    automationAllowed: Boolean(row.automation_allowed),
    rateLimit: Number(row.rate_limit),
    consentRequirement: row.consent_requirement as 'OPT_IN' | 'IMPLICIT' | 'EXPLICIT',
    createdAt: row.created_at as string,
    updatedAt: row.updated_at as string,
  }));
}
