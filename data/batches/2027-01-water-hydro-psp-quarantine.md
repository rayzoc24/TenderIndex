# Quarantine / Gaps Report — Batch 2 (`2027-01` Water, Pumping Stations, Hydropower & PSP)

- **Batch File:** `data/batches/2027-01-water-hydro-psp-batch.json` (**15 real records**: 8 Maharashtra/MMRDA/BMC Water & STP + 7 PIB/CCEA Hydropower)
- **Sources Delta:** `data/sources_delta_batch2.csv` (15 rows: 8 Grade `B` official PIB/MMRDA, 7 Grade `C` secondary/governance reporting on BMC awards)
- **Indices Delta:** `data/cost_indices_delta_batch2.csv` (32 direct Base `2011-12=100` rows through `2026-04` + 2 explicitly flagged **derived** rows `2026-10` & `2026-11` using the official OEA `1.53` linking factor)
- **Staging DB:** `data/infra_costs_staging.db` now holds **30 real records** (15 Batch 1 + 15 Batch 2), all `is_dummy = 0`, `verified_by_reviewer = 0`, normalized strictly to **`2026-04` (WPI `167.0` prov)**.
- **Production DB:** `data/infra_costs.db` **NOT modified** (still holds only the 5 original dummy test rows).

---

## 1. WPI Base-Year Transition Verification (`2011-12` → `2022-23`)

Retrieved directly from **OEA/DPIIT (`eaindustry.nic.in`) & PIB**:
- **Official Linking Factors** (geometric mean ratio of FY 2024–25 indices):
  - **All Commodities:** **`1.53`**
  - **Primary Articles:** `1.71`
  - **Fuel & Power:** `1.65`
  - **Manufactured Products:** `1.44`
- **Important Caveat:** OEA explicitly discourages deriving linking factors below major-group level and leaves linking methodology choice to users.
- **Derived Recent Indices (NOT used as staging normalization anchor):**
  - `2026-10`: Base `2022-23` = `113.3` → Derived Base `2011-12` ≈ **`173.35`** (`113.3 × 1.53`)
  - `2026-11`: Base `2022-23` = `113.6` → Derived Base `2011-12` ≈ **`173.81`** (`113.6 × 1.53`)
- **Missing Anchor:** Official **`2027-01`** WPI and CPWD BCI have **not** been published as of `2027-01-01`. Staging normalization stays anchored strictly on direct Base `2011-12` **`2026-04` = `167.0` (provisional)**.
- **CPWD Base Cycles:** No unverified chaining across PAR 2012 / 2021 / 2023 / 2025 was added.

---

## 2. Quarantined / Excluded Candidates (Strict Guardrails Applied)

| Candidate Project | Reason Quarantined (Not Ingested) | Action Needed to Admit |
| :--- | :--- | :--- |
| **BMC Bhandup Complex 2,000 MLD Clear Water Pumping Station** (~`₹ 940 Cr`) | **Missing mandatory `pumping_head_m`.** Public news reports cite `18 m` — verified to be **excavation depth** (out of 20.5 m), NOT hydraulic Total Dynamic Head (TDH). | Retrieve hydraulic TDH (m) & kW rating from BMC tender BOQ / DPR. |
| **BMC MSDP-II Malad / Malvani STP (454 MLD)** | Exact individual rupee bid figure not explicitly confirmed in the retrieved source snippet (only total 7-plant sum `~₹ 25,963 Cr` cited). | Retrieve exact MCGM Standing Committee resolution / LoA value. |
| **PMC Mula-Mutha River Pollution Abatement (396 MLD, `₹ 990.26 Cr`, `2016-01`)** | `2016-01` PIB WPI (`175.7`) is on **Base `2004-05=100`**, NOT Base `2011-12=100`. | Pull official `2016-01` Base `2011-12` back-series figure from `eaindustry.nic.in`. |
| **Dibang Multipurpose Project (2,880 MW, `₹ 28,080.35 Cr`, Arunachal Pradesh)** | **Multipurpose** project (major flood moderation + hydropower) — raw `₹ Cr/MW` overstates pure hydropower benchmarks if unallocated. | Extract CEA power-component cost allocation & confirm CCEA final approval date. |
| **Turga Pumped Storage Project (1,000 MW, WBSEDCL, ~`₹ 4,500 Cr`)** | Exact price-level month (`YYYY-MM`) of the `₹ 4,500 Cr` estimate not verified in a primary CEA/WBSEDCL document. | Extract dated CEA Concurrence letter / JICA loan appraisal report. |
| **Bhavali (1,500 MW) / Bhivpuri (1,000 MW) / Upper Sileru (1,350 MW) / Kundah (500 MW) PSPs** | Capacities verified via CEA, but dated primary cost estimates (`₹ Cr` + `price_level_date`) were not verified in primary documents during this batch. | Pull CEA PSP Concurrence PDFs / tariff petitions for exact project cost & price level. |

