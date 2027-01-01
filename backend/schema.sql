-- TenderIndex: India Infrastructure Cost Benchmarking Database Schema
-- Conforms to SPEC.md Sections 5, 6, 7, and 8
-- Single Source of Truth: data/infra_costs.db (4 normalized tables)
-- Base Price Level Target: January 2027 (2027-01)

PRAGMA foreign_keys = ON;

-- 1. Sources Register
CREATE TABLE IF NOT EXISTS sources (
    source_id          TEXT PRIMARY KEY,
    document_title     TEXT NOT NULL,
    issuing_agency     TEXT NOT NULL,
    source_url         TEXT,
    page_table_ref     TEXT,
    reliability_grade  TEXT NOT NULL CHECK (reliability_grade IN ('A', 'B', 'C', 'D'))
);

-- 2. Cost Indices Lookup Table (WPI & CPWD)
CREATE TABLE IF NOT EXISTS cost_indices (
    index_type         TEXT NOT NULL CHECK (index_type IN ('WPI', 'CPWD')),
    year_month         TEXT NOT NULL CHECK (year_month GLOB '[0-9][0-9][0-9][0-9]-[0-1][0-9]'),
    index_value        REAL NOT NULL CHECK (index_value > 0),
    source_ref         TEXT NOT NULL,
    PRIMARY KEY (index_type, year_month)
);

-- 3. Master Project Register (all 18 required fields + normalization + governance)
CREATE TABLE IF NOT EXISTS projects (
    project_id                    TEXT PRIMARY KEY,

    -- Identification & Geography (Fields 1-4)
    project_name                  TEXT NOT NULL,
    category                      TEXT NOT NULL CHECK (category IN (
                                      'Metro Rail',
                                      'Hydropower',
                                      'Pumped Storage',
                                      'Water Infrastructure',
                                      'Tunnelling & Underground',
                                      'Other Infrastructure'
                                  )),
    sub_category                  TEXT NOT NULL,
    state                         TEXT NOT NULL,
    city                          TEXT NOT NULL,
    region                        TEXT NOT NULL CHECK (region IN (
                                      'North', 'West', 'South', 'East', 'Central', 'North-East'
                                  )),
    client_agency                 TEXT NOT NULL,
    executing_agency              TEXT NOT NULL,
    project_description_scope     TEXT NOT NULL,

    -- Timeline & Stage (Fields 5-6)
    award_year                    INTEGER,
    completion_year               INTEGER,
    project_stage                 TEXT NOT NULL CHECK (project_stage IN (
                                      'DPR', 'Tender', 'Awarded', 'Under Construction', 'Completed'
                                  )),

    -- Project Costs in INR Crore (Fields 7-10)
    original_est_cost_cr          REAL CHECK (original_est_cost_cr IS NULL OR original_est_cost_cr > 0),
    awarded_value_cr              REAL CHECK (awarded_value_cr IS NULL OR awarded_value_cr > 0),
    revised_cost_cr               REAL CHECK (revised_cost_cr IS NULL OR revised_cost_cr > 0),
    actual_completion_cost_cr     REAL CHECK (actual_completion_cost_cr IS NULL OR actual_completion_cost_cr > 0),

    -- Selected Base Cost & Jan 2027 Normalization
    base_cost_source              TEXT NOT NULL CHECK (base_cost_source IN (
                                      'actual_completion_cost_cr',
                                      'awarded_value_cr',
                                      'original_est_cost_cr'
                                  )),
    base_cost_cr                  REAL NOT NULL CHECK (base_cost_cr > 0),
    price_level_date              TEXT NOT NULL CHECK (price_level_date GLOB '[0-9][0-9][0-9][0-9]-[0-1][0-9]'),
    index_type                    TEXT NOT NULL CHECK (index_type IN ('WPI', 'CPWD')),
    original_index_value          REAL NOT NULL CHECK (original_index_value > 0),
    jan2027_index_value           REAL NOT NULL CHECK (jan2027_index_value > 0),
    escalation_factor             REAL NOT NULL CHECK (escalation_factor > 0),
    normalized_jan2027_cost_cr    REAL NOT NULL CHECK (normalized_jan2027_cost_cr > 0),

    -- Benchmark Unit & Physical/Companion Quantities (Fields 11-12)
    benchmark_unit                TEXT NOT NULL,
    primary_quantity              REAL NOT NULL CHECK (primary_quantity > 0),
    unit_cost_original            REAL NOT NULL CHECK (unit_cost_original > 0),
    unit_cost_jan2027             REAL NOT NULL CHECK (unit_cost_jan2027 > 0),
    route_km                      REAL CHECK (route_km IS NULL OR route_km > 0),
    individual_bore_km            REAL CHECK (individual_bore_km IS NULL OR individual_bore_km > 0),
    total_constructed_tunnel_km   REAL CHECK (total_constructed_tunnel_km IS NULL OR total_constructed_tunnel_km > 0),
    installed_capacity_mw         REAL CHECK (installed_capacity_mw IS NULL OR installed_capacity_mw > 0),
    capacity_mld                  REAL CHECK (capacity_mld IS NULL OR capacity_mld > 0),
    pumping_head_m                REAL CHECK (pumping_head_m IS NULL OR pumping_head_m > 0),
    physical_dimensions_notes     TEXT,

    -- Methodology, Geology & Scope (Fields 15-17)
    construction_methodology      TEXT,
    geology_site_conditions       TEXT,
    regional_variance_drivers     TEXT,
    scope_inclusions              TEXT NOT NULL,
    scope_exclusions              TEXT NOT NULL,

    -- Scope Flags
    includes_land_acquisition     INTEGER NOT NULL DEFAULT 0 CHECK (includes_land_acquisition IN (0, 1)),
    includes_utility_shifting     INTEGER NOT NULL DEFAULT 0 CHECK (includes_utility_shifting IN (0, 1)),
    includes_taxes_gst            INTEGER NOT NULL DEFAULT 0 CHECK (includes_taxes_gst IN (0, 1)),
    includes_idc                  INTEGER NOT NULL DEFAULT 0 CHECK (includes_idc IN (0, 1)),
    scope_type                    TEXT NOT NULL CHECK (scope_type IN (
                                      'Civil Only',
                                      'Civil + E&M',
                                      'Full Turnkey',
                                      'Other'
                                  )),

    -- Source Governance & Flags (Field 18)
    reliability_grade             TEXT NOT NULL CHECK (reliability_grade IN ('A', 'B', 'C', 'D')),
    verified_by_reviewer          INTEGER NOT NULL DEFAULT 0 CHECK (verified_by_reviewer IN (0, 1)),
    verification_stage            TEXT NOT NULL DEFAULT 'Unverified' CHECK (verification_stage IN (
                                      'Unverified',
                                      'Source Checked',
                                      'Rate Checked',
                                      'Scope Checked',
                                      'Approved',
                                      'Published'
                                  )),
    parent_project_id             TEXT REFERENCES projects (project_id),
    revision_of_id                TEXT REFERENCES projects (project_id),
    lat                           REAL CHECK (lat IS NULL OR (lat >= -90.0 AND lat <= 90.0)),
    lon                           REAL CHECK (lon IS NULL OR (lon >= -180.0 AND lon <= 180.0)),
    location_precision            TEXT CHECK (location_precision IS NULL OR location_precision IN (
                                      'exact',
                                      'corridor',
                                      'city_centroid'
                                  )),
    is_dummy                      INTEGER NOT NULL DEFAULT 0 CHECK (is_dummy IN (0, 1)),
    source_id                     TEXT NOT NULL,
    ingested_at                   TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ', 'now')),

    FOREIGN KEY (source_id) REFERENCES sources (source_id),
    FOREIGN KEY (index_type, price_level_date) REFERENCES cost_indices (index_type, year_month)
);

