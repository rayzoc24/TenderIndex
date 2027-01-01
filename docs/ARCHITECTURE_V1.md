# TenderIndex v1.0.0 — Internal Write-Mode Architecture & Release Guide

> **Scope note:** The public Vercel deployment (`https://tenderindex.vercel.app`) stays **strictly read-only** (serving SQLite/snapshot data and Excel exports). This architecture applies **only** if/when upgrading to a private/internal multi-user write mode.

## 1. Target Stack (Internal Write Mode)

| Layer | Current (v0.x Read-Only Public) | Target (v1.0 Internal Write Mode) |
| --- | --- | --- |
| Primary DB | Local SQLite (`data/infra_costs.db`) + `snapshot.json` | Managed Postgres (**Neon** or **Supabase**) with daily PITR & branching |
| Staging / Batch QA | `data/infra_costs_staging.db` | Dedicated Postgres branch / `staging` schema |
| Identity & Auth | Env-var `ADMIN_PASSWORD` + HMAC cookie (single admin) | Real IdP (**Better Auth / Clerk / Auth0 / SSO**) with MFA |
| Authorization | Hidden `/admin/review` gate | Server-enforced RBAC: `Viewer`, `Analyst`, `Admin` |
| Audit Trail | `data/approvals.json` + Git commit history | Append-only `audit_log` table (DB triggers forbid `UPDATE`/`DELETE`) |
| Exports | Generated offline via `backend/generate_excel.py` | Background worker / CI job storing versioned `.xlsx` in object storage |

## 2. RBAC Matrix

| Capability | `Viewer` | `Analyst` | `Admin` |
| --- | :---: | :---: | :---: |
| Browse published PROD benchmarks & `/projects/[id]` | Yes | Yes | Yes |
| Download `.xlsx` benchmark workbook | Yes | Yes | Yes |
| View staging / `NEEDS_REVIEW` queue & upload draft batch | No | Yes | Yes |
| Add review notes / mark `Source Checked`, `Rate Checked`, `Scope Checked` | No | Yes | Yes |
| Flip `verified_by_reviewer = 1`, set `Published`, promote to PROD | No | No | Yes |
| Update official `cost_indices` / linking factors | No | No | Yes |
| Manage users, roles, and API keys | No | No | Yes |

## 3. Immutable Audit Log Schema (Postgres)

```sql
CREATE TABLE audit_log (
    audit_id        BIGSERIAL PRIMARY KEY,
    occurred_at     TIMESTAMPTZ NOT NULL DEFAULT now(),
    actor_id        TEXT NOT NULL,
    actor_role      TEXT NOT NULL CHECK (actor_role IN ('Viewer', 'Analyst', 'Admin', 'system')),
    action          TEXT NOT NULL,          -- e.g. 'PROMOTE', 'APPROVE', 'HOLD', 'UPDATE_INDEX'
    entity_type     TEXT NOT NULL,          -- 'project' | 'source' | 'cost_index' | 'bid_submission'
    entity_id       TEXT NOT NULL,
    before_json     JSONB,
    after_json      JSONB,
    reason          TEXT,
    source_ip       INET
);

CREATE OR REPLACE FUNCTION forbid_audit_mutation() RETURNS trigger AS $$
BEGIN
    RAISE EXCEPTION 'audit_log is append-only';
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER trg_audit_no_update_delete
BEFORE UPDATE OR DELETE ON audit_log
FOR EACH ROW EXECUTE FUNCTION forbid_audit_mutation();
```

## 4. Uptime & Error Monitoring

- **Uptime checks (5-min interval):** Alert if any of these fail twice consecutively:
  - `GET https://tenderindex.vercel.app/` → HTTP `200`
  - `GET https://tenderindex.vercel.app/api/projects` → HTTP `200` and `projects.length >= 29`
  - `GET https://tenderindex.vercel.app/api/export` → HTTP `200` and `Content-Length > 50000`
  - `GET https://tenderindex.vercel.app/api/admin/review` → HTTP `401` (fail-closed canary)
- **Error tracking:** Attach Sentry (or Vercel Log Drains + Runtime Errors) with PII scrubbing enabled. Never log `ADMIN_PASSWORD`, `ADMIN_SESSION_SECRET`, or `GITHUB_TOKEN`.
- **Map tile monitoring:** OpenStreetMap tiles require no API key; respect OSM tile usage policy and cache headers.

## 5. `v1.0.0` Release Checklist

- [ ] Run `.\scripts\backup_restore_drill.ps1` and verify `integrity_check = ok` and zero FK errors.
- [ ] Run `python backend/generate_excel.py --mode prod` and confirm `0` formula errors + exact DB-to-Excel parity.
- [ ] Run `python scripts/export_web_snapshot.py` so `web/public/data/snapshot.json` and mirrored `.xlsx` match `data/infra_costs.db`.
- [ ] Run `cd web && npm run lint && npm run build` (must exit `0`).
- [ ] Run live smoke checks on `/`, `/?basis=original`, `/api/projects`, `/api/export`, `/projects/TI-PSP-AP-001`, `/admin/review` (`noindex` + `X-Robots-Tag`), and `/api/admin/*` (`401`).
- [ ] Confirm `docs/METHODOLOGY.md`, `docs/SOURCE_AND_REVIEW_BACKLOG.md`, and `docs/VERCEL_DEPLOY.md` are up to date.
- [ ] Confirm zero secrets or local user paths in Git (`git ls-files` + client bundle scan).
- [ ] Tag release: `git tag -a v1.0.0 -m "TenderIndex v1.0.0"` and push tag after human sign-off.
