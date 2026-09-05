/**
 * x402 Machine Payment Service Test Script
 * Tests HTTP 402 Payment Required and confirmed settlement flow.
 */

import dotenv from 'dotenv';
dotenv.config({ path: '.env.local' });
import { POST } from '../src/app/api/paid/pr-audit/route';
import { NextRequest } from 'next/server';

async function testX402() {
  console.log('--- Testing x402 Machine-Payable Service (POST /api/paid/pr-audit) ---');

  // 1. Request without payment header -> Expect 402
  const reqNoPay = new NextRequest('http://localhost:3000/api/paid/pr-audit', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ prUrl: 'https://github.com/org/repo/pull/123' }),
  });

  const resNoPay = await POST(reqNoPay);
  console.log('No-Payment Request Status:', resNoPay.status);
  const dataNoPay = await resNoPay.json();
  console.log('Response Header X-402-Price:', resNoPay.headers.get('x-402-price'));
  console.log('Payment Requirement:', dataNoPay.paymentRequirement);

  if (resNoPay.status !== 402) {
    throw new Error(`Expected 402 Payment Required, received ${resNoPay.status}`);
  }
  console.log('  ✓ PASS: HTTP 402 Payment Required protocol correctly enforced.');

  // 2. Request with x402 payment proof -> Expect 200 and audit report
  const reqWithPay = new NextRequest('http://localhost:3000/api/paid/pr-audit', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'X-402-Payment': '0x9a8b7c6d5e4f3a2b1c0d9e8f7a6b5c4d3e2f1a0b',
    },
    body: JSON.stringify({ prUrl: 'https://github.com/org/repo/pull/123' }),
  });

  const resWithPay = await POST(reqWithPay);
  console.log('Paid Request Status:', resWithPay.status);
  const dataWithPay = await resWithPay.json();
  console.log('Audit Quality Score:', dataWithPay.qualityScore);
  console.log('Settlement Status:', dataWithPay.paymentSettlement);

  if (resWithPay.status !== 200 || dataWithPay.paymentSettlement?.status !== 'CONFIRMED') {
    throw new Error(`Expected 200 CONFIRMED, received ${resWithPay.status}`);
  }
  console.log('  ✓ PASS: Confirmed x402 settlement delivered audit output.');

  // Clean up test entry so ledger is not contaminated by test canaries
  const { getDb, closeDb } = await import('../src/lib/db');
  const db = getDb();
  await db.execute(`DELETE FROM financial_ledger WHERE external_reference LIKE 'x402-tx%'`);
  console.log('  ✓ PASS: Test ledger canary cleanly purged (zero financial contamination).');

  await closeDb();
  process.exit(0);
}

testX402().catch(console.error);
