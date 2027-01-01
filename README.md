# TenderIndex

A local-first, auditable, project-level **India Infrastructure Cost Benchmarking Database & EPC Intelligence Platform** built for tender preparation, preliminary cost estimation, regional comparison, and bid/no-bid analysis.

- **Single Source of Truth:** SQLite database (`data/infra_costs.db`, 4 normalized tables)
- **Primary Deliverable:** Automated 13-sheet Excel workbook (`exports/India_Infra_Cost_Benchmarks_Jan2027.xlsx`) with live, broadly compatible formulas
- **Secondary Deliverable:** Interactive Next.js (App Router) + Tailwind CSS web dashboard backed directly by SQLite via Node 24's built-in `node:sqlite`
- **Base Price Level:** All historical costs normalized to **January 2027** (`2027-01`) using WPI or CPWD cost indices

---

## Architecture & Directory Structure

```text
TenderIndex/
├── SPEC.md                                     # Full technical & data governance specification
├── code.md                                     # UI/UX blueprint design rules
├── data/
│   ├── cost_indices.csv                        # WPI & CPWD index lookup table
│   ├── seed_dummy_data.json                    # 5 synthetic seed projects (is_dummy = 1) for testing
│   └── infra_costs.db                          # SQLite single source of truth
├── backend/
│   ├── schema.sql                              # 4-table SQLite DDL + governance views
│   ├── models.py                               # Pydantic v2 validation schemas
│   ├── ingest.py                               # CSV/JSON -> SQLite ingestion + Jan 2027 normalization
│   └── generate_excel.py                       # 13-sheet openpyxl workbook generator
├── exports/
│   └── India_Infra_Cost_Benchmarks_Jan2027.xlsx
└── web/                                        # Next.js 15 + Tailwind CSS v4 dashboard
    └── src/
        ├── lib/db.ts                           # Read-only node:sqlite loader
        ├── lib/format.ts                       # Formatting & quartile statistics
        └── app/
            ├── api/projects/route.ts           # Live SQLite JSON endpoint
            ├── api/export/route.ts             # Streams the 13-sheet .xlsx workbook
            └── components/                     # KpiStrip, RegionalRangeChart, BidSanityCalc, Dossier Drawer
```

---

## Data Governance & Normalization

### 4 Normalized SQLite Tables (`backend/schema.sql`)
1. `sources` — document title, issuing agency, URL, page/table reference, and reliability grade (`A`–`D`).
2. `cost_indices` — composite PK (`index_type`, `year_month`), index value, and source reference (`WPI` or `CPWD`).
3. `projects` — all 18 required project-level fields, companion quantities (`route_km`, `individual_bore_km`, `total_constructed_tunnel_km`, `installed_capacity_mw`, `capacity_mld`, `pumping_head_m`), scope flags (`includes_land_acquisition`, `includes_utility_shifting`, `includes_taxes_gst`, `includes_idc`, `scope_type`), and normalization outputs.
4. `component_breakdowns` — component-level original and normalized costs, unit rates, and quantities linked via FK to `projects`.

### Cost Normalization Rules
- **Base Cost Priority:** `actual_completion_cost_cr` → `awarded_value_cr` → `original_est_cost_cr`.
- **Jan 2027 Formula:** `normalized_jan2027_cost_cr = base_cost_cr * (jan2027_index_value / original_index_value)`.
- **Benchmark Unit Rate:** `unit_cost_jan2027 = normalized_jan2027_cost_cr / primary_quantity`.
- **Validation (`backend/models.py`):** Rejects records missing `price_level_date` (`YYYY-MM`), `scope_type`, `reliability_grade`, `primary_quantity <= 0`, or `pumping_head_m` on Pumping Stations, and verifies component-sum reconciliation.

### Reliability Grades
- **A:** Official DPR, BOQ, LoA, or audited completion data
- **B:** Official agency reports and presentations
- **C:** Credible secondary publications
- **D:** Unverified estimates — retained in the Master Register (highlighted in amber) and **excluded from all benchmark statistics**

