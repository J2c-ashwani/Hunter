/**
 * SkyfireSellerGate (P0-1, P0-2, P0-3)
 * System: Autonomous Revenue Operating System
 *
 * Pre-integration seller certification gate for Skyfire Network.
 * Verifies that the operator's seller account and service are properly onboarded,
 * approved by Skyfire directory review, and configured with valid token delivery.
 *
 * Official Skyfire Endpoints (P0-1):
 * 1. Authenticated seller's own service:
 *    GET https://api.skyfire.xyz/api/v1/agents/seller-services/{sellerServiceId}
 * 2. Public directory verification of one service:
 *    GET https://api.skyfire.xyz/api/v1/directory/services/{serviceId}
 * 3. All approved/active services directory:
 *    GET https://api.skyfire.xyz/api/v1/directory/services
 *
 * P0-3: Never self-declares approval via local environment variable.
 * Approval is derived strictly from provider API response.
 */

import { SafeHttpClient } from './http-client';

export interface SkyfireLiveServiceVerification {
  ownershipConfirmed: boolean;
  serviceConfigured: boolean;
  directoryApproved: boolean;
  directoryListed: boolean;
  statusText?: string;
  tokenDeliveryMethod?: string;
  tokenHeader?: string;
  error?: string;
}

export interface SkyfireSellerCertificationResult {
  certified: boolean;
  status: 'CERTIFIED' | 'SKYFIRE_CERTIFICATION_REQUIRED';
  blockerReasons: string[];
  checklist: {
    sellerAccountConfigured: boolean;
    serviceIdConfigured: boolean;
    payoutDestinationVerified: boolean;
    serviceApprovalStatus: boolean;
    directoryListingVerified: boolean;
  };
  liveVerification?: SkyfireLiveServiceVerification;
}

export class SkyfireSellerGate {
  public static readonly SELLER_SERVICES_BASE_URL =
    process.env.SKYFIRE_SELLER_SERVICES_URL || 'https://api.skyfire.xyz/api/v1/agents/seller-services';
  public static readonly DIRECTORY_SERVICES_BASE_URL =
    process.env.SKYFIRE_DIRECTORY_SERVICES_URL || 'https://api.skyfire.xyz/api/v1/directory/services';

  /**
   * Derive live service and directory approval status from official Skyfire APIs (P0-1, P0-3).
   */
  public static async verifyLiveServiceStatus(
    serviceId?: string,
    apiKey?: string
  ): Promise<SkyfireLiveServiceVerification> {
    const targetId = (serviceId || process.env.SKYFIRE_SERVICE_ID || '').trim();
    const targetKey = (apiKey || process.env.SKYFIRE_SELLER_API_KEY || '').trim();

    if (!targetId || !targetKey) {
      return {
        ownershipConfirmed: false,
        serviceConfigured: false,
        directoryApproved: false,
        directoryListed: false,
        error: 'Missing SKYFIRE_SERVICE_ID or SKYFIRE_SELLER_API_KEY for provider verification.',
      };
    }

    try {
      // 1. GET /api/v1/agents/seller-services/{sellerServiceId} (Proves ownership & configuration)
      const sellerServiceRes = await SafeHttpClient.safeFetch(
        `${this.SELLER_SERVICES_BASE_URL}/${encodeURIComponent(targetId)}`,
        {
          headers: {
            'skyfire-api-key': targetKey,
            Accept: 'application/json',
          },
          timeoutMs: 5000,
        }
      );

      let ownershipConfirmed = false;
      let serviceConfigured = false;
      let tokenDeliveryMethod = 'header';
      let tokenHeader = 'kyapay-token';

      if (sellerServiceRes.ok && sellerServiceRes.text) {
        const data = JSON.parse(sellerServiceRes.text);
        ownershipConfirmed = true;
        serviceConfigured = data.id === targetId || data.serviceId === targetId;
        tokenDeliveryMethod = data.deliveryMethod || data.tokenDelivery?.method || 'header';
        tokenHeader = data.tokenHeader || data.tokenDelivery?.header || 'kyapay-token';
      }

      // 2. GET /api/v1/directory/services/{serviceId} (Proves public approval / discoverability)
      const directoryRes = await SafeHttpClient.safeFetch(
        `${this.DIRECTORY_SERVICES_BASE_URL}/${encodeURIComponent(targetId)}`,
        {
          headers: { Accept: 'application/json' },
          timeoutMs: 5000,
        }
      );

      let directoryApproved = false;
      let directoryListed = false;
      let statusText = 'UNKNOWN';

      if (directoryRes.ok && directoryRes.text) {
        const dirData = JSON.parse(directoryRes.text);
        statusText = (dirData.status || '').toUpperCase();
        directoryApproved = statusText === 'APPROVED' || statusText === 'ACTIVE' || dirData.isApproved === true;
        directoryListed = true;
      } else if (directoryRes.status === 404) {
        statusText = 'NOT_FOUND_IN_DIRECTORY';
      }

      return {
        ownershipConfirmed,
        serviceConfigured,
        directoryApproved,
        directoryListed,
        statusText,
        tokenDeliveryMethod,
        tokenHeader,
      };
    } catch (err: any) {
      return {
        ownershipConfirmed: false,
        serviceConfigured: false,
        directoryApproved: false,
        directoryListed: false,
        error: `Skyfire API query error: ${err.message}`,
      };
    }
  }

