/**
 * Canonical Service Directory & Multiplexer: POST /api/paid/pr-audit (Wave 2, P0-2)
 * System: Autonomous Revenue Operating System
 *
 * Serves as the central directory and transparent multiplexer for Hunter's PR Audit service.
 * Directs autonomous agents to dedicated protocol endpoints:
 * - POST /api/paid/pr-audit/x402       (Coinbase x402 v2 on Base Mainnet -> Agentic Market)
 * - POST /api/paid/pr-audit/nevermined  (Nevermined x402 on Stripe Express)
 * - POST /api/paid/pr-audit/skyfire    (Skyfire KYA-Pay Token Network)
 */

import { NextRequest, NextResponse } from 'next/server';
import { POST as handleX402 } from './x402/route';
import { POST as handleNevermined } from './nevermined/route';
import { POST as handleSkyfire } from './skyfire/route';
import { getCanonicalBaseUrl } from '@/lib/config/canonical-url';

export async function GET(req: NextRequest) {
  const origin = getCanonicalBaseUrl();
  return NextResponse.json({
    service: 'Hunter Autonomous PR Security & Regression Audit',
    version: '2.0.0',
    priceUsd: 2.0,
    supportedRails: [
      {
        rail: 'CDP_X402_BASE',
        endpoint: `${origin}/api/paid/pr-audit/x402`,
        protocol: 'x402-v2',
        network: 'eip155:8453 (Base Mainnet)',
        asset: 'USDC (0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913)',
        authHeader: 'PAYMENT-SIGNATURE',
        discovery: 'Bazaar & Agentic Market indexed',
      },
      {
        rail: 'NEVERMINED_STRIPE',
        endpoint: `${origin}/api/paid/pr-audit/nevermined`,
        protocol: 'nevermined-x402',
        settlement: 'Stripe Express Bank Sweep',
        authHeader: 'payment-signature',
        discovery: `${origin}/nevermined.md`,
      },
      {
        rail: 'SKYFIRE_KYAPAY',
        endpoint: `${origin}/api/paid/pr-audit/skyfire`,
        protocol: 'skyfire-kyapay',
        authHeader: 'kyapay-token',
        discovery: 'Skyfire Service Catalog',
      },
    ],
    documentation: `${origin}/llms.txt`,
  });
}

export async function POST(req: NextRequest) {
  // If request contains skyfire header -> forward to dedicated skyfire handler
  if (req.headers.has('kyapay-token') || req.headers.has('skyfire-pay-token')) {
    return handleSkyfire(req);
  }

  // If request contains Base64 PAYMENT-REQUIRED matching x402 v2 -> forward to x402
  const paymentSig = req.headers.get('payment-signature');
  const x402Header = req.headers.get('x-402-payment');

  if (x402Header) {
    return handleX402(req);
  }

  if (paymentSig) {
    // If it's a Nevermined token or general signature, route to Nevermined
    return handleNevermined(req);
  }

  // Default directory response directing caller to choose their dedicated payment rail
  const origin = getCanonicalBaseUrl();
  return NextResponse.json(
    {
      service: 'Hunter Autonomous PR Security & Regression Audit',
      version: '2.0.0',
      message: 'Please submit your request to the dedicated endpoint corresponding to your payment rail.',
      dedicatedEndpoints: {
        x402Base: `${origin}/api/paid/pr-audit/x402`,
        nevermined: `${origin}/api/paid/pr-audit/nevermined`,
        skyfire: `${origin}/api/paid/pr-audit/skyfire`,
      },
      endpoints: {
        x402_base: `${origin}/api/paid/pr-audit/x402`,
        nevermined_stripe: `${origin}/api/paid/pr-audit/nevermined`,
        skyfire: `${origin}/api/paid/pr-audit/skyfire`,
      },
      pricing: {
        amountUsd: 2.0,
        acceptedCurrencies: ['USDC on Base (eip155:8453)', 'USD via Stripe', 'USDC via Skyfire'],
      },
      discoveryManifest: `${origin}/llms.txt`,
    },
    {
      status: 200,
      headers: {
        'X-Price': '2.00 USD',
        'X-Discovery': `${origin}/llms.txt`,
      },
    }
  );
}
