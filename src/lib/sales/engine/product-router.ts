import { Prospect, QualificationResult, RoutingResult } from '@/types/sales';
import { getProduct, isProductAvailable } from '../knowledge/product-catalog';
import { getDb } from '@/lib/db';

/**
 * Routes a qualified prospect to the most appropriate product offering.
 */
export async function routeProspect(
  prospect: Prospect,
  qualification: QualificationResult
): Promise<RoutingResult> {
  const text = (prospect.need || '') + ' ' + (prospect.productInterest || '');
  const lowerText = text.toLowerCase();
  
  // Check FSI Digital match
  const fsiKeywords = ['fund', 'grant', 'government', 'cdap', 'subsidy', 'business', 'fsi'];
  const matchFsi = fsiKeywords.some(k => lowerText.includes(k));
  
  // Check TwinGenie match
  const twinKeywords = ['app', 'mobile', 'ai twin', 'digital twin', 'genie', 'avatar'];
  const matchTwin = twinKeywords.some(k => lowerText.includes(k));
  
  // Resolve FSI
  if (matchFsi) {
    const fsiAvailable = await isProductAvailable('fsi-digital');
    if (fsiAvailable) {
      return {
        productId: 'fsi-digital',
        confidence: 85,
        reason: 'Prospect indicated interest in business funding/grants matching FSI Digital.',
        offer: 'FSI Digital Audit'
      };
    }
  }

  // Resolve TwinGenie
  if (matchTwin) {
    const twinAvailable = await isProductAvailable('twingenie');
    if (twinAvailable) {
      // Must also check settings for TWINGENIE_PUBLIC_STATUS
      const db = await getDb();
      const settings = await db.queryOne(`SELECT twin_genie_public_status FROM sales_settings ORDER BY id DESC LIMIT 1`);
      if (settings && settings.twin_genie_public_status === 'LIVE') {
        return {
          productId: 'twingenie',
          confidence: 90,
          reason: 'Prospect is looking for an AI twin or mobile app solution.',
          offer: 'TwinGenie Pro'
        };
      }
    }
  }

  // No exact match or unavailable, provide generic non-match
  return {
    productId: null,
    confidence: 0,
    reason: 'No matching product available or prospect needs do not align with current offerings.'
  };
}
