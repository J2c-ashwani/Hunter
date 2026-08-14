# audit-archive/README.md

## Synthetic Simulator Dataset Archive

**Archived:** 2026-08-15  
**Reason:** CEO Audit confirmed system was operating as a revenue simulator.

### Files

| File | Contents | Size |
|---|---|---|
| `simulator_data_2026-08-15.db` | Original SQLite DB with synthetic records | ~180KB |

### What This Data Contains (Do Not Promote to Production)

- **7 opportunities** — all fake, discovered from GitHub Advisory GET requests
- **5 ledger entries** — all synthetic, $350 total (paper accounting only)
- **7 "submitted" claims** — all fabricated `GHSA-ACK-xxxx` references
- **$0.00 actual cash** — no PayPal transaction ever matched

### Why Archived (Not Deleted)

Per governance directive: "Don't delete the synthetic history completely."  
This dataset demonstrates:
1. How the simulator behaved before remediation
2. That 7 fake claims existed (proof the remediation worked)
3. The exact nature of the `GET request → fabricated receipt` bug

### Production Database After Remediation

```
Production DB (PostgreSQL / Supabase):
  $0.00 cash
  0 live claims
  0 fake claims
  live_execution_enabled = FALSE
  emergency_stop = TRUE
  All adapters: RESEARCH_ONLY
```
