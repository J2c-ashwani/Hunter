import { Prospect, ConversationMessage, FunnelStage } from '@/types/sales';
// @ts-ignore
import { getProduct } from '../knowledge/product-catalog';

export interface AgentResponse {
  response: string;
  suggestedAction: string;
  productRecommendation?: string;
  checkoutUrl?: string;
  funnelStage: FunnelStage;
}

/**
 * TwinGenie Sales Agent
 * MINIMAL PRELAUNCH STUB: Handles simple routing and avoids full sales flows.
 */
export class TwinGenieSalesAgent {
  public async handleInquiry(
    prospect: Prospect,
    message: string,
    history: ConversationMessage[]
  ): Promise<AgentResponse> {
    const status = process.env.TWINGENIE_PUBLIC_STATUS || 'PRELAUNCH';

    let responseText = '';
    const suggestedAction = 'Inform about product availability.';
    const funnelStage: FunnelStage = 'DISCOVER';

    if (status === 'PRELAUNCH') {
      responseText = "TwinGenie is not yet publicly available. We're currently in testing. Would you like to be notified when it launches?";
    } else if (status === 'LIVE') {
      responseText = "TwinGenie is your AI twin for productivity. You can download it now on the Google Play Store.";
    } else if (status === 'DISABLED') {
      responseText = "This product is not currently available.";
    } else {
      responseText = "This product is not currently available.";
    }

    return {
      response: responseText,
      suggestedAction,
      funnelStage
    };
  }
}
