# API ENDPOINT AUDIT

**System:** Resilient-Pasteur / Autonomous Real Cash Capture Engine  
**Corpus / Repository:** `J2c-ashwani/Hunter`  
**Audit Timestamp:** 2026-08-14T13:55:00+05:30  
**Auditor Classification:** Independent Release Certification Authority (Zero-Trust)

---

## 1. Complete API Route Enumeration & Assessment Matrix

| Endpoint | Method | Auth Required? | Authorization Level | Input Validation | DB Effects | External Effects | Idempotent | Security Finding / Severity |
|---|---|---|---|---|---|---|---|---|
| `/api/health` | `GET` | NONE (Public) | Anyone | None | Read (`SELECT 1`) | None | YES | Pass (Standard health probe) |
| `/api/settings` | `GET` | NONE | Anyone | None | Read (`system_settings`) | None | YES | Informational leakage of operational parameters |
| `/api/settings` | `PUT` | **MISSING** | **NONE** | Weak (JSON parse) | Updates `system_settings` | Toggles live execution | YES | **P0 Blocker:** Unauthenticated parameter tampering / live execution toggle |
| `/api/emergency-stop` | `GET` | NONE | Anyone | None | Read (`emergency_stop`) | None | YES | Pass |
| `/api/emergency-stop` | `POST` | **MISSING** | **NONE** | Weak (`body.active`) | Updates `system_settings`, writes audit log | Halts / resumes 24/7 worker | YES | **P0 Blocker:** Unauthenticated adversary can engage/disengage emergency kill switch |
| `/api/accounts` | `GET` | NONE | Anyone | None | Read (`owner_profile`) | None | YES | PII Exposure (`full_name`, `email`, `paypal_email`, masked bank) |
| `/api/accounts` | `PUT` | **MISSING** | **NONE** | Weak (Direct object assign) | Updates `owner_profile` (`paypal_email`, `full_name`, etc.) | Diverts all future payouts | YES | **P0 Blocker:** Unauthenticated attacker can hijack PayPal recipient email address |
| `/api/ledger` | `GET` | NONE | Anyone | Optional query param `limit` | Read (`financial_ledger`, `unmatched_payments`) | None | YES | Read-only ledger summary |
| `/api/opportunities` | `GET` | NONE | Anyone | Filter params (`status`, `category`, `tier`, `search`, `sortBy`) | Read (`opportunities`) | None | YES | Pass (Parameterized SQL queries prevent SQLi) |
| `/api/opportunities/[id]` | `GET` | NONE | Anyone | Route param `id` | Read (`opportunities`, `opportunity_evidence`) | None | YES | Pass |
| `/api/opportunities/[id]/claim` | `POST` | **MISSING** | **NONE** | Optional `body.mode` | Inserts `opportunity_claims`, updates `opportunities`, records ledger | Triggers live claim submission on external platform | YES (Idempotency key) | **P0 Blocker:** Unauthenticated user can force live claim submissions |
| `/api/opportunities/[id]/human-action` | `POST` | **MISSING** | **NONE** | Body payload | Updates `opportunities` (`HUMAN_REQUIRED` -> `READY`), triggers auto-claim | Executes external claim with synthetic human approval | YES | **P0 Blocker:** Bypasses authentic human sworn statement / biometric check |
| `/api/sources` | `GET` | NONE | Anyone | None | Read (`source_adapters`) | None | YES | Pass |
| `/api/sources` | `POST` | **MISSING** | **NONE** | None | Reads/writes multiple tables | Triggers immediate network scan cycle across all external adapters | NO | **P1 Defect:** Unauthenticated user can spam external rate limits |
| `/api/analytics` | `GET` | NONE | Anyone | None | Read (`daily_metrics`, `opportunities`, `financial_ledger`) | None | YES | Pass |
| `/api/events` | `GET` | NONE | Anyone | None (Server-Sent Events) | In-memory orchestrator telemetry logs | None | YES | Pass |
| `/api/audit` | `GET` | NONE | Anyone | Query param `limit` | Read (`audit_logs`) | None | YES | Pass |
| `/api/security` | `GET` | NONE | Anyone | None | Read (`security_events`) | None | YES | Pass |

---

## 2. Detailed Endpoint Vulnerability Analysis

### A. Endpoint: `PUT /api/accounts` (CRITICAL P0 BLOCKER)
- **Source File:** `src/app/api/accounts/route.ts`
- **Code:**
  ```ts
  export async function PUT(req: NextRequest) {
    const body = await req.json();
    const db = getDb();
    db.prepare(`
      UPDATE owner_profile
      SET full_name = ?, email = ?, country = ?, region = ?, jurisdictions = ?,
          languages = ?, paypal_email = ?, purpose_code = ?, updated_at = ?
      WHERE id = 'owner-pasteur-001'
    `).run(body.fullName, body.email, body.country, body.region, ...);
  ```
- **Vulnerability:** Zero session, cookie, API key, or JWT validation.
- **Exploit Scenario:** An attacker sends `PUT /api/accounts` with `{"paypalEmail": "attacker@darkweb.org"}`. The database is updated, and all subsequent autonomous payout settlements will be routed to the attacker.
- **Required Fix:** Enforce `OWNER_API_KEY` or session authentication header `Authorization: Bearer <token>` before executing updates.

### B. Endpoint: `POST /api/emergency-stop` (CRITICAL P0 BLOCKER)
- **Source File:** `src/app/api/emergency-stop/route.ts`
- **Code:**
  ```ts
  export async function POST(req: NextRequest) {
    const body = await req.json().catch(() => ({}));
    const active = Boolean(body.active);
    const reason = body.reason || 'Owner triggered emergency stop state change';
    const result = EmergencyStopManager.setEmergencyStop(active, reason, 'OWNER');
    return Response.json({ success: true, emergencyStop: result });
  }
  ```
- **Vulnerability:** Unauthenticated state mutation.
- **Exploit Scenario:** An attacker disables safety stops while injecting malicious claims.
- **Required Fix:** Check `req.headers.get('x-emergency-key') === process.env.EMERGENCY_STOP_KEY || req.headers.get('authorization') === ...`.

### C. Endpoint: `POST /api/opportunities/[id]/claim` (CRITICAL P0 BLOCKER)
- **Source File:** `src/app/api/opportunities/[id]/claim/route.ts`
- **Vulnerability:** Allows unauthenticated callers to trigger live execution with forced `mode: 'LIVE'`.
- **Required Fix:** Protect with owner authentication middleware.

---

## 3. SQL Injection Audit

All database queries across `src/app/api/` use parameterized SQLite statements (`db.prepare('... WHERE status = ?').all(status)`). No string concatenations of user input into SQL syntax were discovered. SQL injection protection is **PASSED**.
