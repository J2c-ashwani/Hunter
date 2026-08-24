/**
 * POST /api/sales/webhooks/paypal
 * PayPal webhook endpoint for payment confirmation
 */
import { NextResponse } from 'next/server';

export async function POST(req: Request) {
  try {
    const payload = await req.json();
    
    // Log the payload for now. In the future, import processWebhook from paypal-sales-provider
    console.log('[PayPal Sales Webhook] Received webhook payload:', JSON.stringify(payload, null, 2));

    // PayPal expects a 200 OK
    return NextResponse.json({ received: true }, { status: 200 });
  } catch (error: any) {
    console.error('[PayPal Sales Webhook Error]', error);
    // Still return 200 so PayPal doesn't keep retrying if it's our internal error (or decide based on real logic)
    return NextResponse.json({ error: error.message }, { status: 200 });
  }
}
