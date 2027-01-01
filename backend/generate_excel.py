"""Generate the 13-sheet TenderIndex Excel workbook with live formulas.

Conforms to SPEC.md Section 9 and uses broadly compatible Excel/LibreOffice formulas
(INDEX/MATCH instead of XLOOKUP; COUNTIFS/AVERAGEIFS/MIN/MAX/MEDIAN/PERCENTILE without CSE).
"""

from __future__ import annotations

import argparse
import sqlite3
from datetime import datetime
from pathlib import Path
from typing import Any

from openpyxl import Workbook
from openpyxl.styles import Alignment, Border, Font, PatternFill, Side
from openpyxl.utils import get_column_letter

BACKEND_DIR = Path(__file__).resolve().parent
REPO_ROOT = BACKEND_DIR.parent
DEFAULT_DB = REPO_ROOT / "data" / "infra_costs.db"
DEFAULT_OUTPUT = REPO_ROOT / "exports" / "India_Infra_Cost_Benchmarks_Jan2027.xlsx"

# Palette (Engineering Blueprint / Dark-Navy Headers)
NAVY_HEX = "0F2942"
SLATE_SUBHEADER_HEX = "1E3A5F"
WHITE_HEX = "FFFFFF"
ZEBRA_HEX = "F8FAFC"
BORDER_HEX = "CBD5E1"
AMBER_FILL_HEX = "FEF3C7"
AMBER_TEXT_HEX = "92400E"
INFO_FILL_HEX = "EFF6FF"
INFO_TEXT_HEX = "1E40AF"
TOTAL_FILL_HEX = "E2E8F0"
TEXT_HEX = "0F172A"
MUTED_HEX = "475569"

THIN_SIDE = Side(border_style="thin", color=BORDER_HEX)
MED_NAVY_SIDE = Side(border_style="medium", color=NAVY_HEX)
CELL_BORDER = Border(left=THIN_SIDE, right=THIN_SIDE, top=THIN_SIDE, bottom=THIN_SIDE)
HEADER_BORDER = Border(left=THIN_SIDE, right=THIN_SIDE, top=MED_NAVY_SIDE, bottom=MED_NAVY_SIDE)
TOTAL_BORDER = Border(left=THIN_SIDE, right=THIN_SIDE, top=MED_NAVY_SIDE, bottom=MED_NAVY_SIDE)

FONT_TITLE = Font(name="Calibri", size=14, bold=True, color=WHITE_HEX)
FONT_SUBTITLE = Font(name="Calibri", size=9.5, italic=True, color=INFO_TEXT_HEX)
FONT_HEADER = Font(name="Calibri", size=10, bold=True, color=WHITE_HEX)
FONT_SECTION = Font(name="Calibri", size=11, bold=True, color=WHITE_HEX)
FONT_BODY = Font(name="Calibri", size=10, color=TEXT_HEX)
FONT_BODY_BOLD = Font(name="Calibri", size=10, bold=True, color=TEXT_HEX)
FONT_AMBER = Font(name="Calibri", size=10, color=AMBER_TEXT_HEX)
FONT_AMBER_BOLD = Font(name="Calibri", size=10, bold=True, color=AMBER_TEXT_HEX)
FONT_MUTED = Font(name="Calibri", size=9.5, italic=True, color=MUTED_HEX)

FILL_NAVY = PatternFill(start_color=NAVY_HEX, end_color=NAVY_HEX, fill_type="solid")
FILL_SUBHEADER = PatternFill(start_color=SLATE_SUBHEADER_HEX, end_color=SLATE_SUBHEADER_HEX, fill_type="solid")
FILL_ZEBRA = PatternFill(start_color=ZEBRA_HEX, end_color=ZEBRA_HEX, fill_type="solid")
FILL_WHITE = PatternFill(start_color=WHITE_HEX, end_color=WHITE_HEX, fill_type="solid")
FILL_AMBER = PatternFill(start_color=AMBER_FILL_HEX, end_color=AMBER_FILL_HEX, fill_type="solid")
FILL_INFO = PatternFill(start_color=INFO_FILL_HEX, end_color=INFO_FILL_HEX, fill_type="solid")
FILL_TOTAL = PatternFill(start_color=TOTAL_FILL_HEX, end_color=TOTAL_FILL_HEX, fill_type="solid")

ALIGN_LEFT = Alignment(horizontal="left", vertical="center", wrap_text=True)
ALIGN_RIGHT = Alignment(horizontal="right", vertical="center", wrap_text=True)
ALIGN_CENTER = Alignment(horizontal="center", vertical="center", wrap_text=True)

FMT_INR_CR = '₹ #,##0.00'
FMT_QTY = '#,##0.00'
FMT_INT = '#,##0'
FMT_FACTOR = '0.0000'
FMT_INDEX = '#,##0.00'
FMT_PCT = '0.0%'

REGIONS = ["North", "West", "South", "East", "Central", "North-East"]
CATEGORIES = [
    ("Metro Rail", "₹ crore/route km"),
    ("Hydropower", "₹ crore/MW"),
    ("Pumped Storage", "₹ crore/MW"),
    ("Water Infrastructure", "₹ crore/MLD"),
    ("Tunnelling & Underground", "₹ crore/km"),
    ("Other Infrastructure", "₹ crore/km"),
]


def load_data(db_path: Path, mode: str) -> dict[str, Any]:
    if not db_path.exists():
        raise FileNotFoundError(f"SQLite database not found: {db_path}")

    conn = sqlite3.connect(str(db_path))
    conn.row_factory = sqlite3.Row
    try:
        projects = [
            dict(r)
            for r in conn.execute(
                "SELECT * FROM projects ORDER BY category, project_id"
            ).fetchall()
        ]
        components = [
            dict(r)
            for r in conn.execute(
                """
                SELECT cb.*, p.project_name, p.category, p.region,
                       p.reliability_grade, p.verified_by_reviewer
                FROM component_breakdowns cb
                JOIN projects p ON p.project_id = cb.project_id
                ORDER BY cb.project_id, cb.component_id
                """
            ).fetchall()
        ]
        indices = [
            dict(r)
            for r in conn.execute(
                "SELECT * FROM cost_indices ORDER BY index_type, year_month"
            ).fetchall()
        ]
        sources = [
            dict(r)
            for r in conn.execute(
                "SELECT * FROM sources ORDER BY reliability_grade, source_id"
            ).fetchall()
        ]
        has_bids = conn.execute(
            "SELECT 1 FROM sqlite_master WHERE type='table' AND name='bid_submissions'"
        ).fetchone()
        bids = (
            [
                dict(r)
                for r in conn.execute(
                    "SELECT * FROM bid_submissions ORDER BY project_id, bid_rank, bid_id"
                ).fetchall()
            ]
            if has_bids
            else []
        )
        view_name = "v_qa_benchmark_projects" if mode == "qa" else "v_benchmark_projects"
        eligible_ids = {
            r["project_id"]
            for r in conn.execute(f"SELECT project_id FROM {view_name}").fetchall()
        }
    finally:
        conn.close()

    return {
        "projects": projects,
        "components": components,
        "indices": indices,
        "sources": sources,
        "bids": bids,
        "eligible_ids": eligible_ids,
        "view_name": view_name,
    }


def add_title_banner(ws, title: str, subtitle: str, num_cols: int) -> None:
    last_col = get_column_letter(max(num_cols, 1))
    ws.merge_cells(f"A1:{last_col}1")
    ws["A1"] = title
    ws["A1"].font = FONT_TITLE
    ws["A1"].fill = FILL_NAVY
    ws["A1"].alignment = Alignment(horizontal="left", vertical="center", indent=1)
    ws.row_dimensions[1].height = 28

    ws.merge_cells(f"A2:{last_col}2")
    ws["A2"] = subtitle
    ws["A2"].font = FONT_SUBTITLE
    ws["A2"].fill = FILL_INFO
    ws["A2"].alignment = Alignment(horizontal="left", vertical="center", indent=1)
    ws.row_dimensions[2].height = 20
    ws.row_dimensions[3].height = 8


