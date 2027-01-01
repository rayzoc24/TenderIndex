# SPEC.md — India Infrastructure Cost Benchmarking Database & EPC Intelligence Platform

## 1. Objective & Operating Persona

Act as a senior infrastructure cost consultant, EPC estimation specialist, and infrastructure market intelligence analyst focused on the Indian construction sector.

Build a local-first, auditable, project-level **India-wide Infrastructure Cost Benchmarking Database** to support:

* Detailed estimation and tender preparation
* Preliminary project cost estimation
* Competitor and market intelligence
* Bid/no-bid decisions
* Management-level cost comparisons
* Strategic business planning and consultancy delivery

**Core Principles:**

* Single source of truth: SQLite (`data/infra_costs.db`).
* Primary deliverable: Automated 13-sheet Excel workbook (`exports/India_Infra_Cost_Benchmarks_Jan2027.xlsx`) built via Python (`openpyxl`) with live Excel formulas.
* Secondary deliverable: Interactive Next.js + Tailwind web dashboard with zero-lock-in local/open-source tooling.
* Base price level: All historical costs normalized to **January 2027** using WPI or CPWD cost indices.

---

## 2. Tech Stack & Repository Structure

* **Backend / Data Engine:** Python 3.11+, `sqlite3`, Pydantic v2, `openpyxl`, `pandas`
* **Frontend:** Next.js (App Router), Tailwind CSS, Recharts (or equivalent range/dumbbell chart), Lucide icons
* **Zero Lock-in:** Runs locally without paid SaaS APIs; suitable for GitHub and free Vercel deployment for the web layer.

```text
infra-cost-benchmark/
├── README.md
├── SPEC.md
├── data/
│   ├── infra_costs.db                  # SQLite single source of truth
│   ├── cost_indices.csv                # WPI & CPWD index lookup table
│   └── seed_dummy_data.json            # Exactly 5 dummy projects (is_dummy = 1) for testing
├── backend/
│   ├── schema.sql                      # SQLite DDL (4 normalized tables)
│   ├── models.py                       # Pydantic v2 validation schemas
│   ├── ingest.py                       # JSON/CSV -> SQLite + Jan 2027 normalization
│   └── generate_excel.py               # Builds the 13-sheet workbook with live formulas
├── web/                                # Next.js + Tailwind dashboard
└── exports/
    └── India_Infra_Cost_Benchmarks_Jan2027.xlsx
```

### GitHub Metadata Defaults

* **Short Description:** Project-level Indian infrastructure cost benchmarking database and EPC estimation tool. Normalizes historical metro, tunnelling, hydro, and water project costs to Jan 2027 (WPI/CPWD) with an automated 13-sheet Excel generator and Next.js dashboard.
* **Topics:** `infrastructure`, `civil-engineering`, `cost-estimation`, `epc`, `india`, `benchmarking`, `python`, `sqlite`, `openpyxl`, `nextjs`, `tailwindcss`

---

## 3. Required Infrastructure Categories & Benchmark Units

### Categories

* **A. Metro Rail Infrastructure:** Underground metro tunnelling (TBM, NATM, cut-and-cover), elevated metro viaducts, underground/elevated stations, TBM launching/retrieval shafts, depots and associated infrastructure.
* **B. Hydropower:** Conventional hydroelectric plants, pumped storage hydropower (PSP), underground powerhouse complexes, head race & tail race tunnels, dams, reservoirs, civil works.
* **C. Water Infrastructure:** Raw/treated water pumping stations, sewerage pumping stations, WTPs, STPs, water transmission pipelines, sewerage networks & rehabilitation.
* **D. Tunnelling & Underground Infrastructure:** TBM tunnelling, microtunnelling & pipe jacking, HDD, sewer tunnels, deep shafts, underground utility corridors.
* **E. Other Infrastructure:** Elevated viaducts, railway and road bridges, major civil infrastructure packages.

### Benchmark Units & Mandatory Companion Metrics

| Infrastructure / Metric | Benchmark Unit | Mandatory Companion / Distinction Rule |
| :--- | :--- | :--- |
| Underground metro tunnelling | `₹ crore/route km` | Always distinguish route km, individual bore km, and total constructed tunnel km |
| Elevated metro viaduct | `₹ crore/route km` | Record `route_km` explicitly |
| Metro stations | `₹ crore/station` | Note underground vs. elevated |
| Hydropower plants | `₹ crore/MW` | Record `installed_capacity_mw` |
| Pumped storage projects | `₹ crore/MW` | Record storage/head notes where available |
| Pumping stations | `₹ crore/MLD` | **Mandatory companion field:** `pumping_head_m` (and kW if available) |
| Water pipelines | `₹ crore/km` | Record diameter, pipe material, terrain |
| Sewerage tunnels | `₹ crore/km` | Distinguish bore vs. route km |
| Microtunnelling | `₹ crore/km` | Record pipe ID/OD and jacking length |
| HDD | `₹ crore/km` | Record bore diameter and crossing type |
| Deep shafts | `₹ crore/shaft` | Record depth (m) and diameter/method |
| Bridges | `₹ crore/bridge` or `₹ crore/km` | Record span/length and rail/road/metro type |

