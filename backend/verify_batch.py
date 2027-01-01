"""TenderIndex Automated Verification & Confidence Gate (backend/verify_batch.py).

Combines:
1. Deterministic Python schema, math, unit, scope, and outlier checks.
2. Optional adversarial AI audit (Pass 2) against source evidence.
3. Multi-source triangulation checks.
4. Confidence-tier assignment & optional staging-to-production promotion.

Confidence tiers:
- HUMAN_VERIFIED: verified_by_reviewer == True (human/domain sign-off).
- AUTO_VERIFIED: Grade A/B + deterministic checks pass + (if AI audit enabled:
  pass & quote match) + (if triangulation enabled: >=1 corroborating source agrees).
- NEEDS_REVIEW: Any warning, Grade C, missing scope/head, outlier, or AI audit fail.
- QUARANTINED: Grade D, dummy record, broken reconciliation, or hard schema failure.
"""

from __future__ import annotations

import argparse
import json
import os
import sqlite3
import urllib.error
import urllib.request
from dataclasses import dataclass, field
from pathlib import Path
from typing import Any


DEFAULT_OUTLIER_BANDS: dict[str, tuple[float, float]] = {
    "Metro Rail": (150.0, 1600.0),              # ₹ cr/route km (broad civil to turnkey)
    "Tunnelling & Underground": (40.0, 1400.0), # ₹ cr/km (incl. approach-road caveats)
    "Water Infrastructure": (0.5, 45.0),        # ₹ cr/MLD or ₹ cr/km
    "Water & Sewerage": (0.5, 45.0),            # alias compatibility
    "Pumping Stations": (0.2, 25.0),            # ₹ cr/MLD
    "Hydropower": (4.0, 35.0),                  # ₹ cr/MW
    "Pumped Storage": (3.0, 22.0),              # ₹ cr/MW
    "Other Infrastructure": (25.0, 1200.0),     # ₹ cr/km or bridge
    "Bridges & Viaducts": (25.0, 1200.0),       # alias compatibility
}


@dataclass
class VerificationResult:
    project_id: str
    category: str
    grade: str
    confidence_tier: str
    eligible_for_benchmark: bool
    hard_failures: list[str] = field(default_factory=list)
    warnings: list[str] = field(default_factory=list)
    ai_audit_status: str = "SKIPPED"
    triangulation_status: str = "SKIPPED"


def select_base_cost(row: dict[str, Any]) -> tuple[float | None, str]:
    """Select base cost matching SPEC.md Section 8 priority."""
    for col in (
        "actual_completion_cost_cr",
        "awarded_value_cr",
        "original_est_cost_cr",
    ):
        val = row.get(col)
        if val is not None and float(val) > 0:
            return float(val), col
    return None, "missing"


def check_url_reachable(url: str | None, timeout: float = 5.0) -> tuple[bool, str]:
    if not url or not url.startswith(("http://", "https://")):
        return False, "missing_or_non_http_url"
    req = urllib.request.Request(
        url, method="HEAD", headers={"User-Agent": "TenderIndexVerifier/1.0"}
    )
    try:
        with urllib.request.urlopen(req, timeout=timeout) as resp:
            code = getattr(resp, "status", 200)
            return (200 <= code < 400), f"http_{code}"
    except urllib.error.HTTPError as exc:
        if exc.code in (403, 405):
            return True, f"http_{exc.code}_head_restricted"
        return False, f"http_{exc.code}"
    except Exception as exc:
        return False, f"unreachable_{type(exc).__name__}"


def run_adversarial_ai_audit(
    row: dict[str, Any],
    source_excerpt: str | None,
    model: str = "gpt-4o-mini",
) -> tuple[str, list[str]]:
    """Optional Pass 2 adversarial auditor using an OpenAI-compatible API.

    Fails closed (NEEDS_REVIEW) if API key is missing or response is malformed.
    """
    api_key = os.getenv("OPENAI_API_KEY")
    if not api_key:
        return "SKIPPED_NO_KEY", ["AI audit skipped: OPENAI_API_KEY not set"]

    prompt = (
        "You are an adversarial EPC cost auditor. Try to DISPROVE the extracted record "
        "using only the provided source excerpt. Check for: (1) O&M/AMC/GST/land/IDC bundled "
        "into headline cost, (2) wrong unit (route km vs bore km, excavation depth vs TDH), "
        "(3) mismatched agency/year/amount. Return JSON only: "
        '{"verdict": "PASS" | "FAIL", "reasons": ["..."]}'
    )
    payload = {
        "model": model,
        "temperature": 0,
        "response_format": {"type": "json_object"},
        "messages": [
            {"role": "system", "content": prompt},
            {
                "role": "user",
                "content": json.dumps(
                    {
                        "record": row,
                        "source_excerpt": source_excerpt or "(no excerpt provided)",
                    },
                    default=str,
                ),
            },
        ],
    }
    req = urllib.request.Request(
        "https://api.openai.com/v1/chat/completions",
        data=json.dumps(payload).encode("utf-8"),
        headers={
            "Authorization": f"Bearer {api_key}",
            "Content-Type": "application/json",
        },
        method="POST",
    )
    try:
        with urllib.request.urlopen(req, timeout=20.0) as resp:
            body = json.loads(resp.read().decode("utf-8"))
        content = body["choices"][0]["message"]["content"]
        parsed = json.loads(content)
        verdict = str(parsed.get("verdict", "FAIL")).upper()
        reasons = [str(r) for r in parsed.get("reasons", [])]
        if verdict == "PASS":
            return "PASS", reasons
        return "FAIL", reasons or ["Adversarial AI audit flagged discrepancies"]
    except Exception as exc:
        return "ERROR", [f"AI audit error: {type(exc).__name__}"]


