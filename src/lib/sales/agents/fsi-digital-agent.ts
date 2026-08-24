import { Prospect, ConversationMessage, FunnelStage } from '@/types/sales';
// @ts-ignore - Assuming these will be implemented or are in another module
import { getApprovedFacts, getProductStrategy } from '../knowledge/product-catalog';
// @ts-ignore
import { validateClaim, sanitizeResponse } from '../knowledge/claim-safety';

export interface AgentResponse {
  response: string;
  suggestedAction: string;
  productRecommendation?: string;
  checkoutUrl?: string;
  funnelStage: FunnelStage;
}

/**
 * FSI Digital Sales Agent
 * Handles conversations, routes intents, and guides prospects towards verified funding resources.
 */
export class FSIDigitalSalesAgent {
  public async handleInquiry(
    prospect: Prospect,
    message: string,
    history: ConversationMessage[]
  ): Promise<AgentResponse> {
    const messageLower = message.toLowerCase();
    let funnelStage: FunnelStage = prospect.conversationState === 'NEW' ? 'DISCOVER' : 'ENGAGE';

    // 1. Detect funding-related intent
    const hasFundingIntent = /funding|grant|loan|capital|investment|money/.test(messageLower);
    
    // 2. Determine country
    const country = prospect.country?.toLowerCase() || (
      /canada|canadian/.test(messageLower) ? 'canada' : 
      /us|usa|america|united states/.test(messageLower) ? 'us' : 'other'
    );

    // 3. Classify business type / industry (currently unused in simple logic, but extracted for future routing)
    const industry = prospect.industry?.toLowerCase() || 'general';

    // 4. Identify funding objective
    const isStartup = /startup|new business|starting/.test(messageLower);
    const isExpansion = /expand|growth|scale/.test(messageLower);

    // Basic routing logic
    let responseText = '';
    let suggestedAction = 'Ask for more details about their business.';
    let productRecommendation: string | undefined;
    let checkoutUrl: string | undefined;

    if (hasFundingIntent) {
      if (country === 'canada') {
        responseText = "Based on your interest in funding in Canada, FSI Digital offers a comprehensive database of Canadian government grants and funding programs. We can help you identify the best options for your specific industry.";
        productRecommendation = "FSI Digital Canadian Grant Database Access";
        funnelStage = 'RECOMMEND';
        suggestedAction = 'Suggest the database access product.';
      } else if (country === 'us') {
        responseText = "FSI Digital provides resources for US businesses looking for grants and funding. Our US directory covers federal and state-level opportunities.";
        productRecommendation = "FSI Digital US Grant Directory";
        funnelStage = 'RECOMMEND';
        suggestedAction = 'Suggest the US directory product.';
      } else {
        responseText = "FSI Digital provides international funding databases. To give you the best information, could you confirm which country your business is registered in?";
        funnelStage = 'QUALIFY';
        suggestedAction = 'Ask for country of registration.';
      }

      if (prospect.intentScore > 75 || /buy|purchase|sign up|enroll|get access/.test(messageLower)) {
        responseText += " You can get immediate access to our platform here: https://fsidigital.ca/checkout";
        checkoutUrl = "https://fsidigital.ca/checkout";
        funnelStage = 'CHECKOUT';
        suggestedAction = 'Provide checkout link.';
      }
    } else {
      responseText = "Welcome to FSI Digital. We specialize in helping businesses find funding, grants, and capital. What specific financial goals are you trying to achieve right now?";
      funnelStage = 'DISCOVER';
      suggestedAction = 'Ask about financial goals.';
    }

    // Safety checks: ensure no guarantees or promises
    responseText = responseText.replace(/guarantee|promise/gi, "strive to help you find");
    responseText = responseText.replace(/100% success/gi, "comprehensive assistance");

    return {
      response: responseText,
      suggestedAction,
      productRecommendation,
      checkoutUrl,
      funnelStage
    };
  }
}
