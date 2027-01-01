"""Ingestion pipeline: CSV cost indices + JSON projects -> SQLite (Jan 2027 normalized).

Conforms to SPEC.md Sections 5, 6, 7, and 8.
"""

from __future__ import annotations

import argparse
import csv
import json
import sqlite3
import sys
from pathlib import Path

BACKEND_DIR = Path(__file__).resolve().parent
REPO_ROOT = BACKEND_DIR.parent
if str(BACKEND_DIR) not in sys.path:
    sys.path.insert(0, str(BACKEND_DIR))

from models import (  # noqa: E402
    CostIndexInput,
    NormalizedComponent,
    NormalizedProjectRecord,
    ProjectRecordInput,
)

DEFAULT_SCHEMA = BACKEND_DIR / "schema.sql"
DEFAULT_INDICES = REPO_ROOT / "data" / "cost_indices.csv"
DEFAULT_PROJECTS = REPO_ROOT / "data" / "seed_dummy_data.json"
DEFAULT_DB = REPO_ROOT / "data" / "infra_costs.db"
TARGET_YEAR_MONTH = "2027-01"


def load_cost_indices(csv_path: Path) -> list[CostIndexInput]:
    if not csv_path.exists():
        raise FileNotFoundError(f"Cost indices CSV not found: {csv_path}")

    records: list[CostIndexInput] = []
    seen_keys: set[tuple[str, str]] = set()
    with csv_path.open("r", encoding="utf-8-sig", newline="") as f:
        reader = csv.DictReader(f)
        for row_num, row in enumerate(reader, start=2):
            try:
                rec = CostIndexInput(
                    index_type=row["index_type"],
                    year_month=row["year_month"],
                    index_value=float(row["index_value"]),
                    source_ref=row["source_ref"],
                )
            except Exception as exc:
                raise ValueError(
                    f"Invalid cost index row at {csv_path}:{row_num}: {exc}"
                ) from exc

            key = (rec.index_type, rec.year_month)
            if key in seen_keys:
                raise ValueError(
                    f"Duplicate cost index key {key} in {csv_path} at line {row_num}"
                )
            seen_keys.add(key)
            records.append(rec)

    if not records:
        raise ValueError(f"No cost index rows found in {csv_path}")
    return records


def load_projects(json_path: Path) -> list[ProjectRecordInput]:
    if not json_path.exists():
        raise FileNotFoundError(f"Projects JSON not found: {json_path}")

    raw = json.loads(json_path.read_text(encoding="utf-8"))
    if not isinstance(raw, list):
        raise ValueError(f"Expected JSON array of projects in {json_path}")

    projects: list[ProjectRecordInput] = []
    seen_ids: set[str] = set()
    for idx, item in enumerate(raw):
        try:
            proj = ProjectRecordInput.model_validate(item)
        except Exception as exc:
            raise ValueError(
                f"Invalid project at index {idx} in {json_path}: {exc}"
            ) from exc

        if proj.project_id in seen_ids:
            raise ValueError(
                f"Duplicate project_id '{proj.project_id}' in {json_path}"
            )
        seen_ids.add(proj.project_id)
        projects.append(proj)

    return projects


def normalize_project(
    project: ProjectRecordInput,
    index_lookup: dict[tuple[str, str], float],
    target_period: str = TARGET_YEAR_MONTH,
) -> NormalizedProjectRecord:
    base_cost_source, base_cost_cr = project.select_base_cost()

    orig_key = (project.index_type, project.price_level_date)
    target_key = (project.index_type, target_period)

    if orig_key not in index_lookup:
        raise KeyError(
            f"Missing original cost index for '{project.project_id}': {orig_key}"
        )
    if target_key not in index_lookup:
        raise KeyError(
            f"Missing target cost index for '{project.project_id}': {target_key}"
        )

    orig_index = index_lookup[orig_key]
    jan2027_index = index_lookup[target_key]
    escalation_factor = jan2027_index / orig_index

    normalized_total = base_cost_cr * escalation_factor
    unit_cost_orig = base_cost_cr / project.primary_quantity
    unit_cost_jan2027 = normalized_total / project.primary_quantity

    norm_components = [
        NormalizedComponent(
            project_id=project.project_id,
            component_name=c.component_name,
            component_category=c.component_category,
            component_cost_cr=round(c.component_cost_cr, 4),
            normalized_component_cost_cr=round(c.component_cost_cr * escalation_factor, 4),
            unit_rate=c.unit_rate,
            unit_measure=c.unit_measure,
            quantity=c.quantity,
        )
        for c in project.components
    ]

    return NormalizedProjectRecord(
        project=project,
        base_cost_source=base_cost_source,
        base_cost_cr=round(base_cost_cr, 4),
        original_index_value=round(orig_index, 6),
        jan2027_index_value=round(jan2027_index, 6),
        escalation_factor=round(escalation_factor, 6),
        normalized_jan2027_cost_cr=round(normalized_total, 4),
        unit_cost_original=round(unit_cost_orig, 4),
        unit_cost_jan2027=round(unit_cost_jan2027, 4),
        components=norm_components,
    )


