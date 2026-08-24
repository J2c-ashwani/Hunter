/**
 * Website Chat Channel Adapter — Inbound Only
 * System: Autonomous AI Sales & Revenue Agent
 *
 * Handles inbound website chat messages. Visitor initiates contact.
 * Consent is IMPLICIT (user chose to open chat).
 * No outbound capability — this channel does not discover or follow up.
 */

import { IChannelAdapter, ChannelCapability, getChannelConfig } from './channel-adapter';
import { ChannelType, Prospect, ConversationMessage } from '@/types/sales';
import { createProspect, findProspectByEmail, getProspect } from '../crm/prospect-manager';
import { createConversation, getConversation, addMessage } from '../crm/conversation-manager';
import { ConversationEngine } from '../engine/conversation-engine';
import { randomUUID } from 'crypto';

export class WebsiteChatChannel implements IChannelAdapter {
  channelType: ChannelType = 'WEBSITE_CHAT';

  getCapabilities(): ChannelCapability {
    return {
      canDiscover: true,       // Visitors arrive organically
      canContact: true,        // Can respond in chat
      canFollowUp: false,      // No outbound follow-up from chat
      automationAllowed: true,  // AI can respond automatically
      rateLimit: 100,
      consentRequirement: 'IMPLICIT',
    };
  }

  async isEnabled(): Promise<boolean> {
    const config = await getChannelConfig(this.channelType);
    return config?.enabled ?? false;
  }

  /**
   * Processes an inbound chat message from a website visitor.
   *
   * Creates prospect and conversation if they don't exist.
   * Routes through the conversation engine for AI response.
   */
  async processMessage(input: {
    message: string;
    prospectId?: string;
    conversationId?: string;
    email?: string;
    name?: string;
  }): Promise<{
    response: string;
    prospectId: string;
    conversationId: string;
    state: string;
    funnelStage: string;
  }> {
    // 1. Find or create prospect
    let prospect: Prospect | null = null;

    if (input.prospectId) {
      prospect = await getProspect(input.prospectId);
    }

    if (!prospect && input.email) {
      prospect = await findProspectByEmail(input.email);
    }

    if (!prospect) {
      prospect = await createProspect({
        source: 'WEBSITE_CHAT',
        consentStatus: 'IMPLICIT',
        email: input.email,
        name: input.name,
        conversationState: 'NEW',
        intentScore: 0,
        qualificationScore: 0,
        salesScore: 0,
        totalFollowups: 0,
        maxFollowupsReached: false,
      });
    }

    // 2. Find or create conversation
    let conversationId = input.conversationId;
    if (conversationId) {
      const existing = await getConversation(conversationId);
      if (!existing) {
        conversationId = undefined;
      }
    }

    if (!conversationId) {
      const agentSessionId = `session-${randomUUID().slice(0, 8)}`;
      const conv = await createConversation(prospect.id, 'WEBSITE_CHAT', agentSessionId);
      conversationId = conv.id;
    }

    // 3. Process through conversation engine
    const engine = new ConversationEngine();
    const result = await engine.processTurn(conversationId, input.message);

    return {
      response: result.response,
      prospectId: prospect.id,
      conversationId,
      state: result.newState,
      funnelStage: result.funnelStage,
    };
  }
}
