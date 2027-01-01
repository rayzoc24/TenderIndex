# Quarantine / Gaps Report — Batch 3 (`2027-01` Pumping Stations & Pumped Storage Projects)

- **Batch File:** `data/batches/2027-01-pumping-psp-batch.json` (**8 records**: 7 Pumped Storage Projects + 1 Clear Water Pumping Station with verified `24 mwc` hydraulic TDH)
- **Sources Delta:** `data/sources_delta_batch3.csv` (8 rows: 6 Grade `B`, 2 Grade `C`)
- **Indices Delta:** `data/cost_indices_delta_batch3.csv` (adds 2 new official PIB WPI Base `2011-12` months: `2023-06 = 149.0` prov and `2025-09 = 154.9` prov)
- **Staging DB:** `data/infra_costs_staging.db` (will hold **38 real records** total: 15 Batch 1 + 15 Batch 2 + 8 Batch 3)
- **Production DB:** `data/infra_costs.db` **NOT modified**; all Batch 3 rows have `is_dummy = 0` and `verified_by_reviewer = 0`.

---

## 1. Key Scope & Hydraulic Verification Notes

1. **BMC Bhandup 2,000 MLD Clear Water Pumping Station (`TI-PMP-BOM-008`):**
   - **Verified true hydraulic head:** **`24.0 m` (`24 mwc`)** — 10 main pumps (`11,458 m³/hr @ 24 mwc`) + 3 trimmer pumps (`5,729 m³/hr @ 24 mwc`), Tender Ref. `MGC/F/7618 dtd. 01.09.2025`.
   - **Explicitly separated from excavation depth:** The `18 m` / `20.5 m` depth cited in press reports is civil excavation depth, **not** TDH.
   - **Kept Grade `C` (`NEEDS_REVIEW`):** Secondary tender mirror cites `₹ 940 Cr` estimate vs. up to `₹ 1,844.81 Cr` comprehensive bid evaluation (Dec 2025). Verify official MCGM LoA PDF before upgrading to Grade `A`.
2. **Upper Indravati PSP (`TI-PSP-OD-005`):**
   - `awarded_value_cr = ₹ 3,372.88 Cr` (**MEIL EPC excl. GST**) is selected over `original_est_cost_cr = ₹ 4,708.64 Cr` (total capital cost incl. GST/IDC/contingencies). Flagged in `physical_dimensions_notes` so reviewers do not compare excl.-GST EPC blindly against incl.-GST/IDC turnkey (`Upper Sileru`, `₹ 11,881.50 Cr`).
3. **Bhivpuri PSP (`TI-PSP-MH-002`):**
   - Uses full board-approved capex (`₹ 5,666 Cr`, Oct 2024). Separate partial package **`₹ 2,470 Cr`** (HCC–Tata Projects JV, Civil & HM only, Mar 2025) is noted for future component-level breakdown once E&M/IDC awards are published.
4. **Chitravathi PSP (`TI-PSP-AP-007`):**
   - Kept Grade `C` (`NEEDS_REVIEW`): `₹ 1,511.10 Cr` **excludes IDC**, and exact DPR price-level month requires PDF check (`2024-12` used as FY 2024–25 CEA concurrence batch anchor).

---

## 2. Quarantined Candidates (Not Ingested — Missing Required Primary Data)

| Candidate Project | Reason Quarantined | Action Needed |
| :--- | :--- | :--- |
| **BMC Mogra SWD Pumping Station** (`₹ 290.88 Cr`) | Missing hydraulic TDH (`pumping_head_m`) and verified `capacity_mld` (stormwater pumps typically rated in `m³/sec`). | Retrieve hydraulic TDH (m) & `m³/sec` → `MLD` basis from MCGM DPR. |
| **BMC Mahul / Wadala SWD Pumping Station** (`₹ 605 Cr`) | Missing hydraulic TDH (`pumping_head_m`) and verified `capacity_mld`. | Retrieve MCGM BRIMSTOWAD tender BOQ. |
| **BMC Panjrapur 910 MLD WTP & Pumping Station** (`₹ 3,145 Cr`) | Combined WTP + pumping station cost with unverified separate pumping TDH (`m`). | Split WTP vs pumping station cost and retrieve hydraulic TDH. |
| **Tata Power Shirawta PSP (1,800 MW, ~`₹ 11,871 Cr`)** | Exact CEA concurrence / board-approval `price_level_date` (`YYYY-MM`) not yet verified from primary filing. | Verify Tata Power board filing date / CEA concurrence order. |
| **Adani Tarali PSP (1,500 MW, `₹ 5,675 Cr`)** | Filing ambiguity flagged (`₹ 56.75 Cr` survey-only vs `₹ 5,675 Cr` full capex); exact `price_level_date` unverified. | Pull official CEA DPR / MoEFCC revised filing. |
| **Greenko Pinnapuram IREP PSP (1,680 MW)** | Integrated solar + wind + PSP project; standalone PSP capex & `price_level_date` not separated in public summary. | Extract standalone PSP cost from tariff/regulatory filing. |
| **WBSEDCL Turga PSP (1,000 MW, ~`₹ 4,500 Cr`)** | Price-level month of `₹ 4,500 Cr` estimate not verified in dated primary CEA/JICA document. | Extract dated CEA Concurrence / JICA appraisal PDF. |

---

## 3. Human Review Checklist (Before Promoting Batch 3)

- [ ] Confirm official MCGM LoA PDF for `TI-PMP-BOM-008` (`₹ 940 Cr` estimate vs `₹ 1,844.81 Cr` evaluation) and verify exact `24 mwc` TDH on all duty points.
- [ ] Verify exact PIB `PRID=...` URLs for `SRC-PIB-PSP-201` through `SRC-PIB-PSP-206`.
- [ ] Confirm exact DPR `price_level_date` and IDC inclusion for `TI-PSP-AP-007` (`Chitravathi`).
- [ ] Extract gross/rated head (`m`) and energy storage hours (`GWh`) for all 7 PSPs from CEA Concurrence PDFs.
- [ ] Only after human sign-off, promote verified rows from `data/infra_costs_staging.db` into `data/infra_costs.db` and regenerate `exports/India_Infra_Cost_Benchmarks_Jan2027.xlsx --mode prod`.
