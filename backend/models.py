"""Pydantic v2 validation schemas for TenderIndex (conforms to SPEC.md)."""

from __future__ import annotations

import re
from typing import Literal, Optional

from pydantic import BaseModel, ConfigDict, Field, field_validator, model_validator

IndexType = Literal["WPI", "CPWD"]
RegionType = Literal["North", "West", "South", "East", "Central", "North-East"]
CategoryType = Literal[
    "Metro Rail",
    "Hydropower",
    "Pumped Storage",
    "Water Infrastructure",
    "Tunnelling & Underground",
    "Other Infrastructure",
]
ProjectStage = Literal[
    "DPR", "Tender", "Awarded", "Under Construction", "Completed"
]
ScopeType = Literal["Civil Only", "Civil + E&M", "Full Turnkey", "Other"]
ReliabilityGrade = Literal["A", "B", "C", "D"]
VerificationStage = Literal[
    "Unverified",
    "Source Checked",
    "Rate Checked",
    "Scope Checked",
    "Approved",
    "Published",
]
LocationPrecision = Literal["exact", "corridor", "city_centroid"]
ComponentCategory = Literal[
    "Civil",
    "E&M",
    "Trackwork",
    "S&T",
    "Land Acquisition",
    "Utility Shifting",
    "Taxes/GST",
    "IDC",
    "General Charges & Contingencies",
    "Other",
]

YEAR_MONTH_RE = re.compile(r"^\d{4}-(0[1-9]|1[0-2])$")


class SourceInput(BaseModel):
    model_config = ConfigDict(extra="forbid", str_strip_whitespace=True)

    source_id: str = Field(..., min_length=2, max_length=60)
    document_title: str = Field(..., min_length=2)
    issuing_agency: str = Field(..., min_length=2)
    source_url: Optional[str] = None
    page_table_ref: Optional[str] = None
    reliability_grade: ReliabilityGrade


class CostIndexInput(BaseModel):
    model_config = ConfigDict(extra="forbid", str_strip_whitespace=True)

    index_type: IndexType
    year_month: str
    index_value: float = Field(..., gt=0)
    source_ref: str = Field(..., min_length=1)

    @field_validator("year_month")
    @classmethod
    def validate_year_month(cls, v: str) -> str:
        if not YEAR_MONTH_RE.match(v):
            raise ValueError(f"year_month must be YYYY-MM, got {v!r}")
        return v


class ComponentBreakdownInput(BaseModel):
    model_config = ConfigDict(extra="forbid", str_strip_whitespace=True)

    component_name: str = Field(..., min_length=1)
    component_category: ComponentCategory
    component_cost_cr: float = Field(..., ge=0)
    unit_rate: Optional[float] = Field(default=None, ge=0)
    unit_measure: Optional[str] = None
    quantity: Optional[float] = Field(default=None, gt=0)


class BidSubmissionInput(BaseModel):
    model_config = ConfigDict(extra="forbid", str_strip_whitespace=True)

    bid_rank: Literal["L1", "L2", "L3", "L4", "L5", "Other"]
    bidder_name: str = Field(..., min_length=1)
    quoted_cost_cr: float = Field(..., gt=0)
    pct_diff_vs_est: Optional[float] = None
    bid_status: Literal["Awarded", "Qualified", "Rejected", "Withdrawn", "Pending"]
    bid_date: Optional[str] = None
    source_url: Optional[str] = None