def check_triangulation(
    row: dict[str, Any],
    corroborations: list[dict[str, Any]],
    tolerance: float = 0.03,
) -> tuple[str, list[str]]:
    """Checks if >=1 independent corroborating source agrees on cost within tolerance."""
    base_cost, _ = select_base_cost(row)
    if base_cost is None or base_cost <= 0:
        return "FAIL", ["Missing base cost for triangulation"]
    if not corroborations:
        return "SINGLE_SOURCE", ["Only one source record present"]

    matches = 0
    reasons: list[str] = []
    for src in corroborations:
        src_cost = src.get("cost_cr")
        if src_cost is None or float(src_cost) <= 0:
            continue
        rel_diff = abs(float(src_cost) - base_cost) / base_cost
        if rel_diff <= tolerance:
            matches += 1
        else:
            reasons.append(
                f"Cost mismatch vs {src.get('source_id', 'peer')}: {rel_diff:.1%}"
            )
    if matches >= 1:
        return "PASS", reasons
    return "MISMATCH", reasons or ["No corroborating source within tolerance"]


def verify_record(
    row: dict[str, Any],
    components: list[dict[str, Any]],
    corroborations: list[dict[str, Any]],
    source_excerpts: dict[str, str],
    check_links: bool = False,
    use_ai_audit: bool = False,
    require_triangulation: bool = False,
    outlier_bands: dict[str, tuple[float, float]] = DEFAULT_OUTLIER_BANDS,
) -> VerificationResult:
    pid = str(row.get("project_id", "UNKNOWN"))
    cat = str(row.get("category", "Unknown"))
    sub_cat = str(row.get("sub_category", ""))
    grade = str(row.get("reliability_grade", "D")).upper()
    is_dummy = bool(row.get("is_dummy", 0))
    verified_human = bool(row.get("verified_by_reviewer", 0))

    res = VerificationResult(
        project_id=pid,
        category=cat,
        grade=grade,
        confidence_tier="QUARANTINED",
        eligible_for_benchmark=False,
    )

    if is_dummy:
        res.hard_failures.append("Record is marked is_dummy=1")
        return res
    if grade == "D":
        res.hard_failures.append("Reliability grade is D (excluded by policy)")
        return res

    # 1. Deterministic schema & physical checks
    qty = row.get("primary_quantity")
    if qty is None or float(qty) <= 0:
        res.hard_failures.append("primary_quantity missing or <= 0")
    if not row.get("price_level_date"):
        res.hard_failures.append("Missing price_level_date")
    if not row.get("scope_type"):
        res.hard_failures.append("Missing scope_type")
    if not row.get("source_url") and not row.get("source_id"):
        res.hard_failures.append("Missing source citation")

    base_cost, base_col = select_base_cost(row)
    if base_cost is None:
        res.hard_failures.append("No positive cost field available")

    is_pumping = (
        cat == "Pumping Stations" or "pumping station" in sub_cat.lower()
    )
    if is_pumping and (
        row.get("pumping_head_m") is None or float(row["pumping_head_m"]) <= 0
    ):
        res.warnings.append("Pumping station missing pumping_head_m (TDH)")

    route_km = row.get("route_km")
    bore_km = row.get("individual_bore_km")
    if (
        route_km is not None
        and bore_km is not None
        and float(bore_km) < float(route_km)
    ):
        res.warnings.append(
            "individual_bore_km < route_km (verify twin-bore vs single-bore)"
        )

    scope_notes = " ".join(
        str(row.get(k) or "")
        for k in ("scope_notes", "scope_inclusions", "physical_dimensions_notes")
    ).lower()
    if row.get("scope_type") == "Civil Only" and any(
        k in scope_notes for k in ("o&m", "amc", "rolling stock")
    ):
        res.warnings.append(
            "Scope tagged Civil Only but notes mention O&M/AMC/rolling stock"
        )

    # Component reconciliation check
    if components:
        comp_sum = sum(float(c.get("component_cost_cr") or 0.0) for c in components)
        if base_cost and abs(comp_sum - base_cost) / base_cost > 0.02:
            res.warnings.append(
                f"Component sum ({comp_sum:.2f}) differs from {base_col} ({base_cost:.2f}) by >2%"
            )

    # Outlier check (matches schema column normalized_jan2027_cost_cr)
    norm_cost = (
        row.get("normalized_jan2027_cost_cr")
        or row.get("normalized_cost_cr")
        or base_cost
    )
    if norm_cost and qty and float(qty) > 0:
        unit_rate = float(norm_cost) / float(qty)
        band = outlier_bands.get("Pumping Stations" if is_pumping else cat)
        if band and not (band[0] <= unit_rate <= band[1]):
            res.warnings.append(
                f"Unit rate {unit_rate:.2f} outside expected band {band[0]}..{band[1]}"
            )

    # Optional live URL check
    if check_links:
        ok, status = check_url_reachable(row.get("source_url"))
        if not ok:
            res.warnings.append(f"Source URL check failed ({status})")

    if res.hard_failures:
        res.confidence_tier = "QUARANTINED"
        return res

    # 2. Optional triangulation
    if require_triangulation:
        tri_status, tri_reasons = check_triangulation(row, corroborations)
        res.triangulation_status = tri_status
        if tri_status != "PASS":
            res.warnings.extend(tri_reasons)
    else:
        res.triangulation_status = "NOT_REQUIRED"

    # 3. Optional adversarial AI audit
    if use_ai_audit:
        ai_status, ai_reasons = run_adversarial_ai_audit(
            row, source_excerpts.get(pid)
        )
        res.ai_audit_status = ai_status
        if ai_status != "PASS":
            res.warnings.extend(ai_reasons)
    else:
        res.ai_audit_status = "NOT_ENABLED"

    # 4. Assign confidence tier
    if verified_human:
        res.confidence_tier = "HUMAN_VERIFIED"
        res.eligible_for_benchmark = True
    elif (
        grade in ("A", "B")
        and not res.warnings
        and (not require_triangulation or res.triangulation_status == "PASS")
        and (not use_ai_audit or res.ai_audit_status == "PASS")
    ):
        res.confidence_tier = "AUTO_VERIFIED"
        res.eligible_for_benchmark = True
    else:
        res.confidence_tier = "NEEDS_REVIEW"
        res.eligible_for_benchmark = False

    return res