def ingest(
    db_path: Path,
    schema_path: Path,
    indices_path: Path,
    projects_path: Path,
    target_period: str = TARGET_YEAR_MONTH,
    reset: bool = False,
) -> list[NormalizedProjectRecord]:
    db_path.parent.mkdir(parents=True, exist_ok=True)
    if reset and db_path.exists():
        db_path.unlink()

    indices = load_cost_indices(indices_path)
    projects = load_projects(projects_path)
    index_lookup = {(r.index_type, r.year_month): r.index_value for r in indices}

    normalized = [normalize_project(p, index_lookup, target_period) for p in projects]

    conn = sqlite3.connect(str(db_path))
    try:
        conn.executescript(schema_path.read_text(encoding="utf-8"))
        conn.execute("PRAGMA foreign_keys = ON;")

        with conn:
            for rec in indices:
                conn.execute(
                    """
                    INSERT INTO cost_indices (index_type, year_month, index_value, source_ref)
                    VALUES (?, ?, ?, ?)
                    ON CONFLICT(index_type, year_month) DO UPDATE SET
                        index_value = excluded.index_value,
                        source_ref  = excluded.source_ref
                    """,
                    (rec.index_type, rec.year_month, rec.index_value, rec.source_ref),
                )

            for norm in normalized:
                p = norm.project
                s = p.source
                conn.execute(
                    """
                    INSERT INTO sources (
                        source_id, document_title, issuing_agency,
                        source_url, page_table_ref, reliability_grade
                    )
                    VALUES (?, ?, ?, ?, ?, ?)
                    ON CONFLICT(source_id) DO UPDATE SET
                        document_title    = excluded.document_title,
                        issuing_agency    = excluded.issuing_agency,
                        source_url        = excluded.source_url,
                        page_table_ref    = excluded.page_table_ref,
                        reliability_grade = excluded.reliability_grade
                    """,
                    (
                        s.source_id,
                        s.document_title,
                        s.issuing_agency,
                        s.source_url,
                        s.page_table_ref,
                        s.reliability_grade,
                    ),
                )

                conn.execute(
                    """
                    INSERT INTO projects (
                        project_id, project_name, category, sub_category,
                        state, city, region, client_agency, executing_agency,
                        project_description_scope, award_year, completion_year,
                        project_stage, original_est_cost_cr, awarded_value_cr,
                        revised_cost_cr, actual_completion_cost_cr,
                        base_cost_source, base_cost_cr, price_level_date,
                        index_type, original_index_value, jan2027_index_value,
                        escalation_factor, normalized_jan2027_cost_cr,
                        benchmark_unit, primary_quantity, unit_cost_original,
                        unit_cost_jan2027, route_km, individual_bore_km,
                        total_constructed_tunnel_km, installed_capacity_mw,
                        capacity_mld, pumping_head_m, physical_dimensions_notes,
                        construction_methodology, geology_site_conditions,
                        regional_variance_drivers, scope_inclusions, scope_exclusions,
                        includes_land_acquisition, includes_utility_shifting,
                        includes_taxes_gst, includes_idc, scope_type,
                        reliability_grade, verified_by_reviewer,
                        verification_stage, parent_project_id, revision_of_id,
                        lat, lon, location_precision,
                        is_dummy, source_id
                    )
                    VALUES (
                        ?, ?, ?, ?,
                        ?, ?, ?, ?, ?,
                        ?, ?, ?,
                        ?, ?, ?,
                        ?, ?,
                        ?, ?, ?,
                        ?, ?, ?,
                        ?, ?,
                        ?, ?, ?,
                        ?, ?, ?,
                        ?, ?,
                        ?, ?, ?,
                        ?, ?,
                        ?, ?, ?,
                        ?, ?,
                        ?, ?, ?,
                        ?, ?,
                        ?, ?, ?,
                        ?, ?, ?,
                        ?, ?
                    )
                    ON CONFLICT(project_id) DO UPDATE SET
                        project_name                = excluded.project_name,
                        category                    = excluded.category,
                        sub_category                = excluded.sub_category,
                        state                       = excluded.state,
                        city                        = excluded.city,
                        region                      = excluded.region,
                        client_agency               = excluded.client_agency,
                        executing_agency            = excluded.executing_agency,
                        project_description_scope   = excluded.project_description_scope,
                        award_year                  = excluded.award_year,
                        completion_year             = excluded.completion_year,
                        project_stage               = excluded.project_stage,
                        original_est_cost_cr        = excluded.original_est_cost_cr,
                        awarded_value_cr            = excluded.awarded_value_cr,
                        revised_cost_cr             = excluded.revised_cost_cr,
                        actual_completion_cost_cr   = excluded.actual_completion_cost_cr,
                        base_cost_source            = excluded.base_cost_source,
                        base_cost_cr                = excluded.base_cost_cr,
                        price_level_date            = excluded.price_level_date,
                        index_type                  = excluded.index_type,
                        original_index_value        = excluded.original_index_value,
                        jan2027_index_value         = excluded.jan2027_index_value,
                        escalation_factor           = excluded.escalation_factor,
                        normalized_jan2027_cost_cr  = excluded.normalized_jan2027_cost_cr,
                        benchmark_unit              = excluded.benchmark_unit,
                        primary_quantity            = excluded.primary_quantity,
                        unit_cost_original          = excluded.unit_cost_original,
                        unit_cost_jan2027           = excluded.unit_cost_jan2027,
                        route_km                    = excluded.route_km,
                        individual_bore_km          = excluded.individual_bore_km,
                        total_constructed_tunnel_km = excluded.total_constructed_tunnel_km,
                        installed_capacity_mw       = excluded.installed_capacity_mw,
                        capacity_mld                = excluded.capacity_mld,
                        pumping_head_m              = excluded.pumping_head_m,
                        physical_dimensions_notes   = excluded.physical_dimensions_notes,
                        construction_methodology    = excluded.construction_methodology,
                        geology_site_conditions     = excluded.geology_site_conditions,
                        regional_variance_drivers   = excluded.regional_variance_drivers,
                        scope_inclusions            = excluded.scope_inclusions,
                        scope_exclusions            = excluded.scope_exclusions,
                        includes_land_acquisition   = excluded.includes_land_acquisition,
                        includes_utility_shifting   = excluded.includes_utility_shifting,
                        includes_taxes_gst          = excluded.includes_taxes_gst,
                        includes_idc                = excluded.includes_idc,
                        scope_type                  = excluded.scope_type,
                        reliability_grade           = excluded.reliability_grade,
                        verified_by_reviewer        = excluded.verified_by_reviewer,
                        verification_stage          = excluded.verification_stage,
                        parent_project_id           = excluded.parent_project_id,
                        revision_of_id              = excluded.revision_of_id,
                        lat                         = excluded.lat,
                        lon                         = excluded.lon,
                        location_precision          = excluded.location_precision,
                        is_dummy                    = excluded.is_dummy,
                        source_id                   = excluded.source_id,
                        ingested_at                 = strftime('%Y-%m-%dT%H:%M:%SZ', 'now')
                    """,
                    (
                        p.project_id,
                        p.project_name,
                        p.category,
                        p.sub_category,
                        p.state,
                        p.city,
                        p.region,
                        p.client_agency,
                        p.executing_agency,
                        p.project_description_scope,
                        p.award_year,
                        p.completion_year,
                        p.project_stage,
                        p.original_est_cost_cr,
                        p.awarded_value_cr,
                        p.revised_cost_cr,
                        p.actual_completion_cost_cr,
                        norm.base_cost_source,
                        norm.base_cost_cr,
                        p.price_level_date,
                        p.index_type,
                        norm.original_index_value,
                        norm.jan2027_index_value,
                        norm.escalation_factor,
                        norm.normalized_jan2027_cost_cr,
                        p.benchmark_unit,
                        p.primary_quantity,
                        norm.unit_cost_original,
                        norm.unit_cost_jan2027,
                        p.route_km,
                        p.individual_bore_km,
                        p.total_constructed_tunnel_km,
                        p.installed_capacity_mw,
                        p.capacity_mld,
                        p.pumping_head_m,
                        p.physical_dimensions_notes,
                        p.construction_methodology,
                        p.geology_site_conditions,
                        p.regional_variance_drivers,
                        p.scope_inclusions,
                        p.scope_exclusions,
                        1 if p.includes_land_acquisition else 0,
                        1 if p.includes_utility_shifting else 0,
                        1 if p.includes_taxes_gst else 0,
                        1 if p.includes_idc else 0,
                        p.scope_type,
                        p.reliability_grade,
                        1 if p.verified_by_reviewer else 0,
                        p.verification_stage,
                        p.parent_project_id,
                        p.revision_of_id,
                        p.lat,
                        p.lon,
                        p.location_precision,
                        1 if p.is_dummy else 0,
                        s.source_id,
                    ),
                )

                conn.execute(
                    "DELETE FROM component_breakdowns WHERE project_id = ?",
                    (p.project_id,),
                )
                for comp in norm.components:
                    conn.execute(
                        """
                        INSERT INTO component_breakdowns (
                            project_id, component_name, component_category,
                            component_cost_cr, normalized_component_cost_cr,
                            unit_rate, unit_measure, quantity
                        )
                        VALUES (?, ?, ?, ?, ?, ?, ?, ?)
                        """,
                        (
                            comp.project_id,
                            comp.component_name,
                            comp.component_category,
                            comp.component_cost_cr,
                            comp.normalized_component_cost_cr,
                            comp.unit_rate,
                            comp.unit_measure,
                            comp.quantity,
                        ),
                    )

                if p.bids:
                    conn.execute(
                        "DELETE FROM bid_submissions WHERE project_id = ?",
                        (p.project_id,),
                    )
                    for bid in p.bids:
                        conn.execute(
                            """
                            INSERT INTO bid_submissions (
                                project_id, bid_rank, bidder_name, quoted_cost_cr,
                                pct_diff_vs_est, bid_status, bid_date, source_url
                            )
                            VALUES (?, ?, ?, ?, ?, ?, ?, ?)
                            """,
                            (
                                p.project_id,
                                bid.bid_rank,
                                bid.bidder_name,
                                bid.quoted_cost_cr,
                                bid.pct_diff_vs_est,
                                bid.bid_status,
                                bid.bid_date,
                                bid.source_url,
                            ),
                        )
    finally:
        conn.close()

    return normalized


