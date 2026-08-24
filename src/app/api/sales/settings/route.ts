/**
 * GET, PUT /api/sales/settings
 * Sales configuration API
 */
import { NextRequest, NextResponse } from 'next/server';
import { getDb } from '@/lib/db';
import { validateApiAuth } from '@/lib/auth/session';

export async function GET(req: NextRequest) {
  try {
    const auth = await validateApiAuth(req);
    if (!auth.authenticated) return NextResponse.json({ error: auth.error }, { status: 401 });

    const db = getDb();
    const settings = await db.queryOne('SELECT * FROM sales_settings LIMIT 1');
    return NextResponse.json({ settings });
  } catch (error: any) {
    console.error('[Sales Settings API GET]', error);
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
}

export async function PUT(req: NextRequest) {
  try {
    const auth = await validateApiAuth(req);
    if (!auth.authenticated) return NextResponse.json({ error: auth.error }, { status: 401 });

    const body = await req.json();
    const db = getDb();
    const now = new Date().toISOString();

    await db.execute(`
      UPDATE sales_settings SET
        fsi_digital_enabled = ?,
        sales_mode = ?,
        max_daily_prospects = ?,
        max_daily_ai_spend_usd = ?,
        follow_up_enabled = ?,
        updated_at = ?
    `, [
      body.fsi_digital_enabled,
      body.sales_mode,
      body.max_daily_prospects,
      body.max_daily_ai_spend_usd,
      body.follow_up_enabled,
      now
    ]);

    return NextResponse.json({ success: true });
  } catch (error: any) {
    console.error('[Sales Settings API PUT]', error);
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
}
