# TenderIndex SQLite Backup & Restore Drill (Windows PowerShell)
# Safely snapshots data/infra_costs.db using SQLite's backup API, restores to a
# temporary copy, runs integrity_check + foreign_key_check + row counts, and cleans up.
# Never modifies the live database.

param(
    [string]$DbPath = "data/infra_costs.db",
    [string]$BackupDir = "backups"
)

$ErrorActionPreference = "Stop"

if (-not (Test-Path $DbPath)) {
    throw "Database not found: $DbPath"
}

$Timestamp = Get-Date -Format "yyyyMMdd_HHmmss"
New-Item -ItemType Directory -Force -Path $BackupDir | Out-Null
$BackupFile = Join-Path $BackupDir "infra_costs_$Timestamp.db"
$RestoreTemp = Join-Path $env:TEMP "tenderindex_restore_drill_$Timestamp.db"

Write-Host "=== TenderIndex Backup & Restore Drill ===" -ForegroundColor Cyan
Write-Host "Source DB   : $DbPath"
Write-Host "Backup File : $BackupFile"

@'
import sqlite3, sys, shutil
from pathlib import Path

src = Path(sys.argv[1])
bak = Path(sys.argv[2])
rst = Path(sys.argv[3])

# 1. Online consistent backup via SQLite backup API
with sqlite3.connect(f"file:{src.as_posix()}?mode=ro", uri=True) as s_conn:
    with sqlite3.connect(str(bak)) as b_conn:
        s_conn.backup(b_conn)

# 2. Restore simulation to isolated temp file
shutil.copy2(bak, rst)

# 3. Verify restored copy
with sqlite3.connect(f"file:{rst.as_posix()}?mode=ro", uri=True) as r_conn:
    integrity = r_conn.execute("PRAGMA integrity_check;").fetchall()
    fk_errors = r_conn.execute("PRAGMA foreign_key_check;").fetchall()
    total = r_conn.execute("SELECT COUNT(*) FROM projects;").fetchone()[0]
    prod = r_conn.execute("SELECT COUNT(*) FROM v_benchmark_projects;").fetchone()[0]
    indices = r_conn.execute("SELECT COUNT(*) FROM cost_indices;").fetchone()[0]
    has_bids = r_conn.execute(
        "SELECT 1 FROM sqlite_master WHERE type='table' AND name='bid_submissions'"
    ).fetchone()
    bids = r_conn.execute("SELECT COUNT(*) FROM bid_submissions;").fetchone()[0] if has_bids else 0

print(f"integrity_check   : {integrity}")
print(f"foreign_key_check : {fk_errors}")
print(f"projects total    : {total}")
print(f"v_benchmark_proj  : {prod}")
print(f"cost_indices      : {indices}")
print(f"bid_submissions   : {bids}")

if integrity != [("ok",)] or fk_errors:
    raise SystemExit("DRILL FAILED: integrity or FK check returned errors.")
print("DRILL PASSED: Backup is consistent and restorable.")
'@ | python - $DbPath $BackupFile $RestoreTemp

$exitCode = $LASTEXITCODE
if (Test-Path $RestoreTemp) {
    Remove-Item -Force $RestoreTemp
}
if ($exitCode -ne 0) {
    throw "Backup/restore drill failed with exit code $exitCode"
}
Write-Host "Temp restore file cleaned up. Backup retained at $BackupFile" -ForegroundColor Green