def print_summary(db_path: Path, normalized: list[NormalizedProjectRecord]) -> None:
    print(f"Database updated : {db_path}")
    print(f"Projects loaded  : {len(normalized)}")
    qa_elig = sum(
        1
        for n in normalized
        if n.project.reliability_grade in ("A", "B", "C")
        and n.project.verified_by_reviewer
    )
    prod_elig = sum(
        1
        for n in normalized
        if n.project.reliability_grade in ("A", "B", "C")
        and n.project.verified_by_reviewer
        and not n.project.is_dummy
    )
    print(f"QA eligible      : {qa_elig} / {len(normalized)} (includes dummy)")
    print(f"Prod eligible    : {prod_elig} / {len(normalized)} (excludes dummy)")
    print("-" * 116)
    print(
        f"{'Project ID':<18} {'Base Cost Src':<26} {'Idx':<5} {'Date':<8} "
        f"{'Factor':>8} {'Base (Cr)':>10} {'Jan27 (Cr)':>11} {'Unit Jan27':>11} {'Grd/Ver'}"
    )
    print("-" * 116)
    for n in normalized:
        p = n.project
        gv = f"{p.reliability_grade} / {'Y' if p.verified_by_reviewer else 'N'}"
        print(
            f"{p.project_id:<18} {n.base_cost_source:<26} {p.index_type:<5} "
            f"{p.price_level_date:<8} {n.escalation_factor:>8.4f} "
            f"{n.base_cost_cr:>10,.2f} {n.normalized_jan2027_cost_cr:>11,.2f} "
            f"{n.unit_cost_jan2027:>11,.2f} {gv}"
        )
    print("-" * 116)


def main() -> int:
    parser = argparse.ArgumentParser(
        description="Ingest TenderIndex indices and projects into SQLite (SPEC.md)."
    )
    parser.add_argument("--db", type=Path, default=DEFAULT_DB)
    parser.add_argument("--schema", type=Path, default=DEFAULT_SCHEMA)
    parser.add_argument("--indices", type=Path, default=DEFAULT_INDICES)
    parser.add_argument("--projects", type=Path, default=DEFAULT_PROJECTS)
    parser.add_argument("--target-period", default=TARGET_YEAR_MONTH)
    parser.add_argument("--reset", action="store_true")
    args = parser.parse_args()

    normalized = ingest(
        db_path=args.db,
        schema_path=args.schema,
        indices_path=args.indices,
        projects_path=args.projects,
        target_period=args.target_period,
        reset=args.reset,
    )
    print_summary(args.db, normalized)
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