def style_header_row(ws, row_idx: int, headers: list[str], start_col: int = 1) -> None:
    ws.row_dimensions[row_idx].height = 30
    for offset, text in enumerate(headers):
        cell = ws.cell(row=row_idx, column=start_col + offset, value=text)
        cell.font = FONT_HEADER
        cell.fill = FILL_NAVY
        cell.alignment = ALIGN_CENTER
        cell.border = HEADER_BORDER


def auto_fit_columns(ws, min_width: int = 11, max_width: int = 40) -> None:
    for col_idx in range(1, ws.max_column + 1):
        col_letter = get_column_letter(col_idx)
        max_len = 0
        for row_idx in range(4, ws.max_row + 1):
            val = ws.cell(row=row_idx, column=col_idx).value
            if val is None:
                continue
            s = str(val)
            # Do not size columns to raw formula string length
            if s.startswith("="):
                max_len = max(max_len, 14)
            else:
                line_len = max((len(line) for line in s.splitlines()), default=0)
                max_len = max(max_len, line_len)
        width = max(min_width, min(max_width, max_len + 3))
        ws.column_dimensions[col_letter].width = width


def apply_row_style(
    ws,
    row_idx: int,
    num_cols: int,
    is_amber: bool = False,
    is_zebra: bool = False,
    start_col: int = 1,
) -> None:
    fill = FILL_AMBER if is_amber else (FILL_ZEBRA if is_zebra else FILL_WHITE)
    font = FONT_AMBER if is_amber else FONT_BODY
    ws.row_dimensions[row_idx].height = 20
    for col_idx in range(start_col, start_col + num_cols):
        c = ws.cell(row=row_idx, column=col_idx)
        c.fill = fill
        if c.font is None or c.font.name == "Calibri":
            c.font = font
        c.border = CELL_BORDER


def flag_yn(val: Any) -> str:
    return "Yes" if int(val or 0) == 1 else "No"


def is_amber_project(p: dict[str, Any]) -> bool:
    return p["reliability_grade"] == "D" or int(p["verified_by_reviewer"] or 0) == 0


