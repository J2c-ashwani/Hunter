# 14-DAY EMPIRICAL REVENUE DISCOVERY EXPERIMENT PROTOCOL

**System Under Test:** Resilient-Pasteur / Autonomous Real Cash Capture Engine  
**Execution Mode:** LIVE Production Daemon (`npm run daemon`)  
**Database:** Supabase PostgreSQL 17.6 (`DATABASE_URL`)  
**Payout Target:** PayPal Live (`ashwani@fsidigital.ca`) -> HDFC Bank Sweep (`****4892`, Purpose Code `P0802`)  
**Observation Horizon:** 14 Consecutive Days (2026-08-14 to 2026-08-28)  
**Auditor Classification:** Autonomous Experiment Authority  

---

## 1. EXPERIMENT PHASES & TIMELINE

```text
+-------------------------------------------------------------------------------+
| PHASE 1: DAYS 1–2  | OPERATIONAL OBSERVATION                                  |
|                    | Verify daemon stability, supervisor restarts, and telemetry.|
|--------------------+----------------------------------------------------------|
| PHASE 2: DAYS 3–14 | HANDS-OFF EMPIRICAL MEASUREMENT                          |
|                    | Strict zero-touch autonomous hunting. Zero manual claims. |
|--------------------+----------------------------------------------------------|
| EVALUATION MILESTONES:                                                        |
|   - Day 7:  Preliminary Signal & Telemetry Inspection                         |
|   - Day 14: Definitive Empirical Decision                                     |
|   - Day 30: Long-Term Baseline Stability Assessment                           |
+-------------------------------------------------------------------------------+
```

---

## 2. THE 10 NON-NEGOTIABLE INVARIANT GATES

The background worker evaluates every opportunity against all 10 gates. If any gate fails, execution is rejected or routed to telemetry:

1. **Real Payer:** Identifiable, legally accountable paying entity or protocol.
2. **Real Reward:** Explicit positive currency denomination (USD / EUR / INR).
3. **$0 Cash Required:** Absolute zero fees, deposits, subscriptions, or purchases.
4. **No Negotiation:** Predetermined fixed compensation; no sales, bidding, or custom outreach.
5. **Automation Permitted:** ToS & robots.txt allow programmatic script execution.
6. **Owner Eligible:** India resident, verified PayPal KYC, PAN tax ID, HDFC auto-sweep.
7. **Execution Mechanism:** Direct programmatic API, webhook, or official submission endpoint.
8. **Payout Mechanism:** Automated payout via PayPal, Bank ACH/NEFT, or Stripe.
9. **Payout Speed:** Settlement within 24–72 hours (Reject >30-day holds).
10. **Historical Proof:** Public track record of verified payouts on the rail.

---

## 3. RANKING & EXECUTION METRIC

Candidates clearing all 10 gates are sorted and executed by **Expected Net $\$$ per Minute**:

$$\text{Money Per Minute} = \frac{(\text{Gross Reward} - \text{Estimated Fees}) \times \mathbb{P}(\text{Success})}{\max(0.25, \text{Estimated Execution Minutes})}$$

---

## 4. 14-DAY OUTCOME INTERPRETATION MATRIX

At the end of the 14-day measurement window, the system is evaluated strictly on **`CONFIRMED_RECEIVED` Cash**:

| 14-Day Settled Cash | Economic Interpretation | Strategic Next Step |
|---|---|---|
| **$0.00** | Strict zero-touch opportunity pool is scarce/empty | Conclude null hypothesis on current adapter pool |
| **$1.00 – $50.00** | Technically functional, economically weak | Optimize rate limits and add verified high-yield feeds |
| **$50.00 – $200.00** | Viable micro-yield | Keep 24/7 daemon active; scale compute footprint |
| **$200.00 – $500.00** | Strong product-market fit | Double down on top-performing source adapters |
| **$500.00 – $1,000.00+** | High-velocity autonomous yield | Expand infrastructure and increase worker concurrency |

---

## 5. DAILY OWNER HEALTH CHECKLIST (2 MINUTES DAILY)

Check `/api/analytics` or dashboard once daily:
1. `Cash Captured (Today / All-Time)`
2. `Confirmed Payouts Count`
3. `Autonomous Executions vs Failed`
4. `Unmatched Payments Count`
5. `Daemon Heartbeat / Health Status`