Two SQL views enforce statistical governance:
- `v_benchmark_projects` — production mode (`reliability_grade IN ('A','B','C') AND verified_by_reviewer = 1 AND is_dummy = 0`).
- `v_qa_benchmark_projects` — QA/formula-testing mode (includes verified dummy records).

---

## Automated 13-Sheet Excel Workbook

Generated via `backend/generate_excel.py` with dark-navy headers, freeze panes, auto-filters, Indian currency formatting (`₹ #,##0.00`), and amber highlighting for Grade D or unverified rows.

1. `Master Project Register`
2. `Metro Rail Projects`
3. `Hydropower Projects`
4. `Pumped Storage Projects`
5. `Pumping Stations`
6. `Water and Sewerage Projects`
7. `Tunnelling and Underground`
8. `Bridges and Viaducts`
9. `Component-Wise Breakdown`
10. `Regional Benchmark Comparison`
11. `Jan 2027 Cost Normalisation`
12. `Source Register & References`
13. `Methodology & Assumptions`

**Formula Compatibility:** Uses `INDEX/MATCH` (with `IndexType|YYYY-MM` helper keys) instead of `XLOOKUP`, and `COUNTIFS`, `AVERAGEIFS`, `MIN`, `MAX`, `MEDIAN`, and `PERCENTILE` over contiguous eligible feed tables instead of CSE array formulas or `MINIFS`/`MAXIFS`, ensuring zero `#NAME?` errors across Excel 2010–365 and LibreOffice Calc.

---

## Web Dashboard (`web/`)

Designed in a light-mode **Architectural Drafting Sheet / Financial Terminal** aesthetic (`#F8F9FA` background, `#FFFFFF` surfaces, `1px solid #E2E8F0` borders, `#1D4ED8` Blueprint Cobalt accent, `#D97706` Amber highlight, `Inter` + `JetBrains Mono` with `tabular-nums`).

- **Two-tier sticky header:** Sector tabs, Region dropdown, `Original Reported` / `Normalized Jan 2027` live toggle, `Download Excel`, and a `Filters & Mode` popover (`QA`/`PROD`, `Verified A/B Sources Only`, scope compatibility pills, `Exclude Land/IDC`, `Print`).
- **Category-specific KPI strip:** No blended cross-category average under `All Sectors`; unit-consistent `n`, `Min`, `Median`, `P25–P75` (middle 50% range), and `Max` per active sector.
- **Project Benchmark Register:** Click any row to open the right-side **Project Dossier Drawer** with all 18 fields, companion metrics, stacked component breakdown, geology, inclusions/exclusions, and clickable source citation.
- **Regional Range Comparison chart:** Blueprint SVG showing Min–Max whiskers, P25–P75 band, Median tick, hoverable project dots, and `n=X` per region. Empty `n=0` regions are hidden by default with a toggle to show them.
- **Bid Sanity Check Calculator:** Collapsible calculator plotting a candidate tender rate against the active benchmark range.

---

## Quick Start

### Prerequisites
- **Python 3.11+** with `pydantic`, `openpyxl` (and `pandas` optional)
- **Node.js 24+** (uses built-in `node:sqlite`)

### 1. Ingest Data into SQLite
```bash
python backend/ingest.py --reset
```

### 2. Generate the 13-Sheet Excel Workbook
```bash
# QA mode (includes verified dummy records for formula testing)
python backend/generate_excel.py --mode qa

# Production mode (excludes dummy, unverified, and Grade D records)
python backend/generate_excel.py --mode prod
```

### 3. Run the Web Dashboard Locally
```bash
cd web
npm install
npm run dev
```
Open `http://localhost:3000`.

To verify TypeScript types and build for production:
```bash
cd web
npm run typecheck
npm run build
```

---

## Current Data Status

`data/cost_indices.csv` currently holds **placeholder** WPI/CPWD test series and `data/seed_dummy_data.json` holds **5 synthetic test projects** (`is_dummy = 1`) for formula and UI verification. Before using benchmarks for live bids, replace `data/cost_indices.csv` with official OEA/DPIIT WPI and CPWD BCI values, ingest verified real project records, set `verified_by_reviewer = 1` after review, and switch both Excel generation (`--mode prod`) and the dashboard (`PROD`) to production mode.
