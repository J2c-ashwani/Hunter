/**
 * AlgoraTransportCertification (P0-2, P0-3)
 * System: Autonomous Revenue Operating System
 *
 * Runtime certification for Algora official API transport.
 * Avoids assumptions based on old SDK packages by verifying:
 * 1. Official API reachability at runtime.
 * 2. Response schema conformity.
 * 3. Query execution validity.
 * 
 * Used before permitting candidate ingestion or AI spend on Algora tasks.
 */

import { SafeHttpClient } from './http-client';
import { algora } from '@algora/sdk';

export interface AlgoraTransportCertificationResult {
  transportReady: boolean;
  transportType: 'OFFICIAL_SDK_TRPC' | 'OFFICIAL_REST_API' | 'UNAVAILABLE';
  reachable: boolean;
  schemaValid: boolean;
  querySucceeded: boolean;
  errorReason?: string;
  testedAt: string;
  activeOrgsTested: string[];
}

export class AlgoraTransportCertification {
  public static readonly TRPC_ENDPOINT = 'https://console.algora.io/api/trpc';
  public static readonly REST_ENDPOINT = 'https://api.algora.io';

  /**
   * Certify runtime health of the official Algora API transport.
   */
  public static async certifyTransport(testOrgs: string[] = ['tscircuit', 'daytonaio']): Promise<AlgoraTransportCertificationResult> {
    const testedAt = new Date().toISOString();

    // 1. Test official SDK TRPC client at runtime
    try {
      const testOrg = testOrgs[0] || 'tscircuit';
      const sdkResult = await algora.bounty.list.query({ org: testOrg, limit: 5 });

      if (sdkResult && Array.isArray(sdkResult.items)) {
        return {
          transportReady: true,
          transportType: 'OFFICIAL_SDK_TRPC',
          reachable: true,
          schemaValid: true,
          querySucceeded: true,
          testedAt,
          activeOrgsTested: [testOrg],
        };
      }
    } catch (sdkErr: any) {
      // SDK call failed or network issue; fallback to REST probe
      const errorMsg = sdkErr?.message || 'SDK query failed';

      // 2. Direct HTTP probe against official endpoint
      try {
        const probeRes = await SafeHttpClient.safeFetch(
          `${this.TRPC_ENDPOINT}/bounty.list?batch=1&input=%7B%220%22%3A%7B%22org%22%3A%22tscircuit%22%2C%22limit%22%3A5%7D%7D`,
          { timeoutMs: 5000 }
        );

        if (probeRes.ok && probeRes.text) {
          const parsed = JSON.parse(probeRes.text);
          if (Array.isArray(parsed) && parsed[0]?.result?.data?.json?.items !== undefined) {
            return {
              transportReady: true,
              transportType: 'OFFICIAL_REST_API',
              reachable: true,
              schemaValid: true,
              querySucceeded: true,
              testedAt,
              activeOrgsTested: testOrgs,
            };
          }
        }

        return {
          transportReady: false,
          transportType: 'UNAVAILABLE',
          reachable: probeRes.ok,
          schemaValid: false,
          querySucceeded: false,
          errorReason: `Algora API endpoint returned non-standard schema: HTTP ${probeRes.status}`,
          testedAt,
          activeOrgsTested: testOrgs,
        };
      } catch (httpErr: any) {
        return {
          transportReady: false,
          transportType: 'UNAVAILABLE',
          reachable: false,
          schemaValid: false,
          querySucceeded: false,
          errorReason: `Algora official API unreachable: ${httpErr.message || errorMsg}`,
          testedAt,
          activeOrgsTested: testOrgs,
        };
      }
    }

    return {
      transportReady: false,
      transportType: 'UNAVAILABLE',
      reachable: false,
      schemaValid: false,
      querySucceeded: false,
      errorReason: 'Algora official API transport verification failed.',
      testedAt,
      activeOrgsTested: testOrgs,
    };
  }
}