class ProjectRecordInput(BaseModel):
    model_config = ConfigDict(extra="forbid", str_strip_whitespace=True)

    # Required identity & geography (Fields 1-4)
    project_id: str = Field(..., min_length=3, max_length=40)
    project_name: str = Field(..., min_length=3)
    category: CategoryType
    sub_category: str = Field(..., min_length=2)
    state: str = Field(..., min_length=2)
    city: str = Field(..., min_length=2)
    region: RegionType
    client_agency: str = Field(..., min_length=2)
    executing_agency: str = Field(..., min_length=2)
    project_description_scope: str = Field(..., min_length=5)

    # Timeline & stage (Fields 5-6)
    award_year: Optional[int] = Field(default=None, ge=1980, le=2035)
    completion_year: Optional[int] = Field(default=None, ge=1980, le=2040)
    project_stage: ProjectStage

    # Cost fields in INR Cr (Fields 7-10)
    original_est_cost_cr: Optional[float] = Field(default=None, gt=0)
    awarded_value_cr: Optional[float] = Field(default=None, gt=0)
    revised_cost_cr: Optional[float] = Field(default=None, gt=0)
    actual_completion_cost_cr: Optional[float] = Field(default=None, gt=0)

    # Normalization inputs (SPEC.md Section 8)
    price_level_date: str
    index_type: IndexType

    # Quantities & companion metrics (Fields 11-12)
    benchmark_unit: str = Field(..., min_length=1)
    primary_quantity: float = Field(..., gt=0)
    route_km: Optional[float] = Field(default=None, gt=0)
    individual_bore_km: Optional[float] = Field(default=None, gt=0)
    total_constructed_tunnel_km: Optional[float] = Field(default=None, gt=0)
    installed_capacity_mw: Optional[float] = Field(default=None, gt=0)
    capacity_mld: Optional[float] = Field(default=None, gt=0)
    pumping_head_m: Optional[float] = Field(default=None, gt=0)
    physical_dimensions_notes: Optional[str] = None

    # Technical context (Fields 15-17)
    construction_methodology: Optional[str] = None
    geology_site_conditions: Optional[str] = None
    regional_variance_drivers: Optional[str] = None
    scope_inclusions: str = Field(..., min_length=2)
    scope_exclusions: str = Field(..., min_length=2)

    # Scope flags
    includes_land_acquisition: bool = False
    includes_utility_shifting: bool = False
    includes_taxes_gst: bool = False
    includes_idc: bool = False
    scope_type: ScopeType

    # Source & governance (Field 18)
    reliability_grade: ReliabilityGrade
    verified_by_reviewer: bool = False
    verification_stage: VerificationStage = "Unverified"
    parent_project_id: Optional[str] = None
    revision_of_id: Optional[str] = None
    lat: Optional[float] = Field(default=None, ge=-90.0, le=90.0)
    lon: Optional[float] = Field(default=None, ge=-180.0, le=180.0)
    location_precision: Optional[LocationPrecision] = None
    is_dummy: bool = False
    source: SourceInput

    # Component breakdown (Fields 13-14)
    components: list[ComponentBreakdownInput] = Field(..., min_length=1)

    # Optional competitive bid intelligence (never replaces awarded_value_cr anchor)
    bids: list[BidSubmissionInput] = Field(default_factory=list)

    @field_validator("project_id")
    @classmethod
    def uppercase_id(cls, v: str) -> str:
        return v.upper()

    @field_validator("price_level_date")
    @classmethod
    def validate_price_level_date(cls, v: str) -> str:
        if not YEAR_MONTH_RE.match(v):
            raise ValueError(
                f"price_level_date must be YYYY-MM, got {v!r}"
            )
        return v

    def select_base_cost(self) -> tuple[str, float]:
        """Select base cost per SPEC.md Section 8:
        actual_completion_cost_cr -> awarded_value_cr -> original_est_cost_cr
        """
        if self.actual_completion_cost_cr is not None:
            return ("actual_completion_cost_cr", self.actual_completion_cost_cr)
        if self.awarded_value_cr is not None:
            return ("awarded_value_cr", self.awarded_value_cr)
        if self.original_est_cost_cr is not None:
            return ("original_est_cost_cr", self.original_est_cost_cr)
        raise ValueError(
            f"Project '{self.project_id}' has no base cost "
            "(actual_completion_cost_cr, awarded_value_cr, or original_est_cost_cr)."
        )

    @model_validator(mode="after")
    def validate_business_rules(self) -> "ProjectRecordInput":
        # 1. Ensure at least one base cost exists
        _, base_cost = self.select_base_cost()

        # 2. Enforce SPEC.md Section 3 companion rule for pumping stations
        if "pumping station" in self.sub_category.lower() and self.pumping_head_m is None:
            raise ValueError(
                f"Project '{self.project_id}': pumping_head_m is mandatory for Pumping Stations."
            )

        # 3. Ensure unique component names and warn/reject gross mismatch against base_cost
        names: set[str] = set()
        for comp in self.components:
            if comp.component_name in names:
                raise ValueError(
                    f"Duplicate component_name '{comp.component_name}' in '{self.project_id}'."
                )
            names.add(comp.component_name)

        comp_sum = round(sum(c.component_cost_cr for c in self.components), 4)
        tolerance = max(0.05, base_cost * 0.01)
        if abs(comp_sum - base_cost) > tolerance:
            raise ValueError(
                f"Project '{self.project_id}': component sum ({comp_sum:.4f} Cr) does not "
                f"reconcile with selected base cost ({base_cost:.4f} Cr) within ±{tolerance:.4f} Cr."
            )

        # 4. Ensure source grade matches project reliability grade
        if self.source.reliability_grade != self.reliability_grade:
            raise ValueError(
                f"Project '{self.project_id}': reliability_grade ({self.reliability_grade}) "
                f"must match source.reliability_grade ({self.source.reliability_grade})."
            )

        return self


class NormalizedComponent(BaseModel):
    model_config = ConfigDict(extra="forbid")

    project_id: str
    component_name: str
    component_category: ComponentCategory
    component_cost_cr: float
    normalized_component_cost_cr: float
    unit_rate: Optional[float] = None
    unit_measure: Optional[str] = None
    quantity: Optional[float] = None


class NormalizedProjectRecord(BaseModel):
    model_config = ConfigDict(extra="forbid")

    project: ProjectRecordInput
    base_cost_source: str
    base_cost_cr: float
    original_index_value: float
    jan2027_index_value: float
    escalation_factor: float
    normalized_jan2027_cost_cr: float
    unit_cost_original: float
    unit_cost_jan2027: float
    components: list[NormalizedComponent]
