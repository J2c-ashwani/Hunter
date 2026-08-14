/**
 * Live PayPal API Verification Test
 */

import dotenv from 'dotenv';
dotenv.config({ path: '.env.local' });

async function testPayPalAuth() {
  const clientId = process.env.PAYPAL_CLIENT_ID;
  const secret = process.env.PAYPAL_CLIENT_SECRET;
  const env = process.env.PAYPAL_ENVIRONMENT || 'live';

  console.log(`Testing PayPal Live OAuth connection (${env} mode)...`);
  console.log(`Client ID: ${clientId?.slice(0, 8)}...`);

  if (!clientId || !secret) {
    console.error('❌ PAYPAL_CLIENT_ID or PAYPAL_CLIENT_SECRET is missing!');
    process.exit(1);
  }

  const endpoint = env === 'live'
    ? 'https://api-m.paypal.com/v1/oauth2/token'
    : 'https://api-m.sandbox.paypal.com/v1/oauth2/token';

  const auth = Buffer.from(`${clientId}:${secret}`).toString('base64');

  try {
    const res = await fetch(endpoint, {
      method: 'POST',
      headers: {
        'Authorization': `Basic ${auth}`,
        'Content-Type': 'application/x-www-form-urlencoded',
        'Accept': 'application/json',
      },
      body: 'grant_type=client_credentials',
    });

    const data = await res.json();

    if (res.ok && data.access_token) {
      console.log('✅ Live PayPal Authentication SUCCESSFUL!');
      console.log(`Token Type: ${data.token_type}`);
      console.log(`Expires In: ${data.expires_in} seconds`);
      console.log(`App ID: ${data.app_id || 'N/A'}`);
      console.log(`Scope: ${data.scope}`);
      process.exit(0);
    } else {
      console.error('❌ PayPal Authentication FAILED:', data);
      process.exit(1);
    }
  } catch (err) {
    console.error('❌ Network error communicating with PayPal:', err);
    process.exit(1);
  }
}

testPayPalAuth();
