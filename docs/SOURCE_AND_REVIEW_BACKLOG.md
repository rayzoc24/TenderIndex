# TenderIndex — Source & Review Backlog

Generated from `data/sources_delta*.csv` and `web/src/generated/review_queue.json` (zero fabricated PRIDs, URLs, or cost splits).

## 1. PIB Exact `PRID=...` URL Backfill Backlog

`SRC-PIB-MET-004` (`Bangalore Metro Phase 2A & 2B`) already has a verified direct link: `https://pib.gov.in/PressReleasePage.aspx?PRID=1712859`.

The following Grade `B` sources currently link to `https://pib.gov.in` (or agency root) and need their exact `PRID=...` / official PDF URL backfilled to move toward Grade `A`/`B+`:

| Source ID | Batch | Release / Reference Date | Current Ref Note |
| --- | --- | --- | --- |
| `SRC-PIB-MET-001` | B1 | `2024-08-16` | Pune Metro Ph-1 ext. (Swargate–Katraj, ₹2,954.53 Cr) — exact PRID pending |
| `SRC-PIB-MET-002` | B1 | `2024-08-16` | Thane Integral Ring Metro (29 km, ₹12,200.10 Cr) — exact PRID pending |
| `SRC-PIB-MET-003` | B1 | `2024-08-16` | Bangalore Metro Ph-3 (44.65 km, ₹15,611 Cr) — exact PRID pending |
| `SRC-PIB-MET-005` | B1 | `2024-10-03` | Chennai Metro Ph-II (118.9 km, ₹63,246 Cr) — exact PRID pending |
| `SRC-PIB-MET-006` | B1 | `2024-12-06` | Delhi Metro Ph-IV Rithala–Narela–Nathupur (26.463 km, ₹6,230 Cr) — exact PRID pending |
| `SRC-PIB-MET-007` | B1 | `2025-06-25` | Pune Metro Ph-2 (2A/2B, 12.75 km, ₹3,626.24 Cr) — exact PRID pending |
| `SRC-PIB-MET-008` | B1 | `2025-08-12` | Lucknow Metro Ph-1B (11.165 km, ₹5,801 Cr) — exact PRID pending |
| `SRC-PIB-MET-009` | B1 | `2025-10` | Mumbai Metro Line-3 dedication (>₹37,270 Cr) — exact PRID pending |
| `SRC-PIB-MET-010` | B1 | `2019-02-28` | Kanpur Metro (32.385 km, ₹11,076.48 Cr) — exact PRID pending |
| `SRC-PIB-MET-011` | B1 | `2019-02-28` | Agra Metro (29.40 km, ₹8,379.62 Cr) — exact PRID pending |
| `SRC-PIB-TUN-012` | B1 | `2018-01-03` | Zojila Tunnel (TPC ₹6,808.69 Cr) — exact PRID pending |
| `SRC-PIB-TUN-013` | B1 | `2018-02-20` | Silkyara Bend–Barkot Tunnel (TPC ₹1,383.78 Cr) — exact PRID pending |
| `SRC-PIB-TUN-014` | B1 | `2020-10-03` | Atal Tunnel Rohtang (₹3,200 Cr completion) — exact PRID pending |
| `SRC-PIB-TUN-015` | B1 | `2024-03-09` | Sela Tunnel (₹825 Cr) — exact PRID pending |
| `SRC-MHA-WTR-101` | B2 | `2017-08-04` | Surya Regional Water Supply (403 MLD) — MMRDA PDF ref pending |
| `SRC-PIB-HYD-109` | B2 | `2018-05` | Pakal Dul HEP (1,000 MW, ₹8,112.12 Cr) — exact PRID pending |
| `SRC-PIB-HYD-110` | B2 | `2018-07` | Teesta-VI HEP (500 MW, ₹5,748.04 Cr) — exact PRID pending |
| `SRC-PIB-HYD-111` | B2 | `2019-03-07` | Kiru HEP (624 MW, ₹4,287.59 Cr) — exact PRID pending |
| `SRC-PIB-HYD-112` | B2 | `2020-11` | Luhri Stage-I HEP (210 MW, ₹1,810.56 Cr) — exact PRID pending |
| `SRC-PIB-HYD-113` | B2 | `2021-02-11` | Ratle HEP (850 MW, ₹5,281.94 Cr) — exact PRID pending |
| `SRC-PIB-HYD-114` | B2 | `2022-04-27` | Kwar HEP (540 MW, ₹4,526.12 Cr) — exact PRID pending |
| `SRC-PIB-HYD-115` | B2 | `2023-01-04` | Sunni Dam HEP (382 MW, ₹2,614.51 Cr) — exact PRID pending |
| `SRC-PIB-PSP-201` | B3 | `2023-06` | Upper Sileru PSP (1,350 MW) — exact PRID / GoAP GO# pending |
| `SRC-PIB-PSP-202` | B3 | `2024-09` | Bhivpuri PSP (1,000 MW) — exact PRID & HCC-TPL breakup PDF pending |
| `SRC-PIB-PSP-203` | B3 | `2024-09` | Bhavali PSP (1,500 MW) — exact PRID & MoEFCC filing ref pending |
| `SRC-PIB-PSP-204` | B3 | `2024-08` | Sharavathy PSP (2,000 MW) — exact PRID & KPCL LoA PDF pending |
| `SRC-PIB-PSP-205` | B3 | `2024-08` | Upper Indravati PSP (600 MW) — exact PRID & OHPC EPC breakup pending |
| `SRC-PIB-PSP-206` | B3 | `2024-12-19` | MP-30 Gandhi Sagar PSP (1,920 MW) — exact PRID pending |

