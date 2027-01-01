"""Export a read-only JSON snapshot + Excel copy into web/public/ for Vercel deployment.

Never modifies data/infra_costs.db. Allows the Next.js dashboard to run cleanly
on Vercel (even when Root Directory is `web/` or on Node 20/22 without node:sqlite).
"""

from __future__ import annotations

import json
import shutil
import sqlite3
from datetime import datetime, timezone
from pathlib import Path

REPO_ROOT = Path(__file__).resolve().parent.parent
DB_PATH = REPO_ROOT / "data" / "infra_costs.db"
VERIFY_REPORT = REPO_ROOT / "data" / "verification_report.json"
VERIFY_REPORT_B3 = REPO_ROOT / "data" / "verification_report_batch3.json"
PROMO_AUDIT = REPO_ROOT / "data" / "promotion_audit.json"
EXCEL_SRC = REPO_ROOT / "exports" / "India_Infra_Cost_Benchmarks_Jan2027.xlsx"

WEB_DATA_DIR = REPO_ROOT / "web" / "public" / "data"
WEB_EXCEL_DIR = REPO_ROOT / "web" / "public" / "exports"


def main() -> int:
    if not DB_PATH.exists():
        raise FileNotFoundError(f"SQLite DB not found: {DB_PATH}")

    # Load confidence tier metadata from latest verification report & promotion audit
    verify_map: dict[str, dict] = {}
    for rep_path in (VERIFY_REPORT, VERIFY_REPORT_B3):
        if rep_path.exists():
            for entry in json.loads(rep_path.read_text(encoding="utf-8")):
                verify_map[entry["project_id"]] = entry

    auto_promoted: set[str] = set()
    if PROMO_AUDIT.exists():
        audit = json.loads(PROMO_AUDIT.read_text(encoding="utf-8"))
        auto_promoted.update(audit.get("promoted_ids", []))

    # Strictly read-only SQLite URI connection
    conn = sqlite3.connect(f"file:{DB_PATH.as_posix()}?mode=ro", uri=True)
    conn.row_factory = sqlite3.Row
    try:
        proj_rows = [
            dict(r)
            for r in conn.execute(
                """
                SELECT p.*,
                       s.document_title,
                       s.issuing_agency,
                       s.source_url,
                       s.page_table_ref
                FROM projects p
                JOIN sources s ON s.source_id = p.source_id
                ORDER BY p.category, p.project_id
                """
            ).fetchall()
        ]
        comp_rows = [
            dict(r)
            for r in conn.execute(
                "SELECT * FROM component_breakdowns ORDER BY project_id, component_id"
            ).fetchall()
        ]
        index_rows = [
            dict(r)
            for r in conn.execute(
                "SELECT index_type, year_month, index_value, source_ref FROM cost_indices ORDER BY index_type, year_month"
            ).fetchall()
        ]
        has_bids_table = conn.execute(
            "SELECT 1 FROM sqlite_master WHERE type='table' AND name='bid_submissions'"
        ).fetchone()
        bid_rows = (
            [
                dict(r)
                for r in conn.execute(
                    "SELECT * FROM bid_submissions ORDER BY project_id, bid_rank, bid_id"
                ).fetchall()
            ]
            if has_bids_table
            else []
        )
    finally:
        conn.close()

    by_project: dict[str, list[dict]] = {}
    for c in comp_rows:
        by_project.setdefault(c["project_id"], []).append(c)

    bids_by_project: dict[str, list[dict]] = {}
    for b in bid_rows:
        bids_by_project.setdefault(b["project_id"], []).append(b)

    projects = []
    for p in proj_rows:
        pid = p["project_id"]
        rep = verify_map.get(pid)
        if p["is_dummy"] == 1 or p["reliability_grade"] == "D":
            tier = "QUARANTINED"
        elif rep and rep.get("confidence_tier"):
            tier = rep["confidence_tier"]
        elif p["verified_by_reviewer"] == 1:
            tier = "AUTO_VERIFIED" if pid in auto_promoted else "HUMAN_VERIFIED"
        else:
            tier = "NEEDS_REVIEW"

        p["confidence_tier"] = tier
        p["verification_warnings"] = list(rep.get("warnings", [])) if rep else []
        p["components"] = by_project.get(pid, [])
        p["bids"] = bids_by_project.get(pid, [])
        projects.append(p)

    payload = {
        "projects": projects,
        "indices": index_rows,
        "generatedAt": datetime.now(timezone.utc).isoformat(),
        "dbPath": "web/public/data/snapshot.json",
    }

    WEB_DATA_DIR.mkdir(parents=True, exist_ok=True)
    snap_path = WEB_DATA_DIR / "snapshot.json"
    snap_path.write_text(json.dumps(payload, indent=2, ensure_ascii=False), encoding="utf-8")

    excel_copied = False
    if EXCEL_SRC.exists():
        WEB_EXCEL_DIR.mkdir(parents=True, exist_ok=True)
        shutil.copy2(EXCEL_SRC, WEB_EXCEL_DIR / EXCEL_SRC.name)
        excel_copied = True

    prod_count = sum(
        1
        for p in projects
        if p["is_dummy"] == 0
        and p["verified_by_reviewer"] == 1
        and p["reliability_grade"] in ("A", "B", "C")
    )
    print(f"Snapshot exported : {snap_path} ({len(projects)} total, {prod_count} PROD eligible)")
    print(f"Excel mirrored    : {excel_copied} -> {WEB_EXCEL_DIR / EXCEL_SRC.name}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
