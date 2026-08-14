import { NextRequest, NextResponse } from 'next/server';
import { ExecutionWorker } from '@/lib/workers/execution';
import { validateApiAuth } from '@/lib/auth/session';

export const dynamic = 'force-dynamic';

export async function POST(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const auth = validateApiAuth(req, { allowWorkerSecret: true });
  if (!auth.authenticated) {
    return NextResponse.json({ error: auth.error || 'Unauthorized to trigger claim execution.' }, { status: 401 });
  }

  const { id } = await context.params;
  const body = await req.json().catch(() => ({}));
  const mode = body.mode as 'DRY_RUN' | 'LIVE' | undefined;

  const executionWorker = new ExecutionWorker();
  const result = await executionWorker.executeClaim(id, mode);

  if (result.requiresHumanAction) {
    return NextResponse.json({
      success: false,
      requiresHumanAction: true,
      opportunityId: id,
      error: result.error,
    });
  }

  if (!result.success) {
    return NextResponse.json({ success: false, error: result.error }, { status: 400 });
  }

  return NextResponse.json(result);
}
