/**
 * POST /api/sales/chat
 * Website chat endpoint for the sales agent
 */
import { NextResponse } from 'next/server';
import { getDb } from '@/lib/db';
import { randomUUID } from 'crypto';

export async function POST(req: Request) {
  try {
    const body = await req.json();
    const { message, prospectId, conversationId } = body;
    
    if (!message) {
      return NextResponse.json({ error: 'Message is required' }, { status: 400 });
    }

    const db = getDb();
    
    // Simple placeholder for Conversation Engine logic
    let pid = prospectId;
    if (!pid) {
      pid = `prospect-${randomUUID()}`;
      const now = new Date().toISOString();
      // Only insert if table exists, this is a stub essentially but we can do a real insert
      try {
        await db.execute(`
          INSERT INTO sales_prospects (id, source, state, created_at, updated_at)
          VALUES (?, 'INBOUND_CHAT', 'NEW', ?, ?)
        `, [pid, now, now]);
      } catch (e) {
        // Ignore if table missing during initial setup
      }
    }

    let cid = conversationId || `conv-${randomUUID()}`;

    // Placeholder response
    const response = "Hello! I'm the AI sales assistant. I'm currently in early MVP and cannot process full queries yet, but feel free to leave your contact info!";
    
    return NextResponse.json({
      response,
      conversationId: cid,
      prospectId: pid,
      state: 'QUALIFYING'
    });
  } catch (error: any) {
    console.error('[Sales Chat API POST]', error);
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
}
