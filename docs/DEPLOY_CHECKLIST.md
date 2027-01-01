# Deployment & Operations Checklist (`docs/DEPLOY_CHECKLIST.md`)

This checklist covers safe production operation of **TenderIndex** (SQLite + Python engine + Next.js dashboard), including backup, rollback, authentication, and hosting storage trade-offs.

---

## 1. Storage Architecture: Vercel vs. Persistent VPS / Self-Hosted

| Hosting Option | SQLite Support | Recommendation |
| :--- | :--- | :--- |
| **Vercel (Serverless)** | Ephemeral / read-only filesystem on lambda instances. Writes do **not** persist across invocations; bundling `data/infra_costs.db` works for **read-only static snapshot** deployments only. | Good for read-only stakeholder demos (commit a reviewed snapshot of `data/infra_costs.db` + `exports/*.xlsx`). Note: `node:sqlite` requires Node 24 runtime compatibility on the host. |
| **VPS / Docker / Fly.io Volume / Railway Volume** | Persistent POSIX disk supports atomic SQLite writes, WAL mode, scheduled `ingest.py` / `generate_excel.py` runs, and live Excel downloads. | Recommended for multi-analyst production use. |
| **Turso / LibSQL / Postgres (Future)** | Managed replicated DB with zero local disk constraints. | Migrate only when multi-user concurrent writes or SaaS deployment becomes required. |

---

## 2. Backup & Rollback Procedure

### Before Every Promotion or Migration
1. Snapshot production SQLite DB safely using SQLite's online backup API (never copy a live WAL DB blindly):
   ```powershell
   python -c "import sqlite3; src=sqlite3.connect('data/infra_costs.db'); dst=sqlite3.connect('data/backups/infra_costs_pre_change.db'); src.backup(dst); dst.close(); src.close()"
   ```
2. Keep `data/infra_costs_staging.db` untouched as an independent staging record.
3. Preserve timestamped copies of `exports/India_Infra_Cost_Benchmarks_Jan2027.xlsx` before regenerating.

### Rollback
1. Stop the web process if writing to disk.
2. Restore the latest clean backup over `data/infra_costs.db`.
3. Run integrity checks:
   ```powershell
   python -c "import sqlite3; c=sqlite3.connect('data/infra_costs.db'); print('integrity:', c.execute('PRAGMA integrity_check').fetchall()); print('fk:', c.execute('PRAGMA foreign_key_check').fetchall())"
   ```
4. Re-run `python backend/generate_excel.py --mode prod` and confirm `0` formula errors.

---

## 3. Authentication & Role Guard Replacement (CRITICAL)

- The current `Viewer` / `Analyst` / `Admin` role selector in `web/src/lib/auth.ts` is a **NON-PRODUCTION client-side UI stub only**.
- Before exposing the dashboard publicly or adding write endpoints:
  - [ ] Replace `auth.ts` with a real IdP (e.g., Auth.js / Better Auth / Clerk / SSO).
  - [ ] Enforce RBAC server-side on all API routes (`/api/export`, future `/api/projects` mutations, promotion endpoints).
  - [ ] Restrict `QA` mode, `verify_batch.py`, and `promote_batch.py` actions to `Analyst` / `Admin`.
  - [ ] Require `Admin` sign-off before transitioning `verification_stage` from `Approved` → `Published`.

---

## 4. Data Release Gate (Every Batch)

- [ ] Run `python backend/ingest.py --db data/infra_costs_staging.db ...` (never straight into prod).
- [ ] Run `python backend/verify_batch.py --check-links` and inspect `data/verification_report.json`.
- [ ] Run `python backend/promote_batch.py` only after reviewing flagged/Grade `C` rows.
- [ ] Run `python backend/migrate_v2.py` if schema columns changed (idempotent).
- [ ] Run `python backend/generate_excel.py --mode prod` and audit via Excel/LibreOffice for `0` formula errors (`#REF!`, `#VALUE!`, `#NAME?`, `#N/A`, `#DIV/0!`, `#NUM!`).
- [ ] Verify `data/cost_indices.csv` status (direct official Base `2011-12` vs `2022-23` linking factor vs placeholder).
- [ ] Run `npm run typecheck && npm run build` in `web/` (with `npm run dev` stopped to avoid corrupting `.next`).

---

## 5. Pre-Go-Live Security & Ops Hygiene

- [ ] Confirm `.env*` secrets are excluded by `.gitignore`.
- [ ] Confirm no unverified `is_dummy = 1` rows appear in `v_benchmark_projects`.
- [ ] Configure automated weekly offsite backup of `data/infra_costs.db`, `data/batches/`, and `exports/`.
- [ ] Pin Python (`requirements.txt` / lockfile) and Node (`web/package-lock.json`) versions in CI.
- [ ] Set up ESLint non-interactive CI config in `web/` so `npm run lint` runs unattended.