---

## 3. Staged Batch 2 Data Gaps (`verified_by_reviewer = false`)

1. **BMC MSDP-II 6 STPs (`TI-WTR-BOM-002` to `007`, Grade `C`):**
   - Currently sourced from secondary/governance coverage of April–May 2022 L1 bids (`governancenow.com`).
   - **Capex vs O&M:** All 6 bid values include multi-year O&M — **do not compare directly** against pure construction-only STP benchmarks until Capex and O&M are separated from MCGM Standing Committee resolutions / LoAs.
   - Replace source with official MCGM LoAs to upgrade from Grade `C` → Grade `A`.
2. **BMC Bhandup 2,000 MLD WTP (`TI-WTR-BOM-008`, Grade `C`):**
   - Capex (`₹ 2,243.44 Cr` = `₹ 1.12 Cr/MLD` original) and 15-yr O&M (`₹ 1,880.44 Cr`) are **explicitly separated** in `component_breakdowns`. Verify against Welspun BSE/NSE filing or BMC LoA to upgrade to Grade `A`.
3. **MMRDA Surya 403 MLD (`TI-WTR-MMR-001`, Grade `B`):**
   - `awarded_value_cr` (`₹ 1,329.01 Cr`) covers DBMOT incl. 8-yr O&M, pipelines (`80+ km`), and tunnels. Pipe ID/material and Capex vs O&M split pending contract PDF.
4. **7 Hydropower Projects (`TI-HYD-JK-009` to `TI-HYD-HP-015`, Grade `B`):**
   - All 7 carry unsplit CCEA total project costs (`component_category: "Other"`). Civil / Hydro-Mechanical / E&M / IDC splits pending CEA DPR extraction.
   - Note `TI-HYD-SK-010` (**Teesta-VI**, `16.04 ₹ Cr/MW` normalized `2026-04`) includes brownfield acquisition cost + balance construction works — flag as outlier when benchmarking greenfield hydro.
   - Exact PIB `PRID=...` URLs still pending manual lookup for all 7 releases.

---

## 4. Human Review Checklist (Before Promoting Batch 2 to Production)

- [ ] Decide whether to adopt OEA official linking factor (`1.53`) to roll forward `2026-04` → `2026-11` (`173.81`) or wait for official `2027-01` releases.
- [ ] Replace Grade `C` secondary citations on `TI-WTR-BOM-002..008` with official MCGM Standing Committee resolutions / LoAs / BSE filings.
- [ ] Retrieve hydraulic `pumping_head_m` (TDH) for BMC Bhandup 2,000 MLD Pumping Station (and 2–3 additional MMR/AMC/BWSSB pumping stations) for **Batch 3 (Pumping Stations & PSPs)**.
- [ ] Extract exact Civil/HM/E&M/IDC splits from CEA DPRs for `TI-HYD-JK-009..015`.
- [ ] Attach exact PIB `PRID=...` URLs in `data/sources_delta_batch2.csv`.
- [ ] Flip `verified_by_reviewer = true` only after human sign-off, promote `data/infra_costs_staging.db` → `data/infra_costs.db`, and regenerate `exports/India_Infra_Cost_Benchmarks_Jan2027.xlsx --mode prod`.
