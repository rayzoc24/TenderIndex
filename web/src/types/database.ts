export type CategoryType =
  | "Metro Rail"
  | "Hydropower"
  | "Pumped Storage"
  | "Water Infrastructure"
  | "Tunnelling & Underground"
  | "Other Infrastructure";

export type RegionType =
  | "North"
  | "West"
  | "South"
  | "East"
  | "Central"
  | "North-East";

export type ReliabilityGrade = "A" | "B" | "C" | "D";
export type ConfidenceTier =
  | "HUMAN_VERIFIED"
  | "AUTO_VERIFIED"
  | "NEEDS_REVIEW"
  | "QUARANTINED";
export type VerificationStage =
  | "Unverified"
  | "Source Checked"
  | "Rate Checked"
  | "Scope Checked"
  | "Approved"
  | "Published";
export type LocationPrecision = "exact" | "corridor" | "city_centroid";
export type ScopeType = "Civil Only" | "Civil + E&M" | "Full Turnkey" | "Other";
export type CostBasisMode = "jan2027" | "original";
export type DataMode = "qa" | "prod";

export interface ComponentBreakdown {
  component_id: number;
  project_id: string;
  component_name: string;
  component_category: string;
  component_cost_cr: number;
  normalized_component_cost_cr: number;
  unit_rate: number | null;
  unit_measure: string | null;
  quantity: number | null;
}

export interface BidSubmission {
  bid_id: number;
  project_id: string;
  bid_rank: "L1" | "L2" | "L3" | "L4" | "L5" | "Other";
  bidder_name: string;
  quoted_cost_cr: number;
  pct_diff_vs_est: number | null;
  bid_status: "Awarded" | "Qualified" | "Rejected" | "Withdrawn" | "Pending";
  bid_date: string | null;
  source_url: string | null;
}

export interface ProjectRecord {
  project_id: string;
  project_name: string;
  category: CategoryType;
  sub_category: string;
  state: string;
  city: string;
  region: RegionType;
  client_agency: string;
  executing_agency: string;
  project_description_scope: string;
  award_year: number | null;
  completion_year: number | null;
  project_stage: string;

  original_est_cost_cr: number | null;
  awarded_value_cr: number | null;
  revised_cost_cr: number | null;
  actual_completion_cost_cr: number | null;

  base_cost_source: string;
  base_cost_cr: number;
  price_level_date: string;
  index_type: "WPI" | "CPWD";
  original_index_value: number;
  jan2027_index_value: number;
  escalation_factor: number;
  normalized_jan2027_cost_cr: number;

  benchmark_unit: string;
  primary_quantity: number;
  unit_cost_original: number;
  unit_cost_jan2027: number;
  route_km: number | null;
  individual_bore_km: number | null;
  total_constructed_tunnel_km: number | null;
  installed_capacity_mw: number | null;
  capacity_mld: number | null;
  pumping_head_m: number | null;
  physical_dimensions_notes: string | null;

  construction_methodology: string | null;
  geology_site_conditions: string | null;
  regional_variance_drivers: string | null;
  scope_inclusions: string;
  scope_exclusions: string;

  includes_land_acquisition: number;
  includes_utility_shifting: number;
  includes_taxes_gst: number;
  includes_idc: number;
  scope_type: ScopeType;

  reliability_grade: ReliabilityGrade;
  verified_by_reviewer: number;
  verification_stage: VerificationStage;
  parent_project_id: string | null;
  revision_of_id: string | null;
  lat: number | null;
  lon: number | null;
  location_precision: LocationPrecision | null;
  is_dummy: number;
  source_id: string;

  // Joined from sources
  document_title: string;
  issuing_agency: string;
  source_url: string | null;
  page_table_ref: string | null;

  confidence_tier: ConfidenceTier;
  verification_warnings: string[];

  components: ComponentBreakdown[];
  bids?: BidSubmission[];
}

export interface CostIndexRow {
  index_type: "WPI" | "CPWD";
  year_month: string;
  index_value: number;
  source_ref: string;
}

export interface DashboardPayload {
  projects: ProjectRecord[];
  indices: CostIndexRow[];
  generatedAt: string;
  dbPath: string;
}

export interface BenchmarkStats {
  n: number;
  min: number | null;
  p25: number | null;
  median: number | null;
  mean: number | null;
  p75: number | null;
  max: number | null;
}