---

## 4. Geographic Benchmarking

Classify all projects into six regions:

* `North`, `West`, `South`, `East`, `Central`, `North-East`

Capture state and city-level data and document regional variance drivers:

* Labour and material costs
* Geological conditions
* Urban congestion
* Transportation and logistics
* Land acquisition
* Terrain and accessibility
* Construction technology

---

## 5. Individual Project-Level Data Requirements (All 18 Fields)

Do not rely solely on sector averages or generic estimates. Every project record must capture:

 1. Project name
 2. State, city, and geographical region
 3. Client and executing agency
 4. Project description and scope
 5. Project award year and completion year
 6. Project stage (`DPR`, `Tender`, `Awarded`, `Under Construction`, `Completed`)
 7. Original estimated project cost
 8. Awarded contract value
 9. Revised project cost (if applicable)
10. Actual completion cost (where available)
11. Physical quantities and dimensions (including route km vs. bore km vs. total constructed km)
12. Installed capacity / MLD / head (where applicable)
13. Component-wise cost breakdown
14. Unit rates and corresponding quantities
15. Construction methodology and technology
16. Geological, geographical, and site conditions
17. Scope inclusions and exclusions
18. Source document, URL, and page/table reference

---

## 6. SQLite Database Schema (`backend/schema.sql`)

Implement 4 normalized tables:

1. `projects`: Primary key `project_id`, all 18 required fields, cost columns (`original_est_cost_cr`, `awarded_value_cr`, `revised_cost_cr`, `actual_completion_cost_cr`), `price_level_date` (`YYYY-MM`), `index_type`, `original_index_value`, `jan2027_index_value`, `normalized_jan2027_cost_cr`, physical/companion quantity columns (`primary_quantity`, `route_km`, `individual_bore_km`, `total_constructed_tunnel_km`, `installed_capacity_mw`, `capacity_mld`, `pumping_head_m`), scope flags (`includes_land_acquisition`, `includes_utility_shifting`, `includes_taxes_gst`, `includes_idc`), `scope_type`, `reliability_grade`, `verified_by_reviewer` (boolean), `is_dummy` (boolean), `source_id`.
2. `component_breakdowns`: `component_id`, `project_id` (FK), `component_name`, `component_cost_cr`, `unit_rate`, `unit_measure`, `quantity`.
3. `cost_indices`: Composite PK (`index_type`, `year_month`), `index_value`, `source_ref`.
4. `sources`: `source_id` (PK), `document_title`, `issuing_agency`, `source_url`, `page_table_ref`, `reliability_grade`.

---

## 7. Sources, Reliability Grading & Data Governance

Prioritize primary official sources: MoHUA, CEA, CWC, state departments, metro corporations (DMRC, MMRDA, Maha Metro, BMRCL, CMRL, etc.), government tender portals, official DPRs, BOQs, LoAs, annual/completion reports, CAG audit reports, and sanction orders. Use secondary industry publications only when primary data is unavailable.

Reliability grades:

* **A:** Official DPR, BOQ, award, or audited completion data
* **B:** Official agency reports and presentations
* **C:** Credible secondary publications
* **D:** Unverified estimates — **always store in Master Register, never include in benchmark statistics**

Additional rules:

* Never fabricate project names, costs, quantities, or unit rates.
* Never present indicative estimates as actual awarded prices.
* Flag incomplete or unverified records.
* Do not derive a component unit rate from total project cost unless scope and quantity are established.

---

## 8. Scope & Cost Normalization Rules (`backend/ingest.py`)

### Scope Separation

Explicitly tag and never silently average mismatched scopes across:

* Civil construction
* Electrical and mechanical (E&M) works
* Trackwork
* Signalling and telecommunications
* Land acquisition
* Utility shifting
* Taxes / GST
* Interest during construction (IDC)
* General charges and contingencies

### Cost Normalization to January 2027

* Select base cost in order: `actual_completion_cost_cr` -> `awarded_value_cr` -> `original_est_cost_cr` (preserving stage metadata).
* Apply index escalation using sector-appropriate indices (no blanket flat inflation percentage):
  * **WPI (All / Weighted):** TBM tunnels, viaducts, pipelines, hydropower civil/heavy works.
  * **CPWD Cost Index:** Metro stations, depots, pumping station buildings/civil works.
* Formula: `normalized_jan2027_cost_cr = base_cost_cr * (jan2027_index_value / original_index_value)`
* Benchmark unit rate: `unit_cost_jan2027 = normalized_jan2027_cost_cr / primary_quantity`

