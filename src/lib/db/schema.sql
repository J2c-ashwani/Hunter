-- Database Schema for Resilient-Pasteur (Opportunity Hunter & Cash Capture Agent)

CREATE TABLE IF NOT EXISTS owner_profile (
  id TEXT PRIMARY KEY,
  full_name TEXT NOT NULL,
  email TEXT NOT NULL,
  country TEXT NOT NULL,
  region TEXT NOT NULL,
  jurisdictions TEXT NOT NULL, -- JSON array e.g. ["US", "IN", "GLOBAL"]
  languages TEXT NOT NULL,     -- JSON array e.g. ["English", "Hindi"]
  paypal_email TEXT,
  paypal_kyc_verified INTEGER NOT NULL DEFAULT 1,
  bank_account_configured INTEGER NOT NULL DEFAULT 1,
  bank_routing_details_masked TEXT,
  tax_pan_provided INTEGER NOT NULL DEFAULT 1,
  purpose_code TEXT NOT NULL DEFAULT 'P0802',
  verified_platforms TEXT NOT NULL DEFAULT '["GitHub","HackerOne","Kaggle","RebatePortal"]',
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS opportunities (
  id TEXT PRIMARY KEY,
  title TEXT NOT NULL,
  category TEXT NOT NULL,
  source_url TEXT NOT NULL,
  source_domain TEXT NOT NULL,
  source_type TEXT NOT NULL,
  description TEXT NOT NULL,
  reward_amount REAL NOT NULL,
  reward_currency TEXT NOT NULL DEFAULT 'USD',
  net_usd_equivalent REAL NOT NULL,
  estimated_time_seconds INTEGER NOT NULL,
  cash_required REAL NOT NULL DEFAULT 0.0, -- MUST BE 0.0
  negotiation_required INTEGER NOT NULL DEFAULT 0,
  purchase_required INTEGER NOT NULL DEFAULT 0,
  eligibility_status TEXT NOT NULL,
  automation_status TEXT NOT NULL,
  payout_method TEXT NOT NULL,
  payout_purpose_code TEXT NOT NULL DEFAULT 'P0802',
  deadline TEXT,
  urgency TEXT NOT NULL DEFAULT 'NORMAL',
  
  legitimacy_score REAL NOT NULL DEFAULT 0,
  eligibility_score REAL NOT NULL DEFAULT 0,
  payout_certainty REAL NOT NULL DEFAULT 0,
  risk_score REAL NOT NULL DEFAULT 0,
  expected_net_value REAL NOT NULL DEFAULT 0,
  money_per_minute REAL NOT NULL DEFAULT 0,
  priority_score REAL NOT NULL DEFAULT 0,
  priority_tier TEXT NOT NULL DEFAULT 'P5',
  
  status TEXT NOT NULL,
  status_reason TEXT,
  human_action_required_reason TEXT,
  human_action_instructions TEXT,
  
  first_seen_at TEXT NOT NULL,
  last_verified_at TEXT NOT NULL,
  expires_at TEXT,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_opportunities_status ON opportunities(status);
CREATE INDEX IF NOT EXISTS idx_opportunities_priority ON opportunities(priority_score DESC);
CREATE INDEX IF NOT EXISTS idx_opportunities_category ON opportunities(category);
CREATE INDEX IF NOT EXISTS idx_opportunities_source_domain ON opportunities(source_domain);

CREATE TABLE IF NOT EXISTS opportunity_evidence (
  id TEXT PRIMARY KEY,
  opportunity_id TEXT NOT NULL,
  source_url TEXT NOT NULL,
  terms_snapshot_text TEXT NOT NULL,
  reward_proof_text TEXT NOT NULL,
  eligibility_citations TEXT NOT NULL, -- JSON array
  automation_permission_citations TEXT NOT NULL, -- JSON array
  sha256_hash TEXT NOT NULL,
  captured_at TEXT NOT NULL,
  FOREIGN KEY (opportunity_id) REFERENCES opportunities(id) ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS idx_evidence_opp_id ON opportunity_evidence(opportunity_id);

CREATE TABLE IF NOT EXISTS opportunity_claims (
  id TEXT PRIMARY KEY,
  opportunity_id TEXT NOT NULL,
  owner_id TEXT NOT NULL,
  idempotency_key TEXT UNIQUE NOT NULL,
  execution_mode TEXT NOT NULL, -- 'DRY_RUN' or 'LIVE'
  execution_status TEXT NOT NULL, -- 'PENDING', 'EXECUTING', 'SUCCESS', 'FAILED', 'REJECTED'
  executed_at TEXT NOT NULL,
  submission_payload TEXT,
  response_evidence TEXT,
  receipt_reference TEXT,
  error_message TEXT,
  decay_check_passed INTEGER NOT NULL DEFAULT 1,
  FOREIGN KEY (opportunity_id) REFERENCES opportunities(id) ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS idx_claims_idempotency ON opportunity_claims(idempotency_key);
CREATE INDEX IF NOT EXISTS idx_claims_status ON opportunity_claims(execution_status);

CREATE TABLE IF NOT EXISTS financial_ledger (
  id TEXT PRIMARY KEY,
  timestamp TEXT NOT NULL,
  claim_id TEXT,
  opportunity_id TEXT,
  bucket TEXT NOT NULL,
  gross_amount REAL NOT NULL,
  fees REAL NOT NULL DEFAULT 0.0,
  net_amount REAL NOT NULL,
  currency TEXT NOT NULL DEFAULT 'USD',
  exchange_rate_to_usd REAL NOT NULL DEFAULT 1.0,
  net_usd_equivalent REAL NOT NULL,
  payout_method TEXT NOT NULL,
  purpose_code TEXT NOT NULL DEFAULT 'P0802',
  transaction_reference TEXT,
  verified_at TEXT,
  notes TEXT
);

CREATE INDEX IF NOT EXISTS idx_ledger_bucket ON financial_ledger(bucket);
CREATE INDEX IF NOT EXISTS idx_ledger_timestamp ON financial_ledger(timestamp);

CREATE TABLE IF NOT EXISTS audit_logs (
  id TEXT PRIMARY KEY,
  timestamp TEXT NOT NULL,
  worker_name TEXT NOT NULL,
  action TEXT NOT NULL,
  target_id TEXT,
  actor TEXT NOT NULL,
  policy_check_result TEXT NOT NULL,
  reason TEXT,
  metadata TEXT -- JSON string
);

CREATE INDEX IF NOT EXISTS idx_audit_timestamp ON audit_logs(timestamp DESC);

CREATE TABLE IF NOT EXISTS security_events (
  id TEXT PRIMARY KEY,
  timestamp TEXT NOT NULL,
  severity TEXT NOT NULL,
  event_type TEXT NOT NULL,
  source_domain TEXT,
  details TEXT NOT NULL,
  sanitized_payload_summary TEXT
);

CREATE INDEX IF NOT EXISTS idx_security_timestamp ON security_events(timestamp DESC);

CREATE TABLE IF NOT EXISTS system_settings (
  id TEXT PRIMARY KEY,
  dry_run_mode INTEGER NOT NULL DEFAULT 1,
  live_execution_enabled INTEGER NOT NULL DEFAULT 0,
  auto_execution_enabled INTEGER NOT NULL DEFAULT 1, -- Autonomous-first execution
  emergency_stop INTEGER NOT NULL DEFAULT 0,
  daily_benchmark_usd REAL NOT NULL DEFAULT 100.0,
  continuous_hunting_enabled INTEGER NOT NULL DEFAULT 1,
  scan_interval_seconds INTEGER NOT NULL DEFAULT 300,
  auto_execution_p0_only INTEGER NOT NULL DEFAULT 0,
  max_execution_time_minutes INTEGER NOT NULL DEFAULT 10,
  tier3_ai_model_enabled INTEGER NOT NULL DEFAULT 1,
  updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS daily_metrics (
  date TEXT PRIMARY KEY, -- YYYY-MM-DD
  target_benchmark_usd REAL NOT NULL DEFAULT 100.0,
  cash_captured_today_usd REAL NOT NULL DEFAULT 0.0,
  pending_payouts_usd REAL NOT NULL DEFAULT 0.0,
  verified_rewards_usd REAL NOT NULL DEFAULT 0.0,
  opportunities_found INTEGER NOT NULL DEFAULT 0,
  opportunities_verified INTEGER NOT NULL DEFAULT 0,
  opportunities_eligible INTEGER NOT NULL DEFAULT 0,
  opportunities_executed INTEGER NOT NULL DEFAULT 0,
  successful_claims INTEGER NOT NULL DEFAULT 0,
  autonomous_completed_count INTEGER NOT NULL DEFAULT 0,
  autonomous_completion_rate REAL NOT NULL DEFAULT 0.0,
  failed_claims INTEGER NOT NULL DEFAULT 0,
  scams_rejected INTEGER NOT NULL DEFAULT 0,
  average_money_per_minute REAL NOT NULL DEFAULT 0.0,
  hunting_hours_active REAL NOT NULL DEFAULT 24.0,
  paypal_cleared_usd REAL NOT NULL DEFAULT 0.0,
  bank_cleared_usd REAL NOT NULL DEFAULT 0.0,
  platform_cleared_usd REAL NOT NULL DEFAULT 0.0
);

CREATE TABLE IF NOT EXISTS source_adapters (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  category TEXT NOT NULL,
  source_domain TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'ACTIVE', -- 'ACTIVE', 'CIRCUIT_OPEN', 'PAUSED', 'DISABLED'
  rate_limit_per_minute INTEGER NOT NULL DEFAULT 10,
  consecutive_failures INTEGER NOT NULL DEFAULT 0,
  last_scanned_at TEXT,
  total_opportunities_found INTEGER NOT NULL DEFAULT 0,
  total_yield_usd REAL NOT NULL DEFAULT 0.0,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);