def build_workbook(
    db_path: Path,
    output_path: Path,
    mode: str = "qa",
    target_period: str = "2026-04",
) -> None:
    data = load_data(db_path, mode)
    projects = data["projects"]
    components = data["components"]
    indices = data["indices"]
    sources = data["sources"]
    bids = data["bids"]
    view_name = data["view_name"]
    period_label = (
        "April 2026 (Latest Official Base 2011-12 WPI)"
        if target_period == "2026-04"
        else target_period
    )

    wb = Workbook()
    # Create all 13 sheets in exact SPEC.md Section 9 order
    sheet_names = [
        "Master Project Register",
        "Metro Rail Projects",
        "Hydropower Projects",
        "Pumped Storage Projects",
        "Pumping Stations",
        "Water and Sewerage Projects",
        "Tunnelling and Underground",
        "Bridges and Viaducts",
        "Component-Wise Breakdown",
        "Regional Benchmark Comparison",
        "Jan 2027 Cost Normalisation",
        "Source Register & References",
        "Methodology & Assumptions",
        "L1 Bid Intelligence",
    ]
    ws_master = wb.active
    ws_master.title = sheet_names[0]
    sheets: dict[str, Any] = {sheet_names[0]: ws_master}
    for name in sheet_names[1:]:
        sheets[name] = wb.create_sheet(title=name)

    mode_label = (
        "QA / FORMULA TEST MODE (using v_qa_benchmark_projects — includes verified dummy records)"
        if mode == "qa"
        else "PRODUCTION MODE (using v_benchmark_projects — excludes Grade D, unverified & dummy records)"
    )
    generated_ts = datetime.now().strftime("%Y-%m-%d %H:%M")

    # Map project_id -> row index on Master Project Register (data starts at row 5)
    master_start = 5
    master_row_map = {
        p["project_id"]: master_start + idx for idx, p in enumerate(projects)
    }
    master_end = master_start + max(len(projects) - 1, 0)

    # Map project_id -> row index on Sheet 11 Normalization Schedule
    norm_idx_start = 6
    norm_idx_end = norm_idx_start + max(len(indices) - 1, 0)
    norm_proj_header_row = norm_idx_end + 3
    norm_proj_start = norm_proj_header_row + 1
    norm_proj_row_map = {
        p["project_id"]: norm_proj_start + idx for idx, p in enumerate(projects)
    }
    norm_proj_end = norm_proj_start + max(len(projects) - 1, 0)

    # ------------------------------------------------------------------
    # SHEET 1: Master Project Register
    # ------------------------------------------------------------------
    master_headers = [
        "Project ID",                  # A (1)
        "Project Name",                # B (2)
        "Category",                    # C (3)
        "Sub-Category",                # D (4)
        "Region",                      # E (5)
        "State",                       # F (6)
        "City",                        # G (7)
        "Client Agency",               # H (8)
        "Executing Agency",            # I (9)
        "Stage",                       # J (10)
        "Award Year",                  # K (11)
        "Completion Year",             # L (12)
        "Original Est. (₹ Cr)",        # M (13)
        "Awarded Value (₹ Cr)",        # N (14)
        "Revised Cost (₹ Cr)",         # O (15)
        "Actual Completion (₹ Cr)",    # P (16)
        "Base Cost Source",            # Q (17)
        "Base Cost (₹ Cr)",            # R (18)
        "Price Level (YYYY-MM)",       # S (19)
        "Index Type",                  # T (20)
        "Orig Index",                  # U (21) -> Sheet 11 formula
        "Jan 2027 Index",              # V (22) -> Sheet 11 formula
        "Escalation Factor",           # W (23) -> Sheet 11 formula
        "Norm Jan 2027 Cost (₹ Cr)",   # X (24) -> Sheet 11 formula
        "Benchmark Unit",              # Y (25)
        "Primary Qty",                 # Z (26)
        "Unit Cost Orig (₹ Cr/u)",     # AA (27) -> Sheet 11 formula
        "Unit Cost Jan 2027 (₹ Cr/u)", # AB (28) -> Sheet 11 formula
        "Route km",                    # AC (29)
        "Indiv Bore km",               # AD (30)
        "Total Tunnel km",             # AE (31)
        "Capacity (MW)",               # AF (32)
        "Capacity (MLD)",              # AG (33)
        "Pumping Head (m)",            # AH (34)
        "Scope Type",                  # AI (35)
        "Incl. Land",                  # AJ (36)
        "Incl. Utility",               # AK (37)
        "Incl. Taxes/GST",             # AL (38)
        "Incl. IDC",                   # AM (39)
        "Reliability Grade",           # AN (40)
        "Verified",                    # AO (41)
        "Dummy?",                      # AP (42)
        "Eligible for Stats",          # AQ (43) -> formula
        "Source ID",                   # AR (44)
        "Methodology",                 # AS (45)
        "Geology / Site Conditions",   # AT (46)
        "Scope Inclusions",            # AU (47)
        "Scope Exclusions",            # AV (48)
    ]
    add_title_banner(
        ws_master,
        "INDIA INFRASTRUCTURE COST BENCHMARKING — MASTER PROJECT REGISTER",
        f"Real Rows Normalized to: {period_label} | Generated: {generated_ts} | Mode: {mode_label} | Amber rows = Grade D or Unverified",
        len(master_headers),
    )
    style_header_row(ws_master, 4, master_headers)

    for idx, p in enumerate(projects):
        r = master_start + idx
        nr = norm_proj_row_map[p["project_id"]]
        amber = is_amber_project(p)
        zebra = idx % 2 == 1

        if mode == "qa":
            elig_formula = f'=IF(AND(OR(AN{r}="A",AN{r}="B",AN{r}="C"),AO{r}="Yes"),"Yes","No")'
        else:
            elig_formula = (
                f'=IF(AND(OR(AN{r}="A",AN{r}="B",AN{r}="C"),AO{r}="Yes",AP{r}="No"),"Yes","No")'
            )

        row_values = [
            p["project_id"],
            p["project_name"],
            p["category"],
            p["sub_category"],
            p["region"],
            p["state"],
            p["city"],
            p["client_agency"],
            p["executing_agency"],
            p["project_stage"],
            p["award_year"],
            p["completion_year"],
            p["original_est_cost_cr"],
            p["awarded_value_cr"],
            p["revised_cost_cr"],
            p["actual_completion_cost_cr"],
            p["base_cost_source"],
            p["base_cost_cr"],
            p["price_level_date"],
            p["index_type"],
            f"='Jan 2027 Cost Normalisation'!F{nr}",
            f"='Jan 2027 Cost Normalisation'!G{nr}",
            f"='Jan 2027 Cost Normalisation'!H{nr}",
            f"='Jan 2027 Cost Normalisation'!I{nr}",
            p["benchmark_unit"],
            p["primary_quantity"],
            f"='Jan 2027 Cost Normalisation'!K{nr}",
            f"='Jan 2027 Cost Normalisation'!L{nr}",
            p["route_km"],
            p["individual_bore_km"],
            p["total_constructed_tunnel_km"],
            p["installed_capacity_mw"],
            p["capacity_mld"],
            p["pumping_head_m"],
            p["scope_type"],
            flag_yn(p["includes_land_acquisition"]),
            flag_yn(p["includes_utility_shifting"]),
            flag_yn(p["includes_taxes_gst"]),
            flag_yn(p["includes_idc"]),
            p["reliability_grade"],
            flag_yn(p["verified_by_reviewer"]),
            flag_yn(p["is_dummy"]),
            elig_formula,
            p["source_id"],
            p["construction_methodology"],
            p["geology_site_conditions"],
            p["scope_inclusions"],
            p["scope_exclusions"],
        ]
        for c_idx, val in enumerate(row_values, start=1):
            ws_master.cell(row=r, column=c_idx, value=val)

        apply_row_style(ws_master, r, len(master_headers), is_amber=amber, is_zebra=zebra)

        # Formats & alignment
        for c_idx in (13, 14, 15, 16, 18, 24, 27, 28):
            cell = ws_master.cell(row=r, column=c_idx)
            cell.number_format = FMT_INR_CR
            cell.alignment = ALIGN_RIGHT
        for c_idx in (21, 22):
            cell = ws_master.cell(row=r, column=c_idx)
            cell.number_format = FMT_INDEX
            cell.alignment = ALIGN_RIGHT
        cell_fac = ws_master.cell(row=r, column=23)
        cell_fac.number_format = FMT_FACTOR
        cell_fac.alignment = ALIGN_RIGHT
        for c_idx in (26, 29, 30, 31, 32, 33, 34):
            cell = ws_master.cell(row=r, column=c_idx)
            cell.number_format = FMT_QTY
            cell.alignment = ALIGN_RIGHT
        for c_idx in (1, 10, 11, 12, 19, 20, 36, 37, 38, 39, 40, 41, 42, 43, 44):
            ws_master.cell(row=r, column=c_idx).alignment = ALIGN_CENTER
        if amber:
            ws_master.cell(row=r, column=40).font = FONT_AMBER_BOLD
            ws_master.cell(row=r, column=41).font = FONT_AMBER_BOLD

    ws_master.freeze_panes = "C5"
    ws_master.auto_filter.ref = f"A4:{get_column_letter(len(master_headers))}{max(master_end, 4)}"
    auto_fit_columns(ws_master, min_width=10, max_width=36)

    # ------------------------------------------------------------------
    # SHEETS 2-8: Sector / Sub-Category Views (linked to Master Register)
    # ------------------------------------------------------------------
    sector_specs = [
        (
            "Metro Rail Projects",
            "METRO RAIL PROJECTS BENCHMARK REGISTER",
            lambda p: p["category"] == "Metro Rail",
        ),
        (
            "Hydropower Projects",
            "HYDROPOWER PROJECTS BENCHMARK REGISTER",
            lambda p: p["category"] == "Hydropower",
        ),
        (
            "Pumped Storage Projects",
            "PUMPED STORAGE HYDROPOWER (PSP) BENCHMARK REGISTER",
            lambda p: p["category"] == "Pumped Storage",
        ),
        (
            "Pumping Stations",
            "PUMPING STATIONS (WITH MANDATORY PUMPING HEAD) REGISTER",
            lambda p: "pumping station" in p["sub_category"].lower(),
        ),
        (
            "Water and Sewerage Projects",
            "WATER & SEWERAGE INFRASTRUCTURE BENCHMARK REGISTER",
            lambda p: p["category"] == "Water Infrastructure"
            or "sewer" in p["sub_category"].lower(),
        ),
        (
            "Tunnelling and Underground",
            "TUNNELLING & UNDERGROUND INFRASTRUCTURE REGISTER",
            lambda p: p["category"] == "Tunnelling & Underground"
            or "tunnell" in p["sub_category"].lower(),
        ),
        (
            "Bridges and Viaducts",
            "BRIDGES & VIADUCTS BENCHMARK REGISTER",
            lambda p: p["category"] == "Other Infrastructure"
            or "bridge" in p["sub_category"].lower()
            or "viaduct" in p["sub_category"].lower(),
        ),
    ]

    sector_cols = [
        ("Project ID", "A", ALIGN_CENTER, None),
        ("Project Name", "B", ALIGN_LEFT, None),
        ("Sub-Category", "D", ALIGN_LEFT, None),
        ("Region", "E", ALIGN_CENTER, None),
        ("State", "F", ALIGN_LEFT, None),
        ("Stage", "J", ALIGN_CENTER, None),
        ("Base Cost (₹ Cr)", "R", FMT_INR_CR, ALIGN_RIGHT),
        ("Price Level", "S", ALIGN_CENTER, None),
        ("Index", "T", ALIGN_CENTER, None),
        ("Factor", "W", FMT_FACTOR, ALIGN_RIGHT),
        ("Norm Jan 2027 (₹ Cr)", "X", FMT_INR_CR, ALIGN_RIGHT),
        ("Benchmark Unit", "Y", ALIGN_CENTER, None),
        ("Primary Qty", "Z", FMT_QTY, ALIGN_RIGHT),
        ("Unit Cost Orig (₹ Cr/u)", "AA", FMT_INR_CR, ALIGN_RIGHT),
        ("Unit Cost Jan 2027 (₹ Cr/u)", "AB", FMT_INR_CR, ALIGN_RIGHT),
        ("Route km", "AC", FMT_QTY, ALIGN_RIGHT),
        ("Bore km", "AD", FMT_QTY, ALIGN_RIGHT),
        ("Total Tunnel km", "AE", FMT_QTY, ALIGN_RIGHT),
        ("MW", "AF", FMT_QTY, ALIGN_RIGHT),
        ("MLD", "AG", FMT_QTY, ALIGN_RIGHT),
        ("Head (m)", "AH", FMT_QTY, ALIGN_RIGHT),
        ("Scope Type", "AI", ALIGN_CENTER, None),
        ("Grade", "AN", ALIGN_CENTER, None),
        ("Verified", "AO", ALIGN_CENTER, None),
        ("Eligible", "AQ", ALIGN_CENTER, None),
        ("Source ID", "AR", ALIGN_CENTER, None),
    ]

    for sheet_name, title, predicate in sector_specs:
        ws = sheets[sheet_name]
        headers = [c[0] for c in sector_cols]
        matched = [p for p in projects if predicate(p)]
        add_title_banner(
            ws,
            title,
            f"Live links to 'Master Project Register' | Records: {len(matched)} | Mode: {mode_label}",
            len(headers),
        )
        style_header_row(ws, 4, headers)

        if not matched:
            ws.merge_cells(f"A5:{get_column_letter(len(headers))}5")
            c = ws["A5"]
            c.value = "No project records ingested for this category yet. Ingest real data via backend/ingest.py and re-run generate_excel.py."
            c.font = FONT_MUTED
            c.alignment = ALIGN_LEFT
            c.fill = FILL_ZEBRA
            c.border = CELL_BORDER
            ws.row_dimensions[5].height = 24
        else:
            for idx, p in enumerate(matched):
                r = 5 + idx
                mr = master_row_map[p["project_id"]]
                amber = is_amber_project(p)
                zebra = idx % 2 == 1
                for c_idx, (_, src_col, arg3, arg4) in enumerate(sector_cols, start=1):
                    cell = ws.cell(
                        row=r,
                        column=c_idx,
                        value=f"='Master Project Register'!{src_col}{mr}",
                    )
                    # Handle tuple convention: either (title, col, align, None) or (title, col, fmt, align)
                    if isinstance(arg3, Alignment):
                        cell.alignment = arg3
                    else:
                        cell.number_format = arg3
                        cell.alignment = arg4 if arg4 is not None else ALIGN_RIGHT
                apply_row_style(ws, r, len(headers), is_amber=amber, is_zebra=zebra)

        ws.freeze_panes = "C5"
        ws.auto_filter.ref = f"A4:{get_column_letter(len(headers))}{max(4 + len(matched), 5)}"
        auto_fit_columns(ws, min_width=10, max_width=34)

    # ------------------------------------------------------------------
    # SHEET 9: Component-Wise Breakdown
    # ------------------------------------------------------------------
    ws_comp = sheets["Component-Wise Breakdown"]
    comp_headers = [
        "Project ID",
        "Project Name",
        "Category",
        "Region",
        "Component Name",
        "Component Category",
        "Base Component Cost (₹ Cr)",
        "Escalation Factor",
        "Norm Jan 2027 Cost (₹ Cr)",
        "% Share of Project",
        "Unit Rate",
        "Unit Measure",
        "Quantity",
        "Grade",
        "Verified",
    ]
    add_title_banner(
        ws_comp,
        "COMPONENT-WISE COST BREAKDOWN (ORIGINAL VS. JAN 2027 NORMALIZED)",
        f"Live INDEX/MATCH links to Master Project Register | Records: {len(components)}",
        len(comp_headers),
    )
    style_header_row(ws_comp, 4, comp_headers)

    comp_start = 5
    comp_end = comp_start + max(len(components) - 1, 0)
    for idx, comp in enumerate(components):
        r = comp_start + idx
        amber = comp["reliability_grade"] == "D" or int(comp["verified_by_reviewer"] or 0) == 0
        zebra = idx % 2 == 1
        vals = [
            comp["project_id"],
            comp["project_name"],
            comp["category"],
            comp["region"],
            comp["component_name"],
            comp["component_category"],
            comp["component_cost_cr"],
            f"=IFERROR(INDEX('Master Project Register'!$W${master_start}:$W${master_end},MATCH(A{r},'Master Project Register'!$A${master_start}:$A${master_end},0)),1)",
            f"=G{r}*H{r}",
            f"=IFERROR(G{r}/SUMIF($A${comp_start}:$A${comp_end},A{r},$G${comp_start}:$G${comp_end}),0)",
            comp["unit_rate"],
            comp["unit_measure"],
            comp["quantity"],
            comp["reliability_grade"],
            flag_yn(comp["verified_by_reviewer"]),
        ]
        for c_idx, val in enumerate(vals, start=1):
            ws_comp.cell(row=r, column=c_idx, value=val)
        apply_row_style(ws_comp, r, len(comp_headers), is_amber=amber, is_zebra=zebra)
        for c_idx in (7, 9, 11):
            c = ws_comp.cell(row=r, column=c_idx)
            c.number_format = FMT_INR_CR
            c.alignment = ALIGN_RIGHT
        ws_comp.cell(row=r, column=8).number_format = FMT_FACTOR
        ws_comp.cell(row=r, column=8).alignment = ALIGN_RIGHT
        ws_comp.cell(row=r, column=10).number_format = FMT_PCT
        ws_comp.cell(row=r, column=10).alignment = ALIGN_RIGHT
        ws_comp.cell(row=r, column=13).number_format = FMT_QTY
        ws_comp.cell(row=r, column=13).alignment = ALIGN_RIGHT
        for c_idx in (1, 4, 12, 14, 15):
            ws_comp.cell(row=r, column=c_idx).alignment = ALIGN_CENTER

    # Summary Total Row on Sheet 9
    tot_r = comp_end + 1
    ws_comp.cell(row=tot_r, column=1, value="TOTAL").font = FONT_BODY_BOLD
    ws_comp.cell(row=tot_r, column=7, value=f"=SUM(G{comp_start}:G{comp_end})").number_format = FMT_INR_CR
    ws_comp.cell(row=tot_r, column=9, value=f"=SUM(I{comp_start}:I{comp_end})").number_format = FMT_INR_CR
    for c_idx in range(1, len(comp_headers) + 1):
        c = ws_comp.cell(row=tot_r, column=c_idx)
        c.fill = FILL_TOTAL
        c.border = TOTAL_BORDER
        if c_idx in (7, 9):
            c.font = FONT_BODY_BOLD
            c.alignment = ALIGN_RIGHT
    ws_comp.freeze_panes = "C5"
    ws_comp.auto_filter.ref = f"A4:{get_column_letter(len(comp_headers))}{comp_end}"
    auto_fit_columns(ws_comp, min_width=10, max_width=36)

    # ------------------------------------------------------------------
    # SHEET 10: Regional Benchmark Comparison
    # Uses contiguous eligible data blocks + universal formulas
    # (COUNTIFS, AVERAGEIFS, MIN, MAX, MEDIAN, PERCENTILE) -> zero #NAME?
    # ------------------------------------------------------------------
    ws_reg = sheets["Regional Benchmark Comparison"]
    reg_headers = [
        "Region",
        "Sample Size (n)",
        "Min Unit Cost (₹ Cr/u)",
        "25th Pct (₹ Cr/u)",
        "Median (₹ Cr/u)",
        "Average (₹ Cr/u)",
        "75th Pct (₹ Cr/u)",
        "Max Unit Cost (₹ Cr/u)",
        "Avg Orig Unit Cost (₹ Cr/u)",
        "Escalation vs Orig (%)",
    ]
    add_title_banner(
        ws_reg,
        "REGIONAL & CATEGORY BENCHMARK COMPARISON (JAN 2027 NORMALIZED)",
        f"Source View: {view_name} | Universal formulas (COUNTIFS/AVERAGEIFS/MIN/MAX/MEDIAN/PERCENTILE) — zero XLOOKUP/MINIFS #NAME? risk",
        len(reg_headers),
    )

    # Eligible records list sorted by Region and Category for clean contiguous feed blocks
    eligible_projects = [p for p in projects if p["project_id"] in data["eligible_ids"]]
    by_region = sorted(eligible_projects, key=lambda p: (p["region"], p["project_id"]))
    by_category = sorted(eligible_projects, key=lambda p: (p["category"], p["project_id"]))

    # Layout feed tables lower on Sheet 10 so summary tables sit prominently at top
    feed_reg_title_row = 24
    feed_reg_header_row = 25
    feed_reg_start = 26
    feed_reg_ranges: dict[str, tuple[int, int]] = {}
    for idx, p in enumerate(by_region):
        r = feed_reg_start + idx
        reg = p["region"]
        if reg not in feed_reg_ranges:
            feed_reg_ranges[reg] = (r, r)
        else:
            feed_reg_ranges[reg] = (feed_reg_ranges[reg][0], r)
    feed_reg_end = feed_reg_start + max(len(by_region) - 1, 0)

    feed_cat_title_row = feed_reg_end + 3
    feed_cat_header_row = feed_cat_title_row + 1
    feed_cat_start = feed_cat_header_row + 1
    feed_cat_ranges: dict[str, tuple[int, int]] = {}
    for idx, p in enumerate(by_category):
        r = feed_cat_start + idx
        cat = p["category"]
        if cat not in feed_cat_ranges:
            feed_cat_ranges[cat] = (r, r)
        else:
            feed_cat_ranges[cat] = (feed_cat_ranges[cat][0], r)
    feed_cat_end = feed_cat_start + max(len(by_category) - 1, 0)

    # Block 1: Regional Summary (rows 4-12)
    ws_reg.merge_cells(f"A4:{get_column_letter(len(reg_headers))}4")
    sec1 = ws_reg["A4"]
    sec1.value = "1. REGIONAL BENCHMARK SUMMARY (ALL ELIGIBLE UNITS — CHECK BENCHMARK UNIT MIX)"
    sec1.font = FONT_SECTION
    sec1.fill = FILL_SUBHEADER
    sec1.alignment = Alignment(horizontal="left", vertical="center", indent=1)
    ws_reg.row_dimensions[4].height = 22
    style_header_row(ws_reg, 5, reg_headers)

    for idx, reg in enumerate(REGIONS):
        r = 6 + idx
        rng_info = feed_reg_ranges.get(reg)
        n_formula = f"=COUNTIFS('Master Project Register'!$E${master_start}:$E${master_end},A{r},'Master Project Register'!$AQ${master_start}:$AQ${master_end},\"Yes\")"
        avg_formula = f"=IF(B{r}=0,\"\",AVERAGEIFS('Master Project Register'!$AB${master_start}:$AB${master_end},'Master Project Register'!$E${master_start}:$E${master_end},A{r},'Master Project Register'!$AQ${master_start}:$AQ${master_end},\"Yes\"))"
        avg_orig_formula = f"=IF(B{r}=0,\"\",AVERAGEIFS('Master Project Register'!$AA${master_start}:$AA${master_end},'Master Project Register'!$E${master_start}:$E${master_end},A{r},'Master Project Register'!$AQ${master_start}:$AQ${master_end},\"Yes\"))"
        if rng_info:
            r1, r2 = rng_info
            min_f = f"=IF(B{r}=0,\"\",MIN($F${r1}:$F${r2}))"
            p25_f = f"=IF(B{r}=0,\"\",PERCENTILE($F${r1}:$F${r2},0.25))"
            med_f = f"=IF(B{r}=0,\"\",MEDIAN($F${r1}:$F${r2}))"
            p75_f = f"=IF(B{r}=0,\"\",PERCENTILE($F${r1}:$F${r2},0.75))"
            max_f = f"=IF(B{r}=0,\"\",MAX($F${r1}:$F${r2}))"
        else:
            min_f = p25_f = med_f = p75_f = max_f = "=IF(B" + str(r) + "=0,\"\",0)"
        esc_f = f"=IF(OR(B{r}=0,I{r}=\"\",I{r}=0),\"\",(F{r}-I{r})/I{r})"

        vals = [reg, n_formula, min_f, p25_f, med_f, avg_formula, p75_f, max_f, avg_orig_formula, esc_f]
        for c_idx, val in enumerate(vals, start=1):
            ws_reg.cell(row=r, column=c_idx, value=val)
        apply_row_style(ws_reg, r, len(reg_headers), is_zebra=(idx % 2 == 1))
        ws_reg.cell(row=r, column=1).font = FONT_BODY_BOLD
        ws_reg.cell(row=r, column=2).number_format = FMT_INT
        ws_reg.cell(row=r, column=2).alignment = ALIGN_CENTER
        for c_idx in range(3, 10):
            c = ws_reg.cell(row=r, column=c_idx)
            c.number_format = FMT_INR_CR
            c.alignment = ALIGN_RIGHT
        ws_reg.cell(row=r, column=10).number_format = FMT_PCT
        ws_reg.cell(row=r, column=10).alignment = ALIGN_RIGHT

    # All-India Row (row 12)
    r_all = 12
    ws_reg.cell(row=r_all, column=1, value="All Eligible (India)")
    ws_reg.cell(row=r_all, column=2, value=f"=COUNTIF('Master Project Register'!$AQ${master_start}:$AQ${master_end},\"Yes\")")
    if by_region:
        ws_reg.cell(row=r_all, column=3, value=f"=IF(B{r_all}=0,\"\",MIN($F${feed_reg_start}:$F${feed_reg_end}))")
        ws_reg.cell(row=r_all, column=4, value=f"=IF(B{r_all}=0,\"\",PERCENTILE($F${feed_reg_start}:$F${feed_reg_end},0.25))")
        ws_reg.cell(row=r_all, column=5, value=f"=IF(B{r_all}=0,\"\",MEDIAN($F${feed_reg_start}:$F${feed_reg_end}))")
        ws_reg.cell(row=r_all, column=6, value=f"=IF(B{r_all}=0,\"\",AVERAGEIF('Master Project Register'!$AQ${master_start}:$AQ${master_end},\"Yes\",'Master Project Register'!$AB${master_start}:$AB${master_end}))")
        ws_reg.cell(row=r_all, column=7, value=f"=IF(B{r_all}=0,\"\",PERCENTILE($F${feed_reg_start}:$F${feed_reg_end},0.75))")
        ws_reg.cell(row=r_all, column=8, value=f"=IF(B{r_all}=0,\"\",MAX($F${feed_reg_start}:$F${feed_reg_end}))")
        ws_reg.cell(row=r_all, column=9, value=f"=IF(B{r_all}=0,\"\",AVERAGEIF('Master Project Register'!$AQ${master_start}:$AQ${master_end},\"Yes\",'Master Project Register'!$AA${master_start}:$AA${master_end}))")
        ws_reg.cell(row=r_all, column=10, value=f"=IF(OR(B{r_all}=0,I{r_all}=\"\",I{r_all}=0),\"\",(F{r_all}-I{r_all})/I{r_all})")
    for c_idx in range(1, len(reg_headers) + 1):
        c = ws_reg.cell(row=r_all, column=c_idx)
        c.fill = FILL_TOTAL
        c.font = FONT_BODY_BOLD
        c.border = TOTAL_BORDER
        if c_idx == 2:
            c.number_format = FMT_INT
            c.alignment = ALIGN_CENTER
        elif 3 <= c_idx <= 9:
            c.number_format = FMT_INR_CR
            c.alignment = ALIGN_RIGHT
        elif c_idx == 10:
            c.number_format = FMT_PCT
            c.alignment = ALIGN_RIGHT

    # Block 2: Category Summary (rows 15-22)
    cat_headers = [
        "Category",
        "Sample Size (n)",
        "Benchmark Unit",
        "Min (₹ Cr/u)",
        "25th Pct (₹ Cr/u)",
        "Median (₹ Cr/u)",
        "Average (₹ Cr/u)",
        "75th Pct (₹ Cr/u)",
        "Max (₹ Cr/u)",
        "Escalation vs Orig (%)",
    ]
    ws_reg.merge_cells(f"A14:{get_column_letter(len(cat_headers))}14")
    sec2 = ws_reg["A14"]
    sec2.value = "2. CATEGORY-WISE BENCHMARK SUMMARY (APPLES-TO-APPLES BY BENCHMARK UNIT)"
    sec2.font = FONT_SECTION
    sec2.fill = FILL_SUBHEADER
    sec2.alignment = Alignment(horizontal="left", vertical="center", indent=1)
    ws_reg.row_dimensions[14].height = 22
    style_header_row(ws_reg, 15, cat_headers)

    for idx, (cat, b_unit) in enumerate(CATEGORIES):
        r = 16 + idx
        rng_info = feed_cat_ranges.get(cat)
        n_f = f"=COUNTIFS('Master Project Register'!$C${master_start}:$C${master_end},A{r},'Master Project Register'!$AQ${master_start}:$AQ${master_end},\"Yes\")"
        avg_f = f"=IF(B{r}=0,\"\",AVERAGEIFS('Master Project Register'!$AB${master_start}:$AB${master_end},'Master Project Register'!$C${master_start}:$C${master_end},A{r},'Master Project Register'!$AQ${master_start}:$AQ${master_end},\"Yes\"))"
        avg_orig_f = f"=IF(B{r}=0,\"\",AVERAGEIFS('Master Project Register'!$AA${master_start}:$AA${master_end},'Master Project Register'!$C${master_start}:$C${master_end},A{r},'Master Project Register'!$AQ${master_start}:$AQ${master_end},\"Yes\"))"
        if rng_info:
            r1, r2 = rng_info
            min_f = f"=IF(B{r}=0,\"\",MIN($F${r1}:$F${r2}))"
            p25_f = f"=IF(B{r}=0,\"\",PERCENTILE($F${r1}:$F${r2},0.25))"
            med_f = f"=IF(B{r}=0,\"\",MEDIAN($F${r1}:$F${r2}))"
            p75_f = f"=IF(B{r}=0,\"\",PERCENTILE($F${r1}:$F${r2},0.75))"
            max_f = f"=IF(B{r}=0,\"\",MAX($F${r1}:$F${r2}))"
            # Compute escalation directly against the eligible block's avg orig
            esc_f = f"=IF(OR(B{r}=0,AVERAGE($E${r1}:$E${r2})=0),\"\",(G{r}-AVERAGE($E${r1}:$E${r2}))/AVERAGE($E${r1}:$E${r2}))"
        else:
            min_f = p25_f = med_f = p75_f = max_f = esc_f = f'=IF(B{r}=0,"",0)'

        vals = [cat, n_f, b_unit, min_f, p25_f, med_f, avg_f, p75_f, max_f, esc_f]
        for c_idx, val in enumerate(vals, start=1):
            ws_reg.cell(row=r, column=c_idx, value=val)
        apply_row_style(ws_reg, r, len(cat_headers), is_zebra=(idx % 2 == 1))
        ws_reg.cell(row=r, column=1).font = FONT_BODY_BOLD
        ws_reg.cell(row=r, column=2).number_format = FMT_INT
        ws_reg.cell(row=r, column=2).alignment = ALIGN_CENTER
        ws_reg.cell(row=r, column=3).alignment = ALIGN_CENTER
        for c_idx in range(4, 10):
            c = ws_reg.cell(row=r, column=c_idx)
            c.number_format = FMT_INR_CR
            c.alignment = ALIGN_RIGHT
        ws_reg.cell(row=r, column=10).number_format = FMT_PCT
        ws_reg.cell(row=r, column=10).alignment = ALIGN_RIGHT

    # Feed Table 1: Eligible Projects Sorted by Region
    feed_headers = [
        "Region",
        "Category",
        "Project ID",
        "Benchmark Unit",
        "Unit Cost Orig (₹ Cr/u)",
        "Unit Cost Jan 2027 (₹ Cr/u)",
        "Reliability Grade",
    ]
    ws_reg.merge_cells(f"A{feed_reg_title_row}:G{feed_reg_title_row}")
    ft1 = ws_reg[f"A{feed_reg_title_row}"]
    ft1.value = f"ELIGIBLE FEED TABLE — SORTED BY REGION ({view_name})"
    ft1.font = FONT_SECTION
    ft1.fill = FILL_SUBHEADER
    ft1.alignment = Alignment(horizontal="left", vertical="center", indent=1)
    ws_reg.row_dimensions[feed_reg_title_row].height = 20
    style_header_row(ws_reg, feed_reg_header_row, feed_headers)

    if not by_region:
        ws_reg.merge_cells(f"A{feed_reg_start}:G{feed_reg_start}")
        c = ws_reg[f"A{feed_reg_start}"]
        c.value = f"No eligible records in {view_name}. (Grade D, unverified, and dummy records excluded in prod mode.)"
        c.font = FONT_MUTED
        c.fill = FILL_ZEBRA
        c.border = CELL_BORDER
    else:
        for idx, p in enumerate(by_region):
            r = feed_reg_start + idx
            mr = master_row_map[p["project_id"]]
            vals = [
                f"='Master Project Register'!E{mr}",
                f"='Master Project Register'!C{mr}",
                f"='Master Project Register'!A{mr}",
                f"='Master Project Register'!Y{mr}",
                f"='Master Project Register'!AA{mr}",
                f"='Master Project Register'!AB{mr}",
                f"='Master Project Register'!AN{mr}",
            ]
            for c_idx, val in enumerate(vals, start=1):
                ws_reg.cell(row=r, column=c_idx, value=val)
            apply_row_style(ws_reg, r, len(feed_headers), is_zebra=(idx % 2 == 1))
            ws_reg.cell(row=r, column=5).number_format = FMT_INR_CR
            ws_reg.cell(row=r, column=5).alignment = ALIGN_RIGHT
            ws_reg.cell(row=r, column=6).number_format = FMT_INR_CR
            ws_reg.cell(row=r, column=6).alignment = ALIGN_RIGHT
            ws_reg.cell(row=r, column=7).alignment = ALIGN_CENTER

    # Feed Table 2: Eligible Projects Sorted by Category
    ws_reg.merge_cells(f"A{feed_cat_title_row}:G{feed_cat_title_row}")
    ft2 = ws_reg[f"A{feed_cat_title_row}"]
    ft2.value = f"ELIGIBLE FEED TABLE — SORTED BY CATEGORY ({view_name})"
    ft2.font = FONT_SECTION
    ft2.fill = FILL_SUBHEADER
    ft2.alignment = Alignment(horizontal="left", vertical="center", indent=1)
    ws_reg.row_dimensions[feed_cat_title_row].height = 20
    style_header_row(ws_reg, feed_cat_header_row, feed_headers)

    if not by_category:
        ws_reg.merge_cells(f"A{feed_cat_start}:G{feed_cat_start}")
        c = ws_reg[f"A{feed_cat_start}"]
        c.value = f"No eligible records in {view_name}."
        c.font = FONT_MUTED
        c.fill = FILL_ZEBRA
        c.border = CELL_BORDER
    else:
        for idx, p in enumerate(by_category):
            r = feed_cat_start + idx
            mr = master_row_map[p["project_id"]]
            vals = [
                f"='Master Project Register'!E{mr}",
                f"='Master Project Register'!C{mr}",
                f"='Master Project Register'!A{mr}",
                f"='Master Project Register'!Y{mr}",
                f"='Master Project Register'!AA{mr}",
                f"='Master Project Register'!AB{mr}",
                f"='Master Project Register'!AN{mr}",
            ]
            for c_idx, val in enumerate(vals, start=1):
                ws_reg.cell(row=r, column=c_idx, value=val)
            apply_row_style(ws_reg, r, len(feed_headers), is_zebra=(idx % 2 == 1))
            ws_reg.cell(row=r, column=5).number_format = FMT_INR_CR
            ws_reg.cell(row=r, column=5).alignment = ALIGN_RIGHT
            ws_reg.cell(row=r, column=6).number_format = FMT_INR_CR
            ws_reg.cell(row=r, column=6).alignment = ALIGN_RIGHT
            ws_reg.cell(row=r, column=7).alignment = ALIGN_CENTER

    ws_reg.freeze_panes = "B6"
    auto_fit_columns(ws_reg, min_width=13, max_width=32)

    # ------------------------------------------------------------------
    # SHEET 11: Jan 2027 Cost Normalisation (INDEX/MATCH — zero XLOOKUP)
    # ------------------------------------------------------------------
    ws_norm = sheets["Jan 2027 Cost Normalisation"]
    add_title_banner(
        ws_norm,
        "COST NORMALISATION ENGINE (WPI & CPWD INDICES)",
        f"Real rows normalized to {period_label}; dummy rows retained on 2027-01 placeholder. Uses INDEX/MATCH (zero XLOOKUP #NAME? risk).",
        13,
    )

    # Table A: Index Lookup Table
    ws_norm.merge_cells("A4:E4")
    ws_norm["A4"] = "1. COST INDICES LOOKUP TABLE (PLACEHOLDER TEST SERIES — REPLACE WITH OFFICIAL OEA / CPWD)"
    ws_norm["A4"].font = FONT_SECTION
    ws_norm["A4"].fill = FILL_SUBHEADER
    ws_norm["A4"].alignment = Alignment(horizontal="left", vertical="center", indent=1)
    ws_norm.row_dimensions[4].height = 22
    style_header_row(
        ws_norm,
        5,
        ["Lookup Key", "Index Type", "Year-Month", "Index Value", "Source Reference"],
    )

    for idx, ix in enumerate(indices):
        r = norm_idx_start + idx
        vals = [
            f'=B{r}&"|"&C{r}',
            ix["index_type"],
            ix["year_month"],
            ix["index_value"],
            ix["source_ref"],
        ]
        for c_idx, val in enumerate(vals, start=1):
            ws_norm.cell(row=r, column=c_idx, value=val)
        apply_row_style(ws_norm, r, 5, is_zebra=(idx % 2 == 1))
        ws_norm.cell(row=r, column=1).alignment = ALIGN_CENTER
        ws_norm.cell(row=r, column=2).alignment = ALIGN_CENTER
        ws_norm.cell(row=r, column=3).alignment = ALIGN_CENTER
        ws_norm.cell(row=r, column=4).number_format = FMT_INDEX
        ws_norm.cell(row=r, column=4).alignment = ALIGN_RIGHT

    # Table B: Project Escalation Schedule
    ws_norm.merge_cells(f"A{norm_proj_header_row - 1}:M{norm_proj_header_row - 1}")
    sec_b = ws_norm[f"A{norm_proj_header_row - 1}"]
    sec_b.value = "2. PROJECT NORMALIZATION SCHEDULE TO JANUARY 2027 (LIVE INDEX/MATCH FORMULAS)"
    sec_b.font = FONT_SECTION
    sec_b.fill = FILL_SUBHEADER
    sec_b.alignment = Alignment(horizontal="left", vertical="center", indent=1)
    ws_norm.row_dimensions[norm_proj_header_row - 1].height = 22

    norm_headers = [
        "Project ID",                  # A
        "Project Name",                # B
        "Index Type",                  # C
        "Price Level (YYYY-MM)",       # D
        "Base Cost (₹ Cr)",            # E
        "Original Index",              # F (INDEX/MATCH)
        "Jan 2027 Index",              # G (INDEX/MATCH)
        "Escalation Factor",           # H (=G/F)
        "Norm Jan 2027 Cost (₹ Cr)",   # I (=E*H)
        "Primary Qty",                 # J
        "Unit Cost Orig (₹ Cr/u)",     # K (=E/J)
        "Unit Cost Jan 2027 (₹ Cr/u)", # L (=I/J)
        "DB Audit Check (₹ Cr)",       # M (=I - db_norm)
    ]
    style_header_row(ws_norm, norm_proj_header_row, norm_headers)

    for idx, p in enumerate(projects):
        r = norm_proj_start + idx
        mr = master_row_map[p["project_id"]]
        amber = is_amber_project(p)
        vals = [
            f"='Master Project Register'!A{mr}",
            f"='Master Project Register'!B{mr}",
            f"='Master Project Register'!T{mr}",
            f"='Master Project Register'!S{mr}",
            f"='Master Project Register'!R{mr}",
            f'=INDEX($D${norm_idx_start}:$D${norm_idx_end},MATCH(C{r}&"|"&D{r},$A${norm_idx_start}:$A${norm_idx_end},0))',
            f'=INDEX($D${norm_idx_start}:$D${norm_idx_end},MATCH(C{r}&"|"&IF(\'Master Project Register\'!AP{mr}="Yes","2027-01","{target_period}"),$A${norm_idx_start}:$A${norm_idx_end},0))',
            f"=IFERROR(G{r}/F{r},0)",
            f"=E{r}*H{r}",
            f"='Master Project Register'!Z{mr}",
            f"=IFERROR(E{r}/J{r},0)",
            f"=IFERROR(I{r}/J{r},0)",
            f"=ROUND(I{r}-{p['normalized_jan2027_cost_cr']:.4f},4)",
        ]
        for c_idx, val in enumerate(vals, start=1):
            ws_norm.cell(row=r, column=c_idx, value=val)
        apply_row_style(ws_norm, r, len(norm_headers), is_amber=amber, is_zebra=(idx % 2 == 1))
        for c_idx in (1, 3, 4):
            ws_norm.cell(row=r, column=c_idx).alignment = ALIGN_CENTER
        for c_idx in (5, 9, 11, 12, 13):
            c = ws_norm.cell(row=r, column=c_idx)
            c.number_format = FMT_INR_CR
            c.alignment = ALIGN_RIGHT
        for c_idx in (6, 7):
            c = ws_norm.cell(row=r, column=c_idx)
            c.number_format = FMT_INDEX
            c.alignment = ALIGN_RIGHT
        ws_norm.cell(row=r, column=8).number_format = FMT_FACTOR
        ws_norm.cell(row=r, column=8).alignment = ALIGN_RIGHT
        ws_norm.cell(row=r, column=10).number_format = FMT_QTY
        ws_norm.cell(row=r, column=10).alignment = ALIGN_RIGHT

    ws_norm.freeze_panes = "C6"
    ws_norm.auto_filter.ref = f"A{norm_proj_header_row}:M{norm_proj_end}"
    auto_fit_columns(ws_norm, min_width=12, max_width=38)

    # ------------------------------------------------------------------
    # SHEET 12: Source Register & References
    # ------------------------------------------------------------------
    ws_src = sheets["Source Register & References"]
    src_headers = [
        "Source ID",
        "Document Title",
        "Issuing Agency",
        "Page / Table Ref",
        "Source URL",
        "Reliability Grade",
        "Projects Linked",
    ]
    add_title_banner(
        ws_src,
        "SOURCE REGISTER & DATA GOVERNANCE REFERENCES",
        "Grade A: Official DPR/BOQ/LoA/Completion | Grade B: Official Agency Report | Grade C: Credible Secondary | Grade D: Unverified (amber)",
        len(src_headers),
    )
    style_header_row(ws_src, 4, src_headers)
    for idx, s in enumerate(sources):
        r = 5 + idx
        amber = s["reliability_grade"] == "D"
        vals = [
            s["source_id"],
            s["document_title"],
            s["issuing_agency"],
            s["page_table_ref"],
            s["source_url"] or "N/A (Local/Offline)",
            s["reliability_grade"],
            f"=COUNTIF('Master Project Register'!$AR${master_start}:$AR${master_end},A{r})",
        ]
        for c_idx, val in enumerate(vals, start=1):
            ws_src.cell(row=r, column=c_idx, value=val)
        apply_row_style(ws_src, r, len(src_headers), is_amber=amber, is_zebra=(idx % 2 == 1))
        ws_src.cell(row=r, column=1).alignment = ALIGN_CENTER
        ws_src.cell(row=r, column=6).alignment = ALIGN_CENTER
        ws_src.cell(row=r, column=7).alignment = ALIGN_CENTER
        ws_src.cell(row=r, column=7).number_format = FMT_INT
    ws_src.freeze_panes = "B5"
    ws_src.auto_filter.ref = f"A4:G{max(4 + len(sources), 4)}"
    auto_fit_columns(ws_src, min_width=14, max_width=48)

    # ------------------------------------------------------------------
    # SHEET 13: Methodology & Assumptions
    # ------------------------------------------------------------------
    ws_meth = sheets["Methodology & Assumptions"]
    add_title_banner(
        ws_meth,
        "METHODOLOGY, SCOPE NORMALIZATION & DATA GOVERNANCE ASSUMPTIONS",
        f"TenderIndex Workbook | Generated: {generated_ts} | Base Price Level: January 2027",
        2,
    )
    style_header_row(ws_meth, 4, ["Topic", "Specification / Rule Applied"])
    meth_rows = [
        ("Single Source of Truth", f"SQLite database: {db_path.name} (4 normalized tables: sources, cost_indices, projects, component_breakdowns)."),
        ("Active Workbook Mode", mode_label),
        ("Base Price Level", "All historical project costs are normalized to January 2027 (2027-01) using sector-appropriate WPI or CPWD indices."),
        ("Base Cost Hierarchy", "Selection order per SPEC.md Section 8: (1) actual_completion_cost_cr -> (2) awarded_value_cr -> (3) original_est_cost_cr."),
        ("Normalization Formula", "normalized_jan2027_cost_cr = base_cost_cr * (jan2027_index_value / original_index_value)."),
        ("Unit Cost Formula", "unit_cost_jan2027 = normalized_jan2027_cost_cr / primary_quantity."),
        ("Index Compatibility", "Uses INDEX/MATCH with helper key 'IndexType|YYYY-MM' (no XLOOKUP), and COUNTIFS/AVERAGEIFS/MIN/MAX/MEDIAN/PERCENTILE (no CSE array formulas or MINIFS/MAXIFS) so Excel 2010–365 and LibreOffice Calc evaluate zero #NAME? errors."),
        ("Index Data Status", "data/cost_indices.csv currently holds PLACEHOLDER test indices for formula verification. Replace with official OEA/DPIIT WPI and CPWD BCI values before live bid decisions."),
        ("Dummy Data Status", "data/seed_dummy_data.json contains 5 synthetic test projects (is_dummy = 1). In production mode (v_benchmark_projects), dummy rows are strictly excluded from benchmark statistics."),
        ("Reliability Grades", "A = Official DPR/BOQ/LoA/Audited Completion; B = Official Agency Reports; C = Credible Secondary Publications; D = Unverified Estimates (highlighted in amber and excluded from all benchmark statistics)."),
        ("Mandatory Companion Metrics", "Tunnelling distinguishes route km, individual bore km, and total constructed tunnel km. Pumping stations require pumping_head_m alongside capacity_mld. Hydropower/PSP record installed_capacity_mw."),
        ("Scope Separation", "Civil, E&M, Trackwork, S&T, Land Acquisition, Utility Shifting, Taxes/GST, IDC, and General Charges/Contingencies are tagged explicitly to avoid apples-to-oranges averaging."),
    ]
    for idx, (topic, desc) in enumerate(meth_rows):
        r = 5 + idx
        c1 = ws_meth.cell(row=r, column=1, value=topic)
        c2 = ws_meth.cell(row=r, column=2, value=desc)
        fill = FILL_ZEBRA if idx % 2 == 1 else FILL_WHITE
        c1.fill = fill
        c2.fill = fill
        c1.font = FONT_BODY_BOLD
        c2.font = FONT_BODY
        c1.border = CELL_BORDER
        c2.border = CELL_BORDER
        c1.alignment = ALIGN_LEFT
        c2.alignment = ALIGN_LEFT
        ws_meth.row_dimensions[r].height = 30
    ws_meth.column_dimensions["A"].width = 28
    ws_meth.column_dimensions["B"].width = 96
    ws_meth.freeze_panes = "A5"

    # ------------------------------------------------------------------
    # SHEET 14: L1 Bid Intelligence (optional bid_submissions; never fabricated)
    # ------------------------------------------------------------------
    ws_bids = sheets["L1 Bid Intelligence"]
    bid_headers = [
        "Project ID",
        "Project Name",
        "Category",
        "Bid Rank",
        "Bidder Name",
        "Quoted Cost (₹ Cr)",
        "% Diff vs Est.",
        "Bid Status",
        "Bid Date",
        "Awarded Anchor (₹ Cr)",
        "Source URL",
    ]
    add_title_banner(
        ws_bids,
        "COMPETITIVE BID INTELLIGENCE (L1 / L2 / L3 SUBMISSIONS)",
        f"TenderIndex Workbook | Generated: {generated_ts} | awarded_value_cr remains the normalization anchor; bids display 'Not recorded' when absent.",
        len(bid_headers),
    )
    style_header_row(ws_bids, 4, bid_headers)

    bids_by_proj: dict[str, list[dict[str, Any]]] = {}
    for b in bids:
        bids_by_proj.setdefault(b["project_id"], []).append(b)

    bid_row_idx = 5
    for idx, p in enumerate(projects):
        p_bids = bids_by_proj.get(p["project_id"], [])
        amber = is_amber_project(p)
        if not p_bids:
            vals = [
                p["project_id"],
                p["project_name"],
                p["category"],
                "Not recorded",
                "Not recorded",
                None,
                None,
                "Not recorded",
                "Not recorded",
                p.get("awarded_value_cr"),
                "Not recorded",
            ]
            for c_idx, val in enumerate(vals, start=1):
                ws_bids.cell(row=bid_row_idx, column=c_idx, value=val)
            apply_row_style(ws_bids, bid_row_idx, len(bid_headers), is_amber=amber, is_zebra=(idx % 2 == 1))
            ws_bids.cell(row=bid_row_idx, column=4).alignment = ALIGN_CENTER
            ws_bids.cell(row=bid_row_idx, column=8).alignment = ALIGN_CENTER
            ws_bids.cell(row=bid_row_idx, column=9).alignment = ALIGN_CENTER
            ws_bids.cell(row=bid_row_idx, column=10).number_format = FMT_INR_CR
            ws_bids.cell(row=bid_row_idx, column=10).alignment = ALIGN_RIGHT
            bid_row_idx += 1
        else:
            for b in p_bids:
                pct_val = (b["pct_diff_vs_est"] / 100.0) if b.get("pct_diff_vs_est") is not None else None
                vals = [
                    p["project_id"],
                    p["project_name"],
                    p["category"],
                    b["bid_rank"],
                    b["bidder_name"],
                    b["quoted_cost_cr"],
                    pct_val,
                    b["bid_status"],
                    b.get("bid_date") or "Not recorded",
                    p.get("awarded_value_cr"),
                    b.get("source_url") or "",
                ]
                for c_idx, val in enumerate(vals, start=1):
                    ws_bids.cell(row=bid_row_idx, column=c_idx, value=val)
                apply_row_style(ws_bids, bid_row_idx, len(bid_headers), is_amber=amber, is_zebra=(idx % 2 == 1))
                ws_bids.cell(row=bid_row_idx, column=4).alignment = ALIGN_CENTER
                ws_bids.cell(row=bid_row_idx, column=6).number_format = FMT_INR_CR
                ws_bids.cell(row=bid_row_idx, column=6).alignment = ALIGN_RIGHT
                ws_bids.cell(row=bid_row_idx, column=7).number_format = FMT_PCT
                ws_bids.cell(row=bid_row_idx, column=7).alignment = ALIGN_RIGHT
                ws_bids.cell(row=bid_row_idx, column=8).alignment = ALIGN_CENTER
                ws_bids.cell(row=bid_row_idx, column=9).alignment = ALIGN_CENTER
                ws_bids.cell(row=bid_row_idx, column=10).number_format = FMT_INR_CR
                ws_bids.cell(row=bid_row_idx, column=10).alignment = ALIGN_RIGHT
                bid_row_idx += 1

    ws_bids.freeze_panes = "B5"
    ws_bids.auto_filter.ref = f"A4:{get_column_letter(len(bid_headers))}{max(bid_row_idx - 1, 4)}"
    auto_fit_columns(ws_bids, min_width=13, max_width=40)

    # Save workbook
    output_path.parent.mkdir(parents=True, exist_ok=True)
    wb.save(str(output_path))
    print(f"Workbook generated: {output_path}")
    print(f"Sheets ({len(wb.sheetnames)}): {', '.join(wb.sheetnames)}")
    print(f"Mode: {mode} ({view_name}) | Projects: {len(projects)} | Eligible: {len(eligible_projects)}")


def main() -> int:
    parser = argparse.ArgumentParser(
        description="Generate 13-sheet TenderIndex Excel workbook with live formulas."
    )
    parser.add_argument("--db", type=Path, default=DEFAULT_DB)
    parser.add_argument("--output", type=Path, default=DEFAULT_OUTPUT)
    parser.add_argument(
        "--mode",
        choices=("qa", "prod"),
        default="qa",
        help="'qa' uses v_qa_benchmark_projects (tests Sheet 10 with verified dummy data); 'prod' uses v_benchmark_projects.",
    )
    parser.add_argument(
        "--target-period",
        default="2026-04",
        help="Target normalization anchor YYYY-MM present in cost_indices (default: 2026-04, latest direct Base 2011-12 WPI).",
    )
    args = parser.parse_args()
    build_workbook(args.db, args.output, mode=args.mode, target_period=args.target_period)
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
