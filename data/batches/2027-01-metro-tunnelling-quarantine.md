# Quarantine / Gaps Report — Batch `2027-01` (Metro Rail & Tunnelling)

- **Batch File:** `data/batches/2027-01-metro-tunnelling-batch.json` (15 real PIB-sourced records; 11 Metro Rail + 4 Tunnelling)
- **Sources Delta:** `data/sources_delta.csv` (15 rows; Grade `B`, official Press Information Bureau releases)
- **Indices Delta:** `data/cost_indices_delta.csv` (22 official PIB/OEA-DPIIT WPI All Commodities rows, Base `2011-12=100`, `2018-01` through `2026-04`)
- **Staging DB:** `data/infra_costs_staging.db` (normalized to **`2026-04`**, WPI `167.0` prov — latest published Base `2011-12` month)
- **Production DB:** `data/infra_costs.db` **NOT modified**; all 15 staged rows have `is_dummy = 0` and `verified_by_reviewer = 0`.

---

## 1. Index & Base-Period Gaps (Critical Before Live Jan 2027 Benchmarking)

1. **No Official `2027-01` Index Yet:** As of `2027-01-01`, neither OEA/DPIIT WPI nor CPWD BCI for January 2027 has been published. This staging run normalizes strictly to **`2026-04` (`167.0` prov)** — do not treat those figures as final Jan 2027 costs.
2. **WPI Base-Year Transition (May 2026):** DPIIT/OEA transitioned official WPI releases from **Base `2011-12=100`** to **Base `2022-23=100`** starting May 2026 (e.g., Oct 2026 = `113.3`, Nov 2026 = `113.6` on Base `2022-23`). Do **not** mix Base `2022-23` values into Base `2011-12` ratios until the official OEA linking factor is verified and recorded.
3. **CPWD Cost Index Not Added in This Delta:** CPWD transitioned across PAR 2012 → PAR 2021 → PAR 2023 → PAR 2025 base cycles. No unverified CPWD chaining was inserted into `cost_indices_delta.csv`. Pull official regional CPWD Office Memorandums from `cpwd.gov.in` directly before adding CPWD-indexed Metro stations/depots.
4. **Provisional vs. Final WPI:** Months `2024-03`, `2024-08`, `2024-09`, and `2024-10` use **Final** WPI values; earlier/later months in `cost_indices_delta.csv` reflect **Provisional** values from initial PIB press releases. Replace provisional values with final OEA CSV downloads (`eaindustry.nic.in`) during human sign-off.

---

## 2. Project-Level Data Gaps (Zero-Fabrication Quarantine List)

