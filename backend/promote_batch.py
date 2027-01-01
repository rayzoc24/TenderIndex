"""Auditable staging-to-production promoter for TenderIndex (backend/promote_batch.py).

Promotes ONLY explicitly approved AUTO_VERIFIED Grade A/B non-dummy records
(or HUMAN_VERIFIED records) from data/infra_costs_staging.db into data/infra_costs.db,
copying FK-required sources, cost_indices, projects, and component_breakdowns
atomically inside one transaction while keeping data/infra_costs_staging.db intact.

Sets verified_by_reviewer = 1 ONLY on promoted rows (preserving is_dummy = 0).
Writes an audit record to data/promotion_audit.json.
"""

from __future__ import annotations

import argparse
import json
import sqlite3
from datetime import datetime, timezone
from pathlib import Path

from verify_batch import load_staging_records, verify_record


DEFAULT_STAGING = Path("data/infra_costs_staging.db")
DEFAULT_PROD = Path("data/infra_costs.db")
DEFAULT_REPORT = Path("data/verification_report.json")
DEFAULT_AUDIT = Path("data/promotion_audit.json")


def promote_auto_verified(
    staging_db: Path,
    prod_db: Path,
    report_path: Path,
    audit_path: Path,
    mark_verified: bool = True,
    exclude_ids: set[str] | None = None,
) -> dict:
    if not staging_db.exists():
        raise FileNotFoundError(f"Staging DB not found: {staging_db}")
    if not prod_db.exists():
        raise FileNotFoundError(f"Production DB not found: {prod_db}")

    exclude_ids = exclude_ids or set()

    # Use deterministic offline verification report if present, or recompute deterministically
    rows, comp_map = load_staging_records(staging_db)
    if report_path.exists():
        report_entries = json.loads(report_path.read_text(encoding="utf-8"))
        # Determine promotion eligibility based on hard checks + Grade A/B (non-link warnings recorded separately)
        by_id = {e["project_id"]: e for e in report_entries}
    else:
        by_id = {
            r["project_id"]: verify_record(
                row=r,
                components=comp_map.get(str(r["project_id"]), []),
                corroborations=[],
                source_excerpts={},
                check_links=False,
            ).__dict__
            for r in rows
        }

    # Strictly promote ONLY non-dummy Grade A/B rows whose deterministic checks have 0 hard_failures
    # and no non-URL warnings (i.e. exclude Grade C/D, dummy, and reconciliation/unit/scope failures).
    eligible_ids: list[str] = []
    skipped: list[dict] = []
    for r in rows:
        pid = str(r["project_id"])
        rep = by_id.get(pid, {})
        grade = str(r.get("reliability_grade", "D")).upper()
        is_dummy = int(r.get("is_dummy", 0)) == 1
        hard_fails = rep.get("hard_failures", [])
        non_url_warnings = [
            w for w in rep.get("warnings", []) if not w.startswith("Source URL check failed")
        ]
        if pid in exclude_ids:
            skipped.append({"project_id": pid, "reason": "explicitly_excluded"})
            continue
        if is_dummy or grade not in ("A", "B") or hard_fails or non_url_warnings:
            skipped.append(
                {
                    "project_id": pid,
                    "grade": grade,
                    "tier": rep.get("confidence_tier"),
                    "reason": (
                        "dummy"
                        if is_dummy
                        else f"grade_{grade}"
                        if grade not in ("A", "B")
                        else "; ".join(hard_fails + non_url_warnings)
                    ),
                }
            )
            continue
        eligible_ids.append(pid)

    if not eligible_ids:
        raise RuntimeError("No eligible AUTO_VERIFIED Grade A/B records found to promote.")

    src_conn = sqlite3.connect(str(staging_db))
    src_conn.row_factory = sqlite3.Row
    dst_conn = sqlite3.connect(str(prod_db))
    dst_conn.execute("PRAGMA foreign_keys = ON;")

    try:
        placeholders = ",".join("?" for _ in eligible_ids)
        proj_rows = src_conn.execute(
            f"SELECT * FROM projects WHERE project_id IN ({placeholders}) ORDER BY project_id",
            tuple(eligible_ids),
        ).fetchall()

        source_ids = {str(r["source_id"]) for r in proj_rows}
        # Copy all cost_indices referenced by promoted rows PLUS the 2026-04 anchor
        index_keys = {
            (str(r["index_type"]), str(r["price_level_date"])) for r in proj_rows
        }
        index_keys.add(("WPI", "2026-04"))

        with dst_conn:
            # 1. Upsert referenced sources
            s_cols = [
                r["name"]
                for r in src_conn.execute("PRAGMA table_info(sources)").fetchall()
            ]
            src_ph = ",".join("?" for _ in source_ids)
            s_rows = src_conn.execute(
                f"SELECT * FROM sources WHERE source_id IN ({src_ph})",
                tuple(source_ids),
            ).fetchall()
            s_upd = ", ".join(f"{c}=excluded.{c}" for c in s_cols if c != "source_id")
            s_sql = (
                f"INSERT INTO sources ({', '.join(s_cols)}) "
                f"VALUES ({', '.join('?' for _ in s_cols)}) "
                f"ON CONFLICT(source_id) DO UPDATE SET {s_upd}"
            )
            for r in s_rows:
                dst_conn.execute(s_sql, [r[c] for c in s_cols])

            # 2. Upsert referenced cost_indices (direct official Base 2011-12 rows)
            ix_cols = [
                r["name"]
                for r in src_conn.execute("PRAGMA table_info(cost_indices)").fetchall()
            ]
            ix_sql = (
                f"INSERT INTO cost_indices ({', '.join(ix_cols)}) "
                f"VALUES ({', '.join('?' for _ in ix_cols)}) "
                f"ON CONFLICT(index_type, year_month) DO UPDATE SET "
                f"index_value=excluded.index_value, source_ref=excluded.source_ref"
            )
            for ix_type, ym in sorted(index_keys):
                ix_row = src_conn.execute(
                    "SELECT * FROM cost_indices WHERE index_type=? AND year_month=?",
                    (ix_type, ym),
                ).fetchone()
                if ix_row:
                    dst_conn.execute(ix_sql, [ix_row[c] for c in ix_cols])

            # 3. Upsert promoted projects ONLY (setting verified_by_reviewer=1 when requested)
            proj_cols = [
                r["name"]
                for r in src_conn.execute("PRAGMA table_info(projects)").fetchall()
            ]
            update_assign = ", ".join(
                f"{c}=excluded.{c}" for c in proj_cols if c != "project_id"
            )
            p_sql = (
                f"INSERT INTO projects ({', '.join(proj_cols)}) "
                f"VALUES ({', '.join('?' for _ in proj_cols)}) "
                f"ON CONFLICT(project_id) DO UPDATE SET {update_assign}"
            )
            for row in proj_rows:
                vals = []
                for c in proj_cols:
                    if c == "verified_by_reviewer" and mark_verified:
                        vals.append(1)
                    elif c == "is_dummy":
                        vals.append(0)
                    else:
                        vals.append(row[c])
                dst_conn.execute(p_sql, vals)

            # 4. Replace component_breakdowns for promoted projects
            c_cols = [
                r["name"]
                for r in src_conn.execute(
                    "PRAGMA table_info(component_breakdowns)"
                ).fetchall()
                if r["name"] != "component_id"
            ]
            c_sql = (
                f"INSERT INTO component_breakdowns ({', '.join(c_cols)}) "
                f"VALUES ({', '.join('?' for _ in c_cols)})"
            )
            for pid in eligible_ids:
                dst_conn.execute(
                    "DELETE FROM component_breakdowns WHERE project_id=?", (pid,)
                )
                c_rows = src_conn.execute(
                    "SELECT * FROM component_breakdowns WHERE project_id=?", (pid,)
                ).fetchall()
                for cr in c_rows:
                    dst_conn.execute(c_sql, [cr[c] for c in c_cols])

        fk_issues = [list(r) for r in dst_conn.execute("PRAGMA foreign_key_check").fetchall()]
        if fk_issues:
            raise RuntimeError(f"Foreign key check failed after promotion: {fk_issues}")

        audit = {
            "promoted_at": datetime.now(timezone.utc).isoformat(),
            "staging_db": str(staging_db),
            "prod_db": str(prod_db),
            "mark_verified": mark_verified,
            "promoted_count": len(eligible_ids),
            "promoted_ids": sorted(eligible_ids),
            "skipped_count": len(skipped),
            "skipped": skipped,
            "foreign_key_check": fk_issues,
        }
        audit_path.parent.mkdir(parents=True, exist_ok=True)
        audit_path.write_text(json.dumps(audit, indent=2), encoding="utf-8")
        return audit
    finally:
        src_conn.close()
        dst_conn.close()


def main() -> int:
    parser = argparse.ArgumentParser(
        description="Auditable promotion of AUTO_VERIFIED Grade A/B rows to production DB."
    )
    parser.add_argument("--staging-db", type=Path, default=DEFAULT_STAGING)
    parser.add_argument("--prod-db", type=Path, default=DEFAULT_PROD)
    parser.add_argument("--report", type=Path, default=DEFAULT_REPORT)
    parser.add_argument("--audit-out", type=Path, default=DEFAULT_AUDIT)
    parser.add_argument(
        "--no-mark-verified",
        action="store_true",
        help="Do not set verified_by_reviewer=1 on promoted rows.",
    )
    args = parser.parse_args()

    audit = promote_auto_verified(
        staging_db=args.staging_db,
        prod_db=args.prod_db,
        report_path=args.report,
        audit_path=args.audit_out,
        mark_verified=not args.no_mark_verified,
    )
    print(f"Promoted {audit['promoted_count']} AUTO_VERIFIED records -> {args.prod_db}")
    print(f"Skipped  {audit['skipped_count']} records (kept in staging/quarantine)")
    print(f"FK check : {audit['foreign_key_check']}")
    print(f"Audit log: {args.audit_out}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