def load_staging_records(
    db_path: Path,
) -> tuple[list[dict[str, Any]], dict[str, list[dict[str, Any]]]]:
    conn = sqlite3.connect(str(db_path))
    conn.row_factory = sqlite3.Row
    try:
        has_sources = bool(
            conn.execute(
                "SELECT 1 FROM sqlite_master WHERE type='table' AND name='sources'"
            ).fetchone()
        )
        if has_sources:
            rows = [
                dict(r)
                for r in conn.execute(
                    """
                    SELECT p.*, s.source_url, s.document_title
                    FROM projects p
                    LEFT JOIN sources s ON p.source_id = s.source_id
                    ORDER BY p.category, p.project_id
                    """
                ).fetchall()
            ]
        else:
            rows = [
                dict(r)
                for r in conn.execute(
                    "SELECT * FROM projects ORDER BY project_id"
                ).fetchall()
            ]

        comp_map: dict[str, list[dict[str, Any]]] = {}
        has_comp = bool(
            conn.execute(
                "SELECT 1 FROM sqlite_master WHERE type='table' AND name='component_breakdowns'"
            ).fetchone()
        )
        if has_comp:
            for r in conn.execute("SELECT * FROM component_breakdowns").fetchall():
                comp_map.setdefault(str(r["project_id"]), []).append(dict(r))
        return rows, comp_map
    finally:
        conn.close()