| Project ID | Scope / Cost Split Gap | Physical / Tunnel Metric Gap | Source URL / PRID Gap |
| :--- | :--- | :--- | :--- |
| `TI-MET-PNQ-001` | Unsplit total only (`₹ 2,954.53 Cr`). Civil, E&M, Track, S&T, Land, GST, IDC missing. | `individual_bore_km` & `total_constructed_tunnel_km` = `NULL`. | Exact PRID for 2024-08-16 release pending manual lookup. |
| `TI-MET-THN-002` | Unsplit total only (`₹ 12,200.10 Cr`). Mixes 26 km elevated + 3 km UG. | UG bore km = `NULL`. | Exact PRID for 2024-08-16 release pending manual lookup. |
| `TI-MET-BLR-003` | Unsplit total only (`₹ 15,611.00 Cr`). | Station/viaduct cost split missing. | Exact PRID for 2024-08-16 release pending manual lookup. |
| `TI-MET-BLR-004` | Unsplit total only (`₹ 14,788.101 Cr`). | Elevated vs depot/yard split missing. | Exact PRID verified (`PRID=1712859`). |
| `TI-MET-CHN-005` | Unsplit total only (`₹ 63,246.00 Cr`). Mixes UG + elevated across 3 corridors. | Exact UG vs elevated route km split = `NULL`. | Exact PRID for 2024-10-03 release pending manual lookup. |
| `TI-MET-DEL-006` | Unsplit total only (`₹ 6,230.00 Cr`). | — | Exact PRID for 2024-12-06 release pending manual lookup. |
| `TI-MET-PNQ-007` | Unsplit total only (`₹ 3,626.24 Cr`). | — | Exact PRID for 2025-06-25 release pending manual lookup. |
| `TI-MET-LKO-008` | Unsplit total only (`₹ 5,801.00 Cr`). Mixes 7 UG + 5 elev stations. | Exact UG vs elevated route km split = `NULL`. | Exact PRID for 2025-08-12 release pending manual lookup. |
| `TI-MET-MUM-009` | Unsplit completion cost (`> ₹ 37,270 Cr`). Initial approval `₹ 23,136 Cr`. | `award_year`, `individual_bore_km`, `total_constructed_tunnel_km` = `NULL`. | Exact Oct 2025 dedication PRID pending manual lookup; Rolling Stock inclusion to confirm in MMRCL annual report. |
| `TI-MET-KNP-010` | Unsplit total only (`₹ 11,076.48 Cr`). Mixes UG + elevated. | UG vs elevated route km split = `NULL`. | Exact PRID for 2019-02-28 release pending manual lookup. |
| `TI-MET-AGR-011` | Unsplit total only (`₹ 8,379.62 Cr`). Mixes UG + elevated. | UG vs elevated route km split = `NULL`. | Exact PRID for 2019-02-28 release pending manual lookup. |
| `TI-TUN-JKL-012` | Partial split verified (Civil `₹ 4,899.42 Cr` + Residual Land/R&R/O&M `₹ 1,909.27 Cr`). E&M not itemized. | Parallel egress tunnel exact length = `NULL`. Note `revised_cost_cr` `6,809.69` vs CCEA `6,808.69`. | Exact PRID for 2018-01-03 release pending manual lookup. |
| `TI-TUN-UKD-013` | Partial split verified (Civil `₹ 1,119.69 Cr` + Residual Land/R&R/O&M `₹ 264.09 Cr`). E&M not itemized. | Escape passage exact length = `NULL`. | Exact PRID for 2018-02-20 release pending manual lookup. |
| `TI-TUN-HP-014` | Unsplit completion cost (`₹ 3,200 Cr`). `award_year` = `NULL`. | Geology summary pending BRO/CAG report. | Exact PRID for 2020-10-03 release pending manual lookup. |
| `TI-TUN-ARP-015` | Unsplit total (`₹ 825 Cr`) covers **tunnels + approach roads**. `primary_quantity = 12.04 km` used intentionally; do **not** divide `₹ 825 Cr` by `2.535 km`. | Escape tube exact length excluded from `2.535 km` figure. | Exact PRID for 2024-03-09 release pending manual lookup. |

---

## 3. Excluded Candidate Records (Did Not Ingest)

- **Delhi Metro Phase-IV (Inderlok–Indraprastha 12.377 km + Lajpat Nagar–Saket G-Block 8.385 km, combined ₹8,399 Cr, 2024-03-13):** Held back from batch because the PIB release reports a **combined** cost for two separate corridors with mixed UG/elevated scope. Split only once official DMRC corridor-wise DPR/sanction cost is retrieved.

---

## 4. Human Review Checklist (Before Promoting to `data/infra_costs.db`)

- [ ] Open each PIB release URL and record exact `PRID=...` in `data/sources_delta.csv` and batch JSON.
- [ ] Replace provisional WPI entries with final monthly OEA/DPIIT CSV values from `eaindustry.nic.in`.
- [ ] Confirm official WPI Base `2011-12` → `2022-23` linking factor (or wait for official Jan 2027 index release) before publishing Jan 2027 production benchmarks.
- [ ] Pull DPR/annual-report cost splits (Civil / E&M / Trackwork / S&T / Land / IDC) for priority Metro packages (start with `TI-MET-MUM-009` and `TI-MET-PNQ-001` for UG benchmarks).
- [ ] Confirm whether `TI-MET-MUM-009` `> ₹37,270 Cr` includes rolling stock, depot, and IDC.
- [ ] Confirm `Sela Tunnel` (`TI-TUN-ARP-015`) tunnel-only vs approach-road cost before comparing against pure highway tunnels (`TI-TUN-JKL-012`, `TI-TUN-UKD-013`, `TI-TUN-HP-014`).
- [ ] Only after human sign-off on each row, flip `verified_by_reviewer` to `true`, merge into `data/infra_costs.db`, and regenerate `exports/India_Infra_Cost_Benchmarks_Jan2027.xlsx --mode prod`.