### Pydantic Validation (`backend/models.py`)

Reject or quarantine records missing `price_level_date`, `scope_type`, `reliability_grade`, or `primary_quantity <= 0`.

### Statistical Exclusion Rule

Compute analytical outputs (**Min, Max, Average, Median, 25th/75th Percentile, Regional Average, State-wise Comparison, 3-Year Trend, Historical vs. Jan 2027, Sample Size `n`**) **only** over comparable records where `reliability_grade IN ('A','B','C')` AND `verified_by_reviewer = 1` AND `is_dummy = 0` (unless explicitly viewing a QA/Test mode).

---

## 9. Automated 13-Sheet Excel Workbook (`backend/generate_excel.py`)

Generate `exports/India_Infra_Cost_Benchmarks_Jan2027.xlsx` with these exact tabs, filters, pivot-ready structure, and live formulas:

 1. `Master Project Register`
 2. `Metro Rail Projects`
 3. `Hydropower Projects`
 4. `Pumped Storage Projects`
 5. `Pumping Stations`
 6. `Water and Sewerage Projects`
 7. `Tunnelling and Underground`
 8. `Bridges and Viaducts`
 9. `Component-Wise Breakdown`
10. `Regional Benchmark Comparison` (`MINIFS`, `MAXIFS`, `AVERAGEIFS`, `MEDIAN`, `PERCENTILE.INC`, `COUNTIFS`)
11. `Jan 2027 Cost Normalisation` (Index lookup + live `XLOOKUP` formulas)
12. `Source Register & References`
13. `Methodology & Assumptions`

Styling: Dark-navy bold headers with white text, auto-fitted column widths, freeze panes, auto-filters, Indian currency formatting (`₹ #,##0.00`), and subtle amber highlighting for Grade D or unverified rows.

---

## 10. Web Dashboard Specification & Anti-AI Design Rules (`web/`)

Build a Next.js (App Router) + Tailwind CSS dashboard backed by SQLite API routes.

### Aesthetic ("Architectural Drafting Sheet meets Financial Terminal")

* **Background:** `#F8F9FA` | **Surface:** `#FFFFFF` | **Borders:** `1px solid #E2E8F0`
* **Primary Accent:** Blueprint Cobalt `#1D4ED8` | **Highlight/Warning:** Construction Amber `#D97706`
* **Text:** Primary `#0F172A`, Secondary `#475569`
* **Typography:** Clean sans UI + monospace (`JetBrains Mono` / `tabular-nums`) for all numbers, IDs, costs, and indices.
* **Strict Bans:** No purple/cyan gradients, no glassmorphism, no heavy drop shadows (`shadow-lg`/`shadow-xl`), no marketing hero banners, no decorative stock icons.

### Required Interactive Features

1. **Sticky Filter & Scope Bar:** Sector tabs, Region/State filters, scope-compatibility pills (`Civil Only`, `Civil + E&M`, `Full Turnkey`, `Exclude Land/IDC`), and `Verified A/B Only` toggle.
2. **Live Escalation Scrubber:** Switch between Original Cost and Normalized Jan 2027 Cost (plus custom escalation/index preview) with live table recalculation.
3. **Project Dossier Drawer:** Slide-over panel on row click showing all 18 fields, geology, scope notes, stacked component breakdown, and clickable source citation.
4. **Range / Dumbbell Comparison Chart:** Shows Min, Median, Max, 25th–75th percentile band, project hover points, and sample size (`n=X`).
5. **Bid Sanity Check Mini-Calculator:** Collapsible panel to plot a candidate quote/rate against verified regional benchmarks.
6. **One-Click Exports:** Download the 13-sheet `.xlsx` workbook or print a clean client snapshot.

---

## 11. Antigravity Pro Trial Execution & Guardrails

* **Do NOT** spend Pro trial credits browsing the web for DPRs or inventing real project data.
* **Do NOT** use `auto` shell mode until `schema.sql` and `ingest.py` are verified (`accept-edits` / `default` recommended).
* **Build Sequence:**
  1. `backend/schema.sql` + `backend/models.py` + `data/cost_indices.csv` + `data/seed_dummy_data.json` (5 dummy records) + `backend/ingest.py`
  2. `backend/generate_excel.py` (verify zero `#REF!`, `#VALUE!`, `#NAME?`, or `#N/A` formula errors)
  3. `web/` Next.js dashboard + GitHub/README polish
* **Recommended Model/Mode:** Gemini Helium (`High` thinking, **Planning** mode) for schema, normalization, and `openpyxl` formulas; `Medium`/`Fast` for UI polish.
* **Post-Trial Data Phase:** Populate real projects vertically (Metro & Tunnelling first) outside Antigravity, then flip `verified_by_reviewer = 1` only after human/domain sign-off.