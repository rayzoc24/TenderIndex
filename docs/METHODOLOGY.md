# TenderIndex — Normalization & Data-Trust Methodology

This document records the exact normalization, price-index, sourcing, and scope-hygiene rules enforced by `backend/models.py`, `backend/ingest.py`, `backend/verify_batch.py`, and `backend/generate_excel.py`.

## 1. Cost Normalization Anchor & Hierarchy

Every benchmark record selects a single `base_cost_cr` using this strict precedence:

1. `actual_completion_cost_cr` (highest preference — audited/actual completion)
2. `awarded_value_cr` (contract award / LoA value — **always retained as the anchor over L1/L2/L3 bid quotes**)
3. `original_est_cost_cr` (sanctioned DPR / CCEA estimate when no award or completion cost exists)

```text
escalation_factor           = target_index_value / original_index_value
normalized_cost_cr          = base_cost_cr * escalation_factor
unit_cost_original          = base_cost_cr / primary_quantity
unit_cost_normalized        = normalized_cost_cr / primary_quantity
```

`bid_submissions` (L1/L2/L3 quotes) are stored strictly as competitive-bidding intelligence and **never** overwrite `awarded_value_cr` or `base_cost_cr`.

---

## 2. WPI Base-Year Transition (`2011-12` → `2022-23`) & Provisional Tagging

### Audit of Index Files in `data/`

| File | Role | Status / Tagging |
| --- | --- | --- |
| `data/cost_indices.csv` | QA/test seed series (`2019-01`..`2027-01`) | `PLACEHOLDER_TEST_SERIES_REPLACE_WITH_OEA_DPIIT` / `CPWD_BCI` — used **only** for `is_dummy = 1` QA rows. |
| `data/cost_indices_delta.csv` | Batch 1 verified WPI rows (`2018-01`..`2026-04`) | Every `source_ref` explicitly tags `Final` vs `Provisional`. |
| `data/cost_indices_delta_batch2.csv` | Batch 2 verified WPI rows + derived post-transition rows | Direct Base `2011-12=100` rows tagged `Final` or `Provisional`; `2026-10` and `2026-11` explicitly tagged `DERIVED` and **held out of production**. |
| `data/cost_indices_delta_batch3.csv` | Batch 3 verified WPI rows (`2023-06`..`2026-04`) | Explicitly tags `Final` vs `Provisional`. |

### Active Production Anchor

- **Latest direct Base `2011-12=100` WPI anchor:** **`2026-04` = `167.0` (Provisional)**, released `2026-05-14`.
- **No fabricated `2027-01` index:** Because no official `2027-01` WPI or CPWD index exists as of `2027-01-02`, all `29` verified production rows normalize strictly to `2026-04` (`167.0` prov), NOT a synthetic `2027-01` estimate.
- **Official linking policy (May 2026 transition):**
  - DPIIT/OEA transitioned WPI from Base `2011-12=100` to Base `2022-23=100` in May 2026.
  - Derived rows in `cost_indices_delta_batch2.csv` (`2026-10` = `173.35` via `1.53 × 113.3`; `2026-11` = `173.81` via `1.53 × 113.6`) are explicitly marked: **`DERIVED ... NOT direct 2011-12 figure — human sign-off required before use`**.
  - Do **not** promote derived post-transition rows into `data/infra_costs.db` until a domain reviewer signs off on whether to re-base the entire series onto `2022-23=100` or stay on linked `2011-12=100`.

### CPWD Building Cost Index (BCI) Splicing Policy

- **No unverified cross-cycle splicing:** CPWD BCI base cycles (`2012`, `2021`, `2023`, `2025`) must **not** be spliced together unless an official CPWD conversion/linking factor is retrieved and cited in `source_ref`.
- Placeholder CPWD rows in `data/cost_indices.csv` apply strictly to QA dummy rows (`is_dummy = 1`).

---

## 3. Source Reliability Grading & Quarantine

| Grade | Meaning | Enters PROD Benchmarks (`v_benchmark_projects`)? |
| --- | --- | --- |
| `A` | Official DPR, BOQ, LoA, or audited completion report | Yes (after `verified_by_reviewer = 1`) |
| `B` | Official agency/PIB/Cabinet/CEA releases, presentations, budgets | Yes (after `verified_by_reviewer = 1`) |
| `C` | Credible secondary/industry reporting or tender mirrors | **Held in staging (`NEEDS_REVIEW`)** until upgraded to Grade `A`/`B` or explicitly approved by a human reviewer |
| `D` | Unverified/rumored figures | **Never** (Master Register only) |

---

## 4. Scope & Companion-Metric Hygiene

- **No blended cross-sector KPIs:** Never average `₹ Cr/route km`, `₹ Cr/km`, `₹ Cr/MW`, and `₹ Cr/MLD` into a single headline metric.
- **Tunnelling & Metro lengths:** Distinguish `route_km`, `individual_bore_km`, and `total_constructed_tunnel_km`.
- **Pumping stations:** Hydraulic Total Dynamic Head (`pumping_head_m > 0`, e.g., `mwc`) is mandatory alongside `capacity_mld`. Excavation depth and motor kW are **never** substituted for TDH.
- **Component reconciliation:** When official Civil / E&M / Trackwork / S&T / Land / Utility Shifting / GST / IDC splits are unavailable, store a single unsplit reconciliation row (`component_category = "Other"`) instead of inventing percentages.
- **DBO / DBMOT O&M bundling:** Multi-year O&M bundled inside headline bids must be flagged explicitly so Capex rates are not distorted.
