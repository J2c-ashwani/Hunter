/**
 * Database Seed (Test SQLite Only)
 * System: Autonomous Revenue Opportunity Research Engine
 *
 * Production PostgreSQL seeding is handled by seedPgDatabase() in pg.ts.
 * This file only provides synchronous SQLite seeding for test environments.
 */

import Database from 'better-sqlite3';

/**
 * Synchronous SQLite seed for test environments.
 * Called by createSqliteTestClient() in db/index.ts.
 */
export function seedDatabaseSync(db: Database.Database): void {
  const existingOwner = db.prepare('SELECT id FROM owner_profile LIMIT 1').get();
  if (existingOwner) {
    // Already seeded — but still ensure today's metrics row exists
    ensureDailyMetrics(db);
    return;
  }

  // 1. Owner Profile
  db.prepare(`
    INSERT OR IGNORE INTO owner_profile (
      id, full_name, email, country, region, jurisdictions, languages,
      paypal_email, paypal_kyc_verified, bank_account_configured,
      bank_routing_details_masked, tax_pan_provided, purpose_code,
      verified_platforms, created_at, updated_at
    ) VALUES (
      'owner-pasteur-001',
      ?, ?, 'IN', 'Maharashtra',
      '["US", "IN", "GLOBAL"]', '["English", "Hindi"]',
      ?, 1, 1,
      '****masked****', 1, 'P0802',
      '["GitHub", "HackerOne", "Kaggle"]',
      datetime('now'), datetime('now')
    )
  `).run(
    process.env.OWNER_FULL_NAME || 'Ashwani Kumar',
    process.env.OWNER_PAYPAL_EMAIL || 'ashwani@fsidigital.ca',
    process.env.OWNER_PAYPAL_EMAIL || 'ashwani@fsidigital.ca'
  );

  // 2. System Settings — Execution-ENABLED defaults for zero-touch mode
  db.prepare(`
    INSERT OR IGNORE INTO system_settings (
      id, dry_run_mode, live_execution_enabled, auto_execution_enabled,
      execution_emergency_stop, research_enabled, daily_benchmark_usd, continuous_hunting_enabled,
      scan_interval_seconds, auto_execution_p0_only, max_execution_time_minutes,
      tier3_ai_model_enabled, updated_at
    ) VALUES (
      'settings-global', 0, 1, 1,
      0, 1, 1000.0, 1,
      120, 0, 10, 1, datetime('now')
    )
  `).run();

  // 3. Source Adapters — all RESEARCH_ONLY
  const adapters = [
    { id: 'adapter-settlement', name: 'FTC Settlement Adapter', category: 'SETTLEMENT_UNCLAIMED', domain: 'ftc.gov' },
    { id: 'adapter-bounty', name: 'GitHub Security Advisory Adapter', category: 'BOUNTY_SECURITY', domain: 'api.github.com' },
    { id: 'adapter-live-bounties', name: 'Live Security Bounty Adapter', category: 'BOUNTY_SECURITY', domain: 'api.github.com' },
    { id: 'adapter-live-settlements', name: 'Live Settlement Public Adapter', category: 'SETTLEMENT_UNCLAIMED', domain: 'ftc.gov' },
    { id: 'adapter-rebate', name: 'Developer Rebate Adapter', category: 'REBATE_PROMOTION', domain: 'developers.google.com' },
    { id: 'adapter-microtask', name: 'MicroTask Adapter', category: 'MICRO_TASK', domain: 'commonvoice.mozilla.org' },
    { id: 'adapter-competition', name: 'Competition Adapter', category: 'COMPETITION_PRIZE', domain: 'kaggle.com' },
  ];

  for (const a of adapters) {
    db.prepare(`
      INSERT OR IGNORE INTO source_adapters (
        id, name, category, source_domain, status, created_at, updated_at
      ) VALUES (?, ?, ?, ?, 'RESEARCH_ONLY', datetime('now'), datetime('now'))
    `).run(a.id, a.name, a.category, a.domain);
  }

  // 4. Today's daily metrics
  ensureDailyMetrics(db);
}

function ensureDailyMetrics(db: Database.Database): void {
  const today = new Date().toISOString().slice(0, 10);
  db.prepare(`
    INSERT OR IGNORE INTO daily_metrics (date, target_benchmark_usd)
    VALUES (?, 1000.0)
  `).run(today);
}
