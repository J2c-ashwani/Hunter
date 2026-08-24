/**
 * GET, POST /api/sales/prospects
 * Prospects management API
 */
import { NextRequest, NextResponse } from 'next/server';
import { getDb } from '@/lib/db';
import { validateApiAuth } from '@/lib/auth/session';
import { randomUUID } from 'crypto';

export async function GET(req: NextRequest) {
  try {
    const auth = await validateApiAuth(req);
    if (!auth.authenticated) return NextResponse.json({ error: auth.error }, { status: 401 });

    const url = new URL(req.url);
    const search = url.searchParams.get('q');
    
    const db = getDb();
    let query = 'SELECT * FROM sales_prospects';
    let params: any[] = [];
    
    if (search) {
      query += ' WHERE email ILIKE ? OR name ILIKE ?';
      params.push(`%${search}%`, `%${search}%`);
    }
    
    query += ' ORDER BY created_at DESC LIMIT 50';
    
    const prospects = await db.query(query, params);
    return NextResponse.json({ prospects });
  } catch (error: any) {
    console.error('[Sales Prospects API GET]', error);
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
}

export async function POST(req: NextRequest) {
  try {
    const auth = await validateApiAuth(req);
    if (!auth.authenticated) return NextResponse.json({ error: auth.error }, { status: 401 });

    const body = await req.json();
    const db = getDb();
    
    const id = `prospect-${randomUUID()}`;
    const now = new Date().toISOString();
    
    await db.execute(`
      INSERT INTO sales_prospects (
        id, email, name, source, intent_score, qualification_score, state, created_at, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
    `, [
      id,
      body.email,
      body.name || '',
      body.source || 'MANUAL',
      body.intent_score || 0,
      body.qualification_score || 0,
      body.state || 'NEW',
      now,
      now
    ]);

    return NextResponse.json({ id, success: true });
  } catch (error: any) {
    console.error('[Sales Prospects API POST]', error);
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
}
