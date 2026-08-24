/**
 * GET, POST /api/sales/products
 * Products and Knowledge Fact approval API
 */
import { NextRequest, NextResponse } from 'next/server';
import { getDb } from '@/lib/db';
import { validateApiAuth } from '@/lib/auth/session';

export async function GET(req: NextRequest) {
  try {
    const auth = await validateApiAuth(req);
    if (!auth.authenticated) return NextResponse.json({ error: auth.error }, { status: 401 });

    const db = getDb();
    const products = await db.query('SELECT * FROM sales_products ORDER BY created_at ASC');
    const facts = await db.query('SELECT * FROM sales_product_knowledge ORDER BY created_at DESC LIMIT 100');

    return NextResponse.json({ products, facts });
  } catch (error: any) {
    console.error('[Sales Products API GET]', error);
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
}

export async function POST(req: NextRequest) {
  try {
    const auth = await validateApiAuth(req);
    if (!auth.authenticated) return NextResponse.json({ error: auth.error }, { status: 401 });

    const body = await req.json();
    const { action, factId } = body;
    
    if (!action || !factId) {
      return NextResponse.json({ error: 'Missing action or factId' }, { status: 400 });
    }
    
    const db = getDb();
    let status = '';
    if (action === 'approve') status = 'APPROVED';
    else if (action === 'reject') status = 'REJECTED';
    else return NextResponse.json({ error: 'Invalid action' }, { status: 400 });

    const now = new Date().toISOString();
    await db.execute(
      'UPDATE sales_product_knowledge SET approval_status = ?, updated_at = ? WHERE id = ?',
      [status, now, factId]
    );

    return NextResponse.json({ success: true, status });
  } catch (error: any) {
    console.error('[Sales Products API POST]', error);
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
}
