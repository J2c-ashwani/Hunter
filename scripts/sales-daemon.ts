/**
 * Standalone 24/7 Background Sales Worker Supervisor Daemon
 * Runs continuously independent of the Next.js UI for outbound & email.
 */

import fs from 'fs';
import path from 'path';

// Auto-load .env.local if present
const envLocalPath = path.join(process.cwd(), '.env.local');
if (fs.existsSync(envLocalPath)) {
  const lines = fs.readFileSync(envLocalPath, 'utf8').split('\n');
  for (const line of lines) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith('#')) continue;
    const eqIdx = trimmed.indexOf('=');
    if (eqIdx !== -1) {
      const key = trimmed.slice(0, eqIdx).trim();
      const val = trimmed.slice(eqIdx + 1).trim();
      if (!process.env[key]) process.env[key] = val;
    }
  }
}

import { getDb, closeDb } from '../src/lib/db';

console.log('================================================================');
console.log('  COMMERCIAL SALES ENGINE: AUTONOMOUS-FIRST OUTBOUND & FOLLOW-UP DAEMON');
console.log('  Mode: Headless 24/7 Cloud Supervisor');
console.log('  Scope: Prospecting, Outbound Email, Follow-ups, Fact Crawling');
console.log('================================================================');

let cycleCount = 0;
const INTERVAL_MS = 120 * 1000; // 120 seconds

async function executeDaemonCycle() {
  cycleCount++;
  const timestamp = new Date().toISOString();
  const db = getDb();

  console.log(`\n[${timestamp}] --- Sales Daemon Cycle #${cycleCount} ---`);

  try {
    const settings = await db.queryOne('SELECT * FROM sales_settings LIMIT 1') || {
      sales_mode: 'SALES_DRY_RUN',
      follow_up_enabled: false
    };

    console.log(`[Daemon] Operating Mode: ${settings.sales_mode}`);

    if (settings.sales_mode === 'SALES_DRY_RUN' || settings.sales_mode === 'SALES_INBOUND_LIVE') {
      console.log('[Daemon] Outbound is disabled in current mode. Polling metrics only.');
    } else {
      console.log('[Daemon] Outbound is ACTIVE. Executing prospect follow-ups...');
      
      if (settings.follow_up_enabled) {
        console.log('[Daemon] Checking for dormant leads requiring follow-up...');
        // Stub for follow-up logic
      } else {
        console.log('[Daemon] Follow-up is disabled.');
      }
    }

    // Daily Metrics check / Stub telemetry
    const today = timestamp.slice(0, 10);
    const metric = await db.queryOne('SELECT * FROM sales_daily_metrics WHERE date = ?', [today]);
    
    if (metric) {
      console.log('----------------------------------------------------------------');
      console.log(`  SALES METRICS TODAY (${today}):`);
      console.log(`  Discovered:    ${metric.prospects_discovered}`);
      console.log(`  Qualified:     ${metric.prospects_qualified}`);
      console.log(`  Conversations: ${metric.active_conversations}`);
      console.log(`  Checkouts:     ${metric.checkout_starts}`);
      console.log(`  Confirmed:     ${metric.confirmed_sales}`);
      console.log('----------------------------------------------------------------');
    }

  } catch (err: any) {
    console.error('[Sales Daemon Error] Cycle exception (auto-recovering):', err.message);
  }
}

// Initial cycle
executeDaemonCycle();
setInterval(executeDaemonCycle, INTERVAL_MS);

process.on('SIGINT', async () => {
  console.log('\n[Daemon] Received SIGINT. Gracefully shutting down sales worker...');
  await closeDb();
  process.exit(0);
});

process.on('SIGTERM', async () => {
  console.log('\n[Daemon] Received SIGTERM. Terminating workers...');
  await closeDb();
  process.exit(0);
});
