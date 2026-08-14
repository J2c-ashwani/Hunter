import { NextRequest } from 'next/server';
import { LedgerEngine } from '@/lib/engine/ledger';

export const dynamic = 'force-dynamic';

export async function GET(req: NextRequest) {
  const { searchParams } = new URL(req.url);
  const limit = parseInt(searchParams.get('limit') || '100', 10);

  const summary = LedgerEngine.getLedgerSummary();
  const entries = LedgerEngine.getAllEntries(limit);

  return Response.json({ summary, entries });
}
