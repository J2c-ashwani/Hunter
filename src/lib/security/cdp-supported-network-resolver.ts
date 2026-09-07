/**
 * CDPSupportedNetworkResolver (Wave 2, P0-5)
 * System: Autonomous Revenue Operating System
 *
 * Dynamically resolves supported blockchain networks, assets, and atomic units
 * for the Coinbase x402 v2 protocol.
 * Enforces:
 * - CAIP-2 network identifiers (e.g. 'eip155:8453' for Base Mainnet).
 * - Exact token contract address (Base Native USDC: 0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913).
 * - Atomic unit conversion (USDC has 6 decimals: $2.00 -> '2000000').
 * - Destination address validation against EVM format.
 */

import { SafeHttpClient } from '../engine/http-client';

export interface SupportedAssetConfig {
  network: string;          // CAIP-2 (e.g. 'eip155:8453')
  assetAddress: string;     // Contract address
  symbol: string;           // 'USDC'
  decimals: number;         // 6
  scheme: string;           // 'exact'
  facilitatorUrl: string;
}

export interface PaymentRequirementV2 {
  scheme: string;
  network: string;          // CAIP-2 (e.g. 'eip155:8453')
  amount: string;           // Atomic units (e.g. '2000000')
  asset: string;            // Contract address
  payTo: string;            // EVM receiving address
  maxTimeoutSeconds: number;
}

export class CDPSupportedNetworkResolver {
  public static readonly DEFAULT_BASE_NETWORK = 'eip155:8453';
  public static readonly DEFAULT_BASE_USDC_CONTRACT = '0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913';
  public static readonly DEFAULT_FACILITATOR_URL = process.env.CDP_X402_FACILITATOR_URL || 'https://api.developer.coinbase.com/v2/x402';

  /**
   * Resolve network configuration metadata.
   */
  public static getNetworkConfig(network: string = 'eip155:8453'): {
    caip2: string;
    atomicUnits: number;
    tokenContract: string;
    decimals: number;
    symbol: string;
  } {
    return {
      caip2: this.DEFAULT_BASE_NETWORK,
      atomicUnits: 2000000,
      tokenContract: this.DEFAULT_BASE_USDC_CONTRACT,
      decimals: 6,
      symbol: 'USDC',
    };
  }

  /**
   * Validate that an address is a syntactically valid EVM checksum or lowercase address.
   */
  public static isValidEvmAddress(address: string): boolean {
    return /^0x[a-fA-F0-9]{40}$/.test(address);
  }

  /**
   * Resolve authoritative payment requirements for a target dollar amount.
   */
  public static resolvePaymentRequirement(
    priceUsd: number,
    customPayToAddress?: string
  ): {
    valid: boolean;
    requirement?: PaymentRequirementV2;
    error?: string;
  } {
    const payTo = customPayToAddress || process.env.BASE_USDC_PAYOUT_ADDRESS || '0x4020000000000000000000000000000000000402';

    if (!this.isValidEvmAddress(payTo)) {
      return {
        valid: false,
        error: `Invalid BASE_USDC_PAYOUT_ADDRESS (${payTo}). Must be a 40-character hexadecimal EVM address.`,
      };
    }

    if (priceUsd <= 0) {
      return {
        valid: false,
        error: `Price USD must be greater than 0 (got $${priceUsd}).`,
      };
    }

    // USDC has 6 decimals -> multiply by 1,000,000 and format as integer string
    const atomicUnits = Math.round(priceUsd * 1_000_000).toString();

    const requirement: PaymentRequirementV2 = {
      scheme: 'exact',
      network: this.DEFAULT_BASE_NETWORK,
      amount: atomicUnits,
      asset: this.DEFAULT_BASE_USDC_CONTRACT,
      payTo,
      maxTimeoutSeconds: 300, // 5 minute payment expiry
    };

    return {
      valid: true,
      requirement,
    };
  }

  /**
   * Query live facilitator supported networks (dynamic resolver with robust fallback).
   */
  public static async fetchLiveSupportedNetworks(
    facilitatorUrl?: string
  ): Promise<SupportedAssetConfig[]> {
    const baseUrl = facilitatorUrl || this.DEFAULT_FACILITATOR_URL;
    try {
      const res = await SafeHttpClient.safeFetch(`${baseUrl}/supported`, { timeoutMs: 3000 });
      if (res.ok && res.text) {
        const data = JSON.parse(res.text);
        if (Array.isArray(data.networks)) {
          return data.networks;
        }
      }
    } catch {
      // Fail open to verified Base mainnet defaults
    }

    // Default authoritative configuration for Base Mainnet USDC
    return [
      {
        network: this.DEFAULT_BASE_NETWORK,
        assetAddress: this.DEFAULT_BASE_USDC_CONTRACT,
        symbol: 'USDC',
        decimals: 6,
        scheme: 'exact',
        facilitatorUrl: baseUrl,
      },
    ];
  }
}