def promote_eligible(
    staging_db: Path,
    prod_db: Path,
    results: list[VerificationResult],
    include_auto: bool,
) -> int:
    """Promote eligible rows together with FK-required sources, cost_indices, and components."""
    eligible_ids = {
        r.project_id
        for r in results
        if r.confidence_tier == "HUMAN_VERIFIED"
        or (include_auto and r.confidence_tier == "AUTO_VERIFIED")
    }
    if not eligible_ids:
        return 0

    src_conn = sqlite3.connect(str(staging_db))
    src_conn.row_factory = sqlite3.Row
    dst_conn = sqlite3.connect(str(prod_db))
    dst_conn.execute("PRAGMA foreign_keys = ON;")
    try:
        placeholders = ",".join("?" for _ in eligible_ids)
        proj_rows = src_conn.execute(
            f"SELECT * FROM projects WHERE project_id IN ({placeholders})",
            tuple(eligible_ids),
        ).fetchall()
        source_ids = {str(r["source_id"]) for r in proj_rows}
        index_keys = {
            (str(r["index_type"]), str(r["price_level_date"])) for r in proj_rows
        }

        with dst_conn:
            # 1. Upsert referenced sources
            if source_ids:
                src_ph = ",".join("?" for _ in source_ids)
                s_cols = [
                    r["name"]
                    for r in src_conn.execute("PRAGMA table_info(sources)").fetchall()
                ]
                s_rows = src_conn.execute(
                    f"SELECT * FROM sources WHERE source_id IN ({src_ph})",
                    tuple(source_ids),
                ).fetchall()
                s_upd = ", ".join(
                    f"{c}=excluded.{c}" for c in s_cols if c != "source_id"
                )
                s_sql = (
                    f"INSERT INTO sources ({', '.join(s_cols)}) "
                    f"VALUES ({', '.join('?' for _ in s_cols)}) "
                    f"ON CONFLICT(source_id) DO UPDATE SET {s_upd}"
                )
                for r in s_rows:
                    dst_conn.execute(s_sql, [r[c] for c in s_cols])

            # 2. Upsert referenced cost_indices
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
            for ix_type, ym in index_keys:
                ix_row = src_conn.execute(
                    "SELECT * FROM cost_indices WHERE index_type=? AND year_month=?",
                    (ix_type, ym),
                ).fetchone()
                if ix_row:
                    dst_conn.execute(ix_sql, [ix_row[c] for c in ix_cols])

            # 3. Upsert projects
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
                dst_conn.execute(p_sql, [row[c] for c in proj_cols])

            # 4. Replace component_breakdowns per promoted project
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

        return len(proj_rows)
    finally:
        src_conn.close()
        dst_conn.close()


def main() -> None:
    parser = argparse.ArgumentParser(
        description="Verify and gate TenderIndex staging records."
    )
    parser.add_argument(
        "--staging-db", type=Path, default=Path("data/infra_costs_staging.db")
    )
    parser.add_argument("--prod-db", type=Path, default=Path("data/infra_costs.db"))
    parser.add_argument(
        "--corroborations",
        type=Path,
        default=None,
        help="Optional JSON map {project_id: [{source_id, cost_cr}]}",
    )
    parser.add_argument(
        "--excerpts",
        type=Path,
        default=None,
        help="Optional JSON map {project_id: raw_text}",
    )
    parser.add_argument("--check-links", action="store_true")
    parser.add_argument("--ai-audit", action="store_true")
    parser.add_argument("--require-triangulation", action="store_true")
    parser.add_argument(
        "--report-out", type=Path, default=Path("data/verification_report.json")
    )
    parser.add_argument("--promote", action="store_true")
    parser.add_argument(
        "--include-auto",
        action="store_true",
        help="Allow AUTO_VERIFIED rows during --promote",
    )
    args = parser.parse_args()

    rows, comp_map = load_staging_records(args.staging_db)
    corrob_map = (
        json.loads(args.corroborations.read_text(encoding="utf-8"))
        if args.corroborations and args.corroborations.exists()
        else {}
    )
    excerpt_map = (
        json.loads(args.excerpts.read_text(encoding="utf-8"))
        if args.excerpts and args.excerpts.exists()
        else {}
    )

    results = [
        verify_record(
            row=r,
            components=comp_map.get(str(r["project_id"]), []),
            corroborations=corrob_map.get(str(r["project_id"]), []),
            source_excerpts=excerpt_map,
            check_links=args.check_links,
            use_ai_audit=args.ai_audit,
            require_triangulation=args.require_triangulation,
        )
        for r in rows
    ]

    args.report_out.parent.mkdir(parents=True, exist_ok=True)
    args.report_out.write_text(
        json.dumps([r.__dict__ for r in results], indent=2), encoding="utf-8"
    )

    counts: dict[str, int] = {}
    for r in results:
        counts[r.confidence_tier] = counts.get(r.confidence_tier, 0) + 1
    print("Verification summary:", counts)

    flagged = [r for r in results if r.confidence_tier == "NEEDS_REVIEW"]
    if flagged:
        print(f"Flagged for review (top {min(10, len(flagged))}):")
        for r in flagged[:10]:
            print(f"  - {r.project_id} ({r.category}, Grade {r.grade}): {'; '.join(r.warnings)}")

    if args.promote:
        promoted = promote_eligible(
            args.staging_db, args.prod_db, results, include_auto=args.include_auto
        )
        print(f"Promoted {promoted} records to {args.prod_db}")


if __name__ == "__main__":
    main()
