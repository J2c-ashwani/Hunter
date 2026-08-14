import { NextRequest } from 'next/server';
import { LedgerEngine } from '@/lib/engine/ledger';

export const dynamic = 'force-dynamic';

export async function GET(req: NextRequest) {
  const { searchParams } = new URL(req.url);
  const limit = parseInt(searchParams.get('limit') || '100', 10);

  const summary = await LedgerEngine.getLedgerSummary();
  const entries = await LedgerEngine.getAllEntries(limit);
  const unmatched = await LedgerEngine.getUnmatchedPayments();

  return Response.json({ summary, entries, unmatched });
}