  /**
   * Certify whether Hunter is fully onboarded and authorized as a live Skyfire seller.
   * Note: Synchronous check validates environment presence; live approval requires verifyLiveServiceStatus().
   */
  public static certifySeller(liveProof?: SkyfireLiveServiceVerification): SkyfireSellerCertificationResult {
    const hasApiKey = Boolean(process.env.SKYFIRE_SELLER_API_KEY && process.env.SKYFIRE_SELLER_API_KEY.trim().length > 0);
    const hasServiceId = Boolean(process.env.SKYFIRE_SERVICE_ID && process.env.SKYFIRE_SERVICE_ID.trim().length > 0);
    const hasPayoutAddress = Boolean(
      process.env.SKYFIRE_PAYOUT_ADDRESS ||
      process.env.BASE_USDC_PAYOUT_ADDRESS ||
      process.env.STRIPE_CONNECT_ACCOUNT_ID
    );

    // P0-3: Never self-declare approval via local env var.
    // If live proof provided, use provider-derived directory approval; otherwise pending provider API check.
    const isApproved = Boolean(liveProof?.directoryApproved && liveProof?.ownershipConfirmed);
    const isListed = Boolean(liveProof?.directoryListed);

    const checklist = {
      sellerAccountConfigured: hasApiKey,
      serviceIdConfigured: hasServiceId,
      payoutDestinationVerified: hasPayoutAddress,
      serviceApprovalStatus: isApproved,
      directoryListingVerified: isListed,
    };

    const blockerReasons: string[] = [];
    if (!hasApiKey) blockerReasons.push('SKYFIRE_SELLER_API_KEY is not configured in environment.');
    if (!hasServiceId) blockerReasons.push('SKYFIRE_SERVICE_ID is not configured in environment.');
    if (!hasPayoutAddress) blockerReasons.push('No payout destination configured for Skyfire settlement.');
    if (!isApproved) {
      blockerReasons.push('Skyfire service directory approval is not verified via provider API (pending provider review).');
    }

    return {
      certified: blockerReasons.length === 0,
      status: blockerReasons.length === 0 ? 'CERTIFIED' : 'SKYFIRE_CERTIFICATION_REQUIRED',
      blockerReasons,
      checklist,
      liveVerification: liveProof,
    };
  }

  /**
   * Alias for certifySeller().
   */
  public static checkCertification(liveProof?: SkyfireLiveServiceVerification): SkyfireSellerCertificationResult {
    return this.certifySeller(liveProof);
  }
}
