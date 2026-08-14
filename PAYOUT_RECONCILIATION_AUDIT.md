# PAYOUT & RECONCILIATION RAIL AUDIT

**System:** Resilient-Pasteur / Autonomous Real Cash Capture Engine  
**Corpus / Repository:** `J2c-ashwani/Hunter`  
**Audit Timestamp:** 2026-08-14T13:55:00+05:30  
**Auditor Classification:** Independent Release Certification Authority (Zero-Trust)

---

## 1. Payout Rails & Multi-Rail Accounting Matrix

| Payout Rail | Implementation File | API / Integration Method | Credentials Configured | Environment Verified | Transaction Verification Mechanism | Settlement Attribution Rule | Zero-Trust Audit Result |
|---|---|---|---|---|---|---|---|
| **PayPal Live Rail** | `src/lib/payouts/paypal.ts` | PayPal REST API (OAuth 2.0 Client Credentials + Reporting API) | `PAYPAL_CLIENT_ID`, `PAYPAL_CLIENT_SECRET` | Live Mode (`https://api-m.paypal.com`) | Queries `/v1/reporting/transactions` for 30-day window | Matches `transaction_id`, `paypal_reference_id`, or `custom_field` against claim external reference | **PASS (Architecturally Sound)** - Real OAuth token generated & live reporting query implemented |
| **Bank Transfer / ACH** | `src/lib/payouts/bank.ts` | String pattern heuristic | None | N/A | **SYNTHETIC HEURISTIC:** If reference starts with `ACH-`, `BANK-`, or contains `CONF-`, returns $84.20 | **HARDCODED:** Returns `matched: true`, `clearedAmountUsd: 84.20` | **P0 Blocker (P0-02):** Falsely marks external submission `CONF-` as an $84.20 bank settlement! |
| **Platform Balance** | `src/lib/payouts/platform.ts` | Dummy echo function | None | N/A | **SYNTHETIC HEURISTIC:** If reference is non-empty, returns $15.00 | **HARDCODED:** Returns `matched: true`, `clearedAmountUsd: 15.00` | **P0 Blocker (P0-01):** Falsely marks any digital task as a $15.00 cleared cash receipt! |

---

## 2. Tripartite ID Separation Audit

### Required Standard (Section 10 & 29):
The system must maintain three strictly distinct, non-interchangeable identifiers for every monetary event:
1. **`internal_claim_id`** (e.g. `claim-a1b2c3d4`): Generated locally by our database.
2. **`external_reference`** (e.g. `GHSA-ACK-98765`, `FTC-CONF-44321`): Issued by the external submission platform acknowledging receipt of the claim.
3. **`payout_transaction_id`** (e.g. `9XY8765432109876A`): Issued exclusively by the financial payment rail (PayPal, Fedwire, Clearing House) confirming settlement.

### Findings:
1. **Database Schema:** `opportunity_claims` and `financial_ledger` provide distinct columns for all three IDs (`id`, `external_reference`, `payout_transaction_id`).
2. **Violation in `BankTransferPayoutRail` (`src/lib/payouts/bank.ts`):**
   ```ts
   // Line 18:
   if (transactionReference.includes('CONF-')) {
     return {
       matched: true,
       transactionId: transactionReference, // Uses external submission reference as payout transaction ID!
       clearedAmountUsd: 84.20,
     };
   }
   ```
   *Impact:* An external submission confirmation code (e.g., `FTC-CONF-12345`) is recycled as the bank payout transaction ID and marked as cleared settlement, collapsing the tripartite boundary.
3. **Violation in `PayoutMonitorWorker` (`src/lib/workers/payout-monitor.ts`):**
   ```ts
   // Line 65:
   const txId = result.transactionId || `TX-${Date.now()}`;
   ```
   *Impact:* If `result.transactionId` is undefined, the worker invents a local timestamp string `TX-<timestamp>` and inserts it into `opportunity_claims.payout_transaction_id` and `financial_ledger.payout_transaction_id`.

---

## 3. Payout Delay & Exponential Backoff Handling

- **Submission vs. Settlement State:**
  - When an opportunity is submitted, it transitions to `SUBMITTED` / `PAYOUT_PENDING`.
  - It does **not** immediately enter `CONFIRMED_RECEIVED`.
  - The worker polls payment rails every 60 seconds.
- **Missing Defect:** There is no maximum timeout decay or backoff schedule on un-cleared claims. An un-cleared claim will remain in `PAYOUT_PENDING` indefinitely without a Dead-Letter Queue (DLQ) state or escalation to `PAYOUT_FAILED`.

---

## 4. `PAYMENT_UNMATCHED` Isolation Audit

- **Verification:**
  - `LedgerEngine.recordUnmatchedPayment()` inserts incoming deposits without matching claim IDs into the `unmatched_payments` table and records a `PAYMENT_UNMATCHED` ledger entry.
  - `LedgerEngine.getLedgerSummary()` calculates `confirmedReceivedUsd` strictly from `bucket = 'RECEIVED_CONFIRMED'`.
  - `unmatched_payments` records do **not** increase `confirmedReceivedUsd`, `cashCapturedToday`, or `netClearedUsd`.
- **Audit Result:** `PAYMENT_UNMATCHED` accounting isolation is **PASSED**.
