"""Safe, idempotent v2 schema migration & backfill for TenderIndex SQLite DBs.

Adds:
- verification_stage ('Unverified'..'Published')
- parent_project_id  (nullable self-FK)
- revision_of_id     (nullable self-FK)
- lat / lon          (nullable WGS-84 coordinates)
- location_precision ('exact' | 'corridor' | 'city_centroid')

Backfills:
- verification_stage: 'Published' for verified real rows, 'Source Checked' for unverified real Grade B rows, 'Unverified' otherwise.
- Approximate public city-centroid coordinates explicitly marked location_precision='city_centroid'
  so the Corridor Map plots real cities without claiming exact site/portal coordinates.
"""

from __future__ import annotations

import argparse
import sqlite3
from pathlib import Path

# Public approximate city/region centroids (WGS-84), always labeled 'city_centroid'.
CITY_CENTROIDS: dict[str, tuple[float, float]] = {
    "Pune": (18.5204, 73.8567),
    "Thane": (19.2183, 72.9781),
    "Mumbai": (19.0760, 72.8777),
    "Bengaluru": (12.9716, 77.5946),
    "Chennai": (13.0827, 80.2707),
    "Delhi / Sonipat": (28.7975, 77.1180),
    "Lucknow": (26.8467, 80.9462),
    "Kanpur": (26.4499, 80.3319),
    "Agra": (27.1767, 78.0081),
    "Baltal / Minamarg": (34.2448, 75.4750),
    "Uttarkashi": (30.7268, 78.4354),
    "Manali / Lahaul-Spiti": (32.3642, 77.1331),
    "Tawang (Sela Pass)": (27.5030, 92.1045),
    "Palghar / Vasai-Virar / Mira-Bhayandar": (19.4600, 72.8110),
    "Kishtwar (Marusudar River)": (33.5240, 75.7920),
    "Kishtwar (Chenab River)": (33.3116, 75.7662),
    "Singtam / Teesta Basin": (27.2345, 88.4980),
    "Shimla / Kullu (Satluj River)": (31.3400, 77.4100),
    "Shimla / Mandi (Satluj River)": (31.2380, 77.1250),
    # Synthetic dummy fixture centroids (spread cleanly for QA visualization)
    "Test City West": (19.1200, 72.9000),
    "Test Basin NE": (27.6000, 93.8000),
    "Test Basin South": (12.9500, 77.6000),
    "Test City North": (26.8500, 80.9500),
    "Test Crossing East": (25.5941, 85.1376),
}

COLUMNS_TO_ADD: list[tuple[str, str]] = [
    (
        "verification_stage",
        "TEXT NOT NULL DEFAULT 'Unverified' CHECK (verification_stage IN ('Unverified','Source Checked','Rate Checked','Scope Checked','Approved','Published'))",
    ),
    ("parent_project_id", "TEXT REFERENCES projects (project_id)"),
    ("revision_of_id", "TEXT REFERENCES projects (project_id)"),
    ("lat", "REAL CHECK (lat IS NULL OR (lat >= -90.0 AND lat <= 90.0))"),
    ("lon", "REAL CHECK (lon IS NULL OR (lon >= -180.0 AND lon <= 180.0))"),
    (
        "location_precision",
        "TEXT CHECK (location_precision IS NULL OR location_precision IN ('exact','corridor','city_centroid'))",
    ),
]


def migrate_db(db_path: Path) -> None:
    if not db_path.exists():
        print(f"Skipping missing DB: {db_path}")
        return

    conn = sqlite3.connect(str(db_path))
    conn.row_factory = sqlite3.Row
    conn.execute("PRAGMA foreign_keys = ON;")
    try:
        existing = {
            r["name"] for r in conn.execute("PRAGMA table_info(projects)").fetchall()
        }
        added: list[str] = []
        with conn:
            for col_name, col_ddl in COLUMNS_TO_ADD:
                if col_name not in existing:
                    conn.execute(f"ALTER TABLE projects ADD COLUMN {col_name} {col_ddl}")
                    added.append(col_name)

            # Backfill verification_stage conservatively
            rows = conn.execute(
                "SELECT project_id, city, reliability_grade, verified_by_reviewer, is_dummy, verification_stage, lat, lon FROM projects"
            ).fetchall()
            stage_updates = 0
            coord_updates = 0
            for r in rows:
                pid = str(r["project_id"])
                if r["verification_stage"] in (None, "Unverified"):
                    if int(r["is_dummy"]) == 1:
                        new_stage = "Unverified"
                    elif int(r["verified_by_reviewer"]) == 1 and r["reliability_grade"] in ("A", "B"):
                        new_stage = "Published"
                    elif r["reliability_grade"] in ("A", "B"):
                        new_stage = "Source Checked"
                    else:
                        new_stage = "Unverified"
                    conn.execute(
                        "UPDATE projects SET verification_stage=? WHERE project_id=?",
                        (new_stage, pid),
                    )
                    stage_updates += 1

                if (r["lat"] is None or r["lon"] is None) and r["city"] in CITY_CENTROIDS:
                    lat, lon = CITY_CENTROIDS[str(r["city"])]
                    conn.execute(
                        "UPDATE projects SET lat=?, lon=?, location_precision='city_centroid' WHERE project_id=?",
                        (lat, lon, pid),
                    )
                    coord_updates += 1

        fks = conn.execute("PRAGMA foreign_key_check").fetchall()
        if fks:
            raise RuntimeError(f"FK check failed on {db_path}: {fks}")

        print(
            f"Migrated {db_path}: added={added or 'none'}, "
            f"stage_backfilled={stage_updates}, coords_backfilled={coord_updates}, fk_errors=0"
        )
    finally:
        conn.close()


def main() -> int:
    parser = argparse.ArgumentParser(description="Apply idempotent v2 schema migration.")
    parser.add_argument(
        "dbs",
        nargs="*",
        type=Path,
        default=[Path("data/infra_costs.db"), Path("data/infra_costs_staging.db")],
    )
    args = parser.parse_args()
    for db_path in args.dbs:
        migrate_db(db_path)
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
