import { NextRequest, NextResponse } from 'next/server';
import { getDb } from '@/lib/db';
import { validateApiAuth } from '@/lib/auth/session';

export const dynamic = 'force-dynamic';

export async function GET() {
  const db = getDb();
  const settings = await db.queryOne('SELECT * FROM system_settings WHERE id = ?', ['settings-global']);

  if (!settings) {
    return NextResponse.json({ error: 'Settings not found' }, { status: 404 });
  }

  return NextResponse.json({
    settings: {
      id: settings.id,
      dryRunMode: Boolean(settings.dry_run_mode),
      liveExecutionEnabled: Boolean(settings.live_execution_enabled),
      executionEmergencyStop: Boolean(settings.execution_emergency_stop),
      researchEnabled: Boolean(settings.research_enabled),
      dailyBenchmarkUsd: settings.daily_benchmark_usd,
      continuousHuntingEnabled: Boolean(settings.continuous_hunting_enabled),
      scanIntervalSeconds: settings.scan_interval_seconds,
      autoExecutionP0Only: Boolean(settings.auto_execution_p0_only),
      maxExecutionTimeMinutes: settings.max_execution_time_minutes,
      tier3AiModelEnabled: Boolean(settings.tier3_ai_model_enabled),
      updatedAt: settings.updated_at,
    },
  });
}

export async function PUT(req: NextRequest) {
  const auth = validateApiAuth(req);
  if (!auth.authenticated) {
    return NextResponse.json({ error: auth.error || 'Unauthorized to modify system settings.' }, { status: 401 });
  }

  const body = await req.json();
  const db = getDb();
  const now = new Date().toISOString();

  if (body.scanIntervalSeconds !== undefined && (typeof body.scanIntervalSeconds !== 'number' || body.scanIntervalSeconds <= 0)) {
    return NextResponse.json({ error: 'scanIntervalSeconds must be a positive number' }, { status: 400 });
  }
  if (body.maxExecutionTimeMinutes !== undefined && (typeof body.maxExecutionTimeMinutes !== 'number' || body.maxExecutionTimeMinutes <= 0)) {
    return NextResponse.json({ error: 'maxExecutionTimeMinutes must be a positive number' }, { status: 400 });
  }

  await db.execute(`
    UPDATE system_settings
    SET dry_run_mode = ?,
        live_execution_enabled = ?,
        daily_benchmark_usd = ?,
        continuous_hunting_enabled = ?,
        scan_interval_seconds = ?,
        auto_execution_p0_only = ?,
        max_execution_time_minutes = ?,
        tier3_ai_model_enabled = ?,
        updated_at = ?
    WHERE id = 'settings-global'
  `, [
    body.dryRunMode ? 1 : 0,
    body.liveExecutionEnabled ? 1 : 0,
    body.dailyBenchmarkUsd ?? 100.0,
    body.continuousHuntingEnabled ? 1 : 0,
    body.scanIntervalSeconds ?? 300,
    body.autoExecutionP0Only ? 1 : 0,
    body.maxExecutionTimeMinutes ?? 10,
    body.tier3AiModelEnabled ? 1 : 0,
    now
  ]);

  return NextResponse.json({ success: true, message: 'Settings updated successfully.' });
}
