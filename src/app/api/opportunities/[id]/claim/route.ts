import { NextRequest } from 'next/server';
import { ExecutionWorker } from '@/lib/workers/execution';

export const dynamic = 'force-dynamic';

export async function POST(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const { id } = await context.params;
  const body = await req.json().catch(() => ({}));
  const mode = body.mode as 'DRY_RUN' | 'LIVE' | undefined;

  const executionWorker = new ExecutionWorker();
  const result = await executionWorker.executeClaim(id, mode);

  if (!result.success) {
    return Response.json({ success: false, error: result.error }, { status: 400 });
  }

  return Response.json(result);
}
