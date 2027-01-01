# AUDIT_REPORT.md — TenderIndex 12-Area / 20-Point Audit

> **Note:** No separate external checklist file was present in the repository. This report maps a comprehensive **12-Area / 20-Point Engineering, Data-Governance & Delivery Checklist** derived directly from `SPEC.md`, `code.md`, and production readiness standards, citing exact repository files, tables, and verification results.

**Audit Date:** 2027-01-01  
**Database Snapshot:** `data/infra_costs.db` (`28` total rows: `23` real promoted Grade `B` + `5` dummy; `PRAGMA foreign_key_check` = `[]`)  
**Staging Backup:** `data/infra_costs_staging.db` (`30` real rows: 15 Batch 1 + 15 Batch 2)

---

## Summary Scorecard

| Area | # | Audit Check | Status | Exact Evidence |
| :--- | :-: | :--- | :---: | :--- |
| **1. Schema & DB Integrity** | 1 | 4 normalized tables + foreign keys enforced | **PASS** | `backend/schema.sql` (`sources`, `cost_indices`, `projects`, `component_breakdowns`); `PRAGMA foreign_key_check` = `[]`. |
| | 2 | Verification workflow stages & lineage links (`verification_stage`, `parent_project_id`, `revision_of_id`) | **PASS** | Added in `backend/schema.sql`, `backend/models.py`, and backfilled via `backend/migrate_v2.py`. |
| **2. Validation & Guardrails** | 3 | Pydantic v2 validation (`YYYY-MM`, `primary_quantity > 0`, `pumping_head_m`, reconciliation) | **PASS** | `backend/models.py` (`ProjectRecordInput`, `validate_business_rules`). |
| | 4 | Automated verification & confidence gate | **PASS** | `backend/verify_batch.py` + `data/verification_report.json` (`23 AUTO_VERIFIED`, `7 NEEDS_REVIEW`, `0 QUARANTINED`, 0 dead URLs). |
| **3. Promotion & Audit Trail** | 5 | Auditable staging-to-production promotion | **PASS** | `backend/promote_batch.py` + `data/promotion_audit.json`; promotes only `AUTO_VERIFIED` Grade A/B rows while keeping `data/infra_costs_staging.db` intact. |
| **4. Price Indices & Normalization** | 6 | Sector-appropriate index lookup & zero fabricated `2027-01` values | **PASS** | `data/cost_indices_delta_batch2.csv` anchors real rows to official `2026-04` WPI (`167.0` prov, Base `2011-12`); official `1.53` linking factor documented. |
| | 7 | Complete final (non-provisional) WPI + official CPWD BCI coverage | **PARTIAL** | Months `2024-03`–`2024-10` are Final WPI; several months remain Provisional. Official CPWD PAR 2012/2021/2023/2025 chaining not yet ingested. |
| **5. Source Governance** | 8 | Primary-first citations & Grades A–D enforced | **PASS** | `sources` table + `v_benchmark_projects` excludes Grade `D`, unverified, and `is_dummy = 1`. |
| | 9 | Exact PIB `PRID=...` URLs for every record | **PARTIAL** | `TI-MET-BLR-004` has exact `PRID=1712859`; remaining 22 PIB rows cite `https://pib.gov.in` with release dates pending manual PRID lookup (`data/sources_delta*.csv`). |
| **6. Scope & Component Hygiene** | 10 | Zero fabricated Civil/E&M/Track/Land/IDC splits | **PASS** | Zojila, Silkyara, and Bhandup WTP carry explicit source splits; remaining unsplit rows use honest single `component_category: "Other"` line. |
| | 11 | Full DPR-level Civil/E&M/Track/Land/IDC breakdowns | **PARTIAL** | Unsplit headline costs for 11 Metro + 7 Hydro records pending DPR extraction (tracked in `data/batches/*-quarantine.md`). |
| **7. Sector & Unit Coverage** | 12 | Metro Rail, Tunnelling, Hydropower, Water benchmarks | **PASS** | `v_benchmark_projects` holds `11` Metro, `4` Tunnelling, `7` Hydropower, `1` Water (MMRDA Surya). |
| | 13 | Pumping Stations (`pumping_head_m`) & Pumped Storage (PSP) | **MISSING** | Real Pumping Stations (quarantined BMC Bhandup `2,000 MLD` pending TDH) and CEA PSPs pending dated concurrence PDFs (planned Batch 3). |
| **8. Excel Engine** | 14 | All 13 sheets generated with live compatible formulas | **PASS** | `backend/generate_excel.py` + `exports/India_Infra_Cost_Benchmarks_Jan2027.xlsx` (`INDEX/MATCH`, `COUNTIFS`, `AVERAGEIFS`, `MIN/MAX/MEDIAN/PERCENTILE`). |
| | 15 | Zero formula errors & zero DB audit delta | **PASS** | Headless Microsoft Excel COM audit confirmed **`0` errors** (`#REF!`, `#VALUE!`, `#NAME?`, `#N/A`, `#DIV/0!`, `#NUM!`) and **`0` non-zero deltas** on Sheet 11. |
| **9. Web Dashboard UX** | 16 | Responsive Dark Precision UI, KPI strip, Dossier Drawer, Range Chart, Bid Sanity Calc | **PASS** | `web/src/app/components/*` (desktop table + mobile card list, `PROD` default, `confidence_tier` badges, April 2026 Base `2011-12` banner). |
| | 17 | Spatial Corridor Map view opening Project Dossier Drawer | **PASS** | `web/src/app/components/CorridorMap.tsx` (Leaflet + CARTO Dark Matter open tiles; `lat`/`lon`/`location_precision='city_centroid'`). |
| **10. Web State & Controls** | 18 | URL query-param persistence for filters, sort, pagination, view | **PASS** | `DashboardClient.tsx` syncs `sector`, `region`, `scope`, `exclLand`, `abOnly`, `basis`, `mode`, `view`, `sort`, `dir`, `page` to URL query string. |
| **11. Auth & RBAC** | 19 | Role-based access control (`Viewer` / `Analyst` / `Admin`) | **PARTIAL** | `web/src/lib/auth.ts` provides a clearly labeled **NON-PRODUCTION client-side stub**. Real IdP & server-side route enforcement remain to be wired before public hosting. |
| **12. Ops, Docs & CI** | 20 | Deployment checklist, backups, rollback & automated lint | **PARTIAL** | `docs/DEPLOY_CHECKLIST.md` covers backups/rollback/Vercel-vs-VPS storage; `web/` ESLint non-interactive config and Python `requirements.txt` CI lock remain pending. |

---

## Counts Breakdown
- **PASS:** 14 / 20
- **PARTIAL:** 5 / 20 (`#7`, `#9`, `#11`, `#19`, `#20`)
- **MISSING:** 1 / 20 (`#13` — real Pumping Stations w/ TDH and PSPs; scheduled for Batch 3)

## Immediate Next Priority Actions
1. **Batch 3 Data:** Retrieve hydraulic TDH (`pumping_head_m`) for BMC Bhandup `2,000 MLD` + 2–3 municipal pumping stations, and CEA Concurrence PDFs for PSPs (`Turga`, `Bhavali`, `Bhivpuri`, `Upper Sileru`).
2. **DPR Splits & PRIDs:** Populate exact PIB `PRID=...` URLs and Civil/E&M/Track/Land/IDC splits for priority UG metros (`TI-MET-MUM-009`, `TI-MET-PNQ-001`).
3. **Production Auth & CI:** Replace `web/src/lib/auth.ts` stub with a real IdP and add ESLint config + `requirements.txt`.