-- 4. Component-Wise Cost Breakdowns (Fields 13-14)
CREATE TABLE IF NOT EXISTS component_breakdowns (
    component_id                  INTEGER PRIMARY KEY AUTOINCREMENT,
    project_id                    TEXT NOT NULL,
    component_name                TEXT NOT NULL,
    component_category            TEXT NOT NULL CHECK (component_category IN (
                                      'Civil',
                                      'E&M',
                                      'Trackwork',
                                      'S&T',
                                      'Land Acquisition',
                                      'Utility Shifting',
                                      'Taxes/GST',
                                      'IDC',
                                      'General Charges & Contingencies',
                                      'Other'
                                  )),
    component_cost_cr             REAL NOT NULL CHECK (component_cost_cr >= 0),
    normalized_component_cost_cr  REAL NOT NULL CHECK (normalized_component_cost_cr >= 0),
    unit_rate                     REAL CHECK (unit_rate IS NULL OR unit_rate >= 0),
    unit_measure                  TEXT,
    quantity                      REAL CHECK (quantity IS NULL OR quantity > 0),
    UNIQUE (project_id, component_name),
    FOREIGN KEY (project_id) REFERENCES projects (project_id) ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS idx_projects_category ON projects (category, sub_category);
CREATE INDEX IF NOT EXISTS idx_projects_region ON projects (region, state);
CREATE INDEX IF NOT EXISTS idx_projects_governance ON projects (reliability_grade, verified_by_reviewer, is_dummy);
CREATE INDEX IF NOT EXISTS idx_projects_index_period ON projects (index_type, price_level_date);
CREATE INDEX IF NOT EXISTS idx_components_project ON component_breakdowns (project_id);

-- 5. Competitive Bid Submissions (L1/L2/L3 Bid Intelligence — optional; never replaces awarded_value_cr anchor)
CREATE TABLE IF NOT EXISTS bid_submissions (
    bid_id            INTEGER PRIMARY KEY AUTOINCREMENT,
    project_id        TEXT NOT NULL,
    bid_rank          TEXT NOT NULL CHECK (bid_rank IN ('L1', 'L2', 'L3', 'L4', 'L5', 'Other')),
    bidder_name       TEXT NOT NULL,
    quoted_cost_cr    REAL NOT NULL CHECK (quoted_cost_cr > 0),
    pct_diff_vs_est   REAL,
    bid_status        TEXT NOT NULL CHECK (bid_status IN ('Awarded', 'Qualified', 'Rejected', 'Withdrawn', 'Pending')),
    bid_date          TEXT,
    source_url        TEXT,
    UNIQUE (project_id, bid_rank, bidder_name),
    FOREIGN KEY (project_id) REFERENCES projects (project_id) ON DELETE CASCADE
);
CREATE INDEX IF NOT EXISTS idx_bids_project ON bid_submissions (project_id, bid_rank);

-- Strict Production Benchmark View (SPEC.md Section 8):
-- Excludes Grade D, unverified records, and dummy records.
CREATE VIEW IF NOT EXISTS v_benchmark_projects AS
SELECT *
FROM projects
WHERE reliability_grade IN ('A', 'B', 'C')
  AND verified_by_reviewer = 1
  AND is_dummy = 0;

-- QA / Formula-Testing View (includes verified Grade A-C dummy records for testing formulas)
CREATE VIEW IF NOT EXISTS v_qa_benchmark_projects AS
SELECT *
FROM projects
WHERE reliability_grade IN ('A', 'B', 'C')
  AND verified_by_reviewer = 1;