---

## 2. Priority Component-Split Backfill (Civil / E&M / Track / S&T / IDC / O&M)

Per zero-fabrication policy, unsplit headline totals currently sit in a single reconciliation line (`component_category = "Other"`). Priority packages to split from official DPRs/LoAs:

- **Metro Rail (priority):** `TI-MET-DEL-006` (Delhi Ph-IV Rithala–Narela), `TI-MET-CHN-005` (Chennai Ph-II), `TI-MET-BOM-009` (Mumbai Line-3 Aqua), `TI-MET-BLR-003` (Bangalore Ph-3), `TI-MET-THN-002` (Thane Ring Metro) — target split: Civil, E&M, Trackwork, S&T, Rolling Stock (if included), Land, Taxes/GST, IDC.
- **Hydropower / PSP (priority):** `TI-PSP-MH-002` (Bhivpuri — Civil+HM ₹2,470 Cr package vs total ₹5,666 Cr), `TI-PSP-OR-005` (Upper Indravati — EPC ₹3,372.88 Cr excl. GST vs TPC ₹4,708.64 Cr), `TI-PSP-AP-001` (Upper Sileru), `TI-HYD-JK-109`..`115` — target split: Civil, HM, E&M, Transmission/Enabling, GST, IDC.
- **Tunnelling (already partially split vs TPC where PIB disclosed Civil):** `TI-TUN-JK-012` (Zojila) & `TI-TUN-UK-013` (Silkyara) — confirm Taxes/GST and approach-road packages.

---

## 3. Staged `NEEDS_REVIEW` Records (9 Rows — Not in Production)

All 9 rows remain in `data/infra_costs_staging.db` (and surfaced on hidden `/admin/review`). Do **not** promote to `data/infra_costs.db` without resolving the listed blocker:

| Project ID | Name | Grade | Base / Norm (₹ Cr) | Unit Rate (Norm) | Review Blocker |
| --- | --- | :---: | ---: | ---: | --- |
| `TI-PSP-AP-007` | Chitravathi PSP (500 MW) | `C` | 1,511.10 / 1,623.90 | 3.25 ₹ Cr/MW | IDC excluded; confirm exact DPR price-level month & Civil vs E&M split from primary PDF. |
| `TI-PMP-BOM-008` | BMC Bhandup 2,000 MLD Clear Water Pumping Station (**24.0 mwc TDH**) | `C` | 940.00 / 1,013.43 | 0.51 ₹ Cr/MLD | Secondary mirror (`MGC/F/7618 dtd. 01.09.2025`). Confirm final Dec 2025 MCGM LoA (`₹940 Cr` est. vs `₹1,844.81 Cr` evaluation spread) and primary TDH PDF. |
| `TI-WTR-BOM-002` | BMC MSDP-II Worli STP (500 MLD) | `C` | 5,811.70 / 6,261.64 | 12.52 ₹ Cr/MLD | Multi-year O&M bundled inside headline DBO bid; replace GovernanceNow with MCGM Standing Committee resolution / LoA. |
| `TI-WTR-BOM-003` | BMC MSDP-II Dharavi STP (418 MLD) | `C` | 4,636.00 / 4,994.92 | 11.95 ₹ Cr/MLD | Same as above — verify Capex vs O&M split & GST. |
| `TI-WTR-BOM-004` | BMC MSDP-II Bandra STP (360 MLD) | `C` | 4,293.34 / 4,625.73 | 12.85 ₹ Cr/MLD | Same as above — verify Capex vs O&M split & GST. |
| `TI-WTR-BOM-005` | BMC MSDP-II Ghatkopar STP (337 MLD) | `C` | 2,551.00 / 2,748.50 | 8.16 ₹ Cr/MLD | Same as above — verify Capex vs O&M split & GST. |
| `TI-WTR-BOM-006` | BMC MSDP-II Bhandup STP (215 MLD) | `C` | 1,170.00 / 1,260.58 | 5.86 ₹ Cr/MLD | Same as above — verify Capex vs O&M split & GST. |
| `TI-WTR-BOM-007` | BMC MSDP-II Versova STP (180 MLD) | `C` | 1,603.81 / 1,727.98 | 9.60 ₹ Cr/MLD | Same as above — verify Capex vs O&M split & GST. |
| `TI-WTR-BOM-008` | BMC Bhandup Complex WTP (2,000 MLD DBO) | `C` | 4,123.88 / 4,548.80 | 2.27 ₹ Cr/MLD | Secondary report (`₹1,880.44 Cr` 15-yr O&M inside `₹4,123.88 Cr`). Verify Welspun BSE/NSE filing or BMC LoA. Separate contract from pumping station `TI-PMP-BOM-008`. |
