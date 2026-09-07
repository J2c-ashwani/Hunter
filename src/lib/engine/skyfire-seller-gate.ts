/**
 * SkyfireSellerGate (Wave 2, P0-2, P0-6)
 * System: Autonomous Revenue Operating System
 *
 * Pre-integration seller certification gate for Skyfire Network.
 * Verifies that the operator's seller account is properly onboarded and configured
 * before enabling live commercial execution.
 *
 * Requirements:
 * 1. sellerAccountConfigured: SKYFIRE_SELLER_API_KEY exists.
 * 2. serviceIdConfigured: SKYFIRE_SERVICE_ID exists.
 * 3. payoutDestinationVerified: Valid EVM or supported payout destination configured.
 * 4. serviceApprovalStatus: Approved by Skyfire catalog review.
 */

export interface SkyfireSellerCertificationResult {
  certified: boolean;
  status: 'CERTIFIED' | 'SKYFIRE_CERTIFICATION_REQUIRED';
  blockerReasons: string[];
  checklist: {
    sellerAccountConfigured: boolean;
    serviceIdConfigured: boolean;
    payoutDestinationVerified: boolean;
    serviceApprovalStatus: boolean;
  };
}

export class SkyfireSellerGate {
  /**
   * Certify whether Hunter is fully onboarded and authorized as a live Skyfire seller.
   */
  public static certifySeller(): SkyfireSellerCertificationResult {
    const hasApiKey = Boolean(process.env.SKYFIRE_SELLER_API_KEY && process.env.SKYFIRE_SELLER_API_KEY.trim().length > 0);
    const hasServiceId = Boolean(process.env.SKYFIRE_SERVICE_ID && process.env.SKYFIRE_SERVICE_ID.trim().length > 0);
    const hasPayoutAddress = Boolean(
      process.env.SKYFIRE_PAYOUT_ADDRESS ||
      process.env.BASE_USDC_PAYOUT_ADDRESS ||
      process.env.STRIPE_CONNECT_ACCOUNT_ID
    );
    const isApproved = process.env.SKYFIRE_SERVICE_APPROVED === 'true';

    const checklist = {
      sellerAccountConfigured: hasApiKey,
      serviceIdConfigured: hasServiceId,
      payoutDestinationVerified: hasPayoutAddress,
      serviceApprovalStatus: isApproved,
    };

    const blockerReasons: string[] = [];
    if (!hasApiKey) blockerReasons.push('SKYFIRE_SELLER_API_KEY is not configured in environment.');
    if (!hasServiceId) blockerReasons.push('SKYFIRE_SERVICE_ID is not configured in environment.');
    if (!hasPayoutAddress) blockerReasons.push('No payout destination configured for Skyfire settlement.');
    if (!isApproved) blockerReasons.push('Skyfire service has not completed directory approval (SKYFIRE_SERVICE_APPROVED != true).');

    return {
      certified: blockerReasons.length === 0,
      status: blockerReasons.length === 0 ? 'CERTIFIED' : 'SKYFIRE_CERTIFICATION_REQUIRED',
      blockerReasons,
      checklist,
    };
  }

  /**
   * Alias for certifySeller().
   */
  public static checkCertification(): SkyfireSellerCertificationResult {
    return this.certifySeller();
  }
}
