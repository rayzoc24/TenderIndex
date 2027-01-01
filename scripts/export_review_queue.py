"""Export ONLY NEEDS_REVIEW / flagged records into web/src/generated/review_queue.json.

Strictly read-only against SQLite (?mode=ro). Never modifies data/infra_costs.db
or data/infra_costs_staging.db.
"""

from __future__ import annotations

import json
import sqlite3
from datetime import datetime, timezone
from pathlib import Path

REPO_ROOT = Path(__file__).resolve().parent.parent
STAGING_DB = REPO_ROOT / "data" / "infra_costs_staging.db"
PROD_DB = REPO_ROOT / "data" / "infra_costs.db"
REPORT_B3 = REPO_ROOT / "data" / "verification_report_batch3.json"
REPORT_LEGACY = REPO_ROOT / "data" / "verification_report.json"
APPROVALS_PATH = REPO_ROOT / "data" / "approvals.json"
OUT_PATH = REPO_ROOT / "web" / "src" / "generated" / "review_queue.json"


def build_why_flagged(row: dict, rep: dict) -> str:
    reasons: list[str] = []
    if row["reliability_grade"] == "C":
        reasons.append("Grade C secondary source (needs primary LoA / DPR confirmation).")
    elif row["reliability_grade"] == "D":
        reasons.append("Grade D unverified estimate (excluded from benchmarks).")
    for w in rep.get("warnings", []):
        if w and w not in reasons:
            reasons.append(w)
    for f in rep.get("hard_failures", []):
        if f and f not in reasons:
            reasons.append(f"Hard check: {f}")
    if row["project_id"].startswith("TI-WTR-BOM-00") and row["project_id"] != "TI-WTR-BOM-008":
        reasons.append("Multi-year O&M bundled inside headline DBO bid value; verify Capex vs O&M split.")
    if row["project_id"] == "TI-WTR-BOM-008":
        reasons.append("Verify Welspun BSE/NSE filing or BMC LoA to confirm D&B Capex vs 15-yr O&M split.")
    if row["project_id"] == "TI-PSP-AP-007":
        reasons.append("Cost excludes IDC; confirm exact DPR price-level month from PDF.")
    if row["project_id"] == "TI-PMP-BOM-008":
        reasons.append("Confirm final Dec 2025 MCGM LoA (₹940 Cr est. vs ₹1,844.81 Cr evaluation) and 24 mwc TDH.")
    return " ".join(reasons) if reasons else "Flagged by automated confidence gate for manual review."


def build_scope_warning(row: dict) -> str:
    parts: list[str] = []
    if row["sub_category"] and "pumping" in row["sub_category"].lower():
        if row["pumping_head_m"]:
            parts.append(f"Hydraulic TDH = {row['pumping_head_m']:.1f} mwc (not excavation depth)")
        else:
            parts.append("Missing hydraulic TDH (pumping_head_m)")
    ex = str(row["scope_exclusions"] or "").strip()
    if ex:
        parts.append(ex)
    return " · ".join(parts) if parts else "Verify scope inclusions/exclusions against primary LoA/DPR."


def main() -> int:
    report_path = REPORT_B3 if REPORT_B3.exists() else REPORT_LEGACY
    if not report_path.exists():
        raise FileNotFoundError(f"Verification report not found: {report_path}")
    if not STAGING_DB.exists():
        raise FileNotFoundError(f"Staging DB not found: {STAGING_DB}")

    report_entries = json.loads(report_path.read_text(encoding="utf-8"))
    rep_map = {e["project_id"]: e for e in report_entries}

    # Counts from prod DB (Published)
    published_count = 0
    if PROD_DB.exists():
        pconn = sqlite3.connect(f"file:{PROD_DB.as_posix()}?mode=ro", uri=True)
        try:
            published_count = int(
                pconn.execute("SELECT COUNT(*) FROM v_benchmark_projects").fetchone()[0]
            )
        finally:
            pconn.close()

    # Read staging rows read-only
    sconn = sqlite3.connect(f"file:{STAGING_DB.as_posix()}?mode=ro", uri=True)
    sconn.row_factory = sqlite3.Row
    try:
        rows = [
            dict(r)
            for r in sconn.execute(
                """
                SELECT p.*, s.document_title, s.issuing_agency, s.source_url, s.page_table_ref
                FROM projects p
                JOIN sources s ON s.source_id = p.source_id
                ORDER BY p.category, p.project_id
                """
            ).fetchall()
        ]
    finally:
        sconn.close()

    auto_verified = sum(1 for e in report_entries if e.get("confidence_tier") == "AUTO_VERIFIED")
    needs_review_count = sum(1 for e in report_entries if e.get("confidence_tier") == "NEEDS_REVIEW")
    quarantined_count = sum(1 for e in report_entries if e.get("confidence_tier") == "QUARANTINED")

    items = []
    for r in rows:
        rep = rep_map.get(r["project_id"], {})
        tier = rep.get("confidence_tier", "NEEDS_REVIEW")
        if tier not in ("NEEDS_REVIEW", "QUARANTINED"):
            continue
        items.append(
            {
                "project_id": r["project_id"],
                "project_name": r["project_name"],
                "city": r["city"],
                "state": r["state"],
                "region": r["region"],
                "category": r["category"],
                "sub_category": r["sub_category"],
                "project_stage": r["project_stage"],
                "price_level_date": r["price_level_date"],
                "base_cost_cr": r["base_cost_cr"],
                "norm_cost_cr": r["normalized_jan2027_cost_cr"],
                "unit_rate_norm": r["unit_cost_jan2027"],
                "benchmark_unit": r["benchmark_unit"],
                "primary_quantity": r["primary_quantity"],
                "pumping_head_m": r["pumping_head_m"],
                "capacity_mld": r["capacity_mld"],
                "installed_capacity_mw": r["installed_capacity_mw"],
                "source_grade": r["reliability_grade"],
                "confidence_tier": tier,
                "source_id": r["source_id"],
                "document_title": r["document_title"],
                "issuing_agency": r["issuing_agency"],
                "source_url": r["source_url"],
                "scope_warning": build_scope_warning(r),
                "why_flagged": build_why_flagged(r, rep),
            }
        )

    payload = {
        "generated_at": datetime.now(timezone.utc).isoformat(),
        "report_source": report_path.name,
        "summary": {
            "published_prod": published_count,
            "auto_verified_staging": auto_verified,
            "needs_review": needs_review_count,
            "quarantined": quarantined_count,
            "staging_total": len(rows),
        },
        "items": items,
    }

    OUT_PATH.parent.mkdir(parents=True, exist_ok=True)
    OUT_PATH.write_text(json.dumps(payload, indent=2, ensure_ascii=False), encoding="utf-8")

    # Initialize empty data/approvals.json if missing so local/GitHub API has a clean target
    if not APPROVALS_PATH.exists():
        APPROVALS_PATH.write_text(json.dumps({"decisions": {}}, indent=2), encoding="utf-8")

    print(
        f"Review queue exported: {OUT_PATH} | flagged={len(items)} "
        f"(published={published_count}, auto_verified={auto_verified}, needs_review={needs_review_count})"
    )
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
