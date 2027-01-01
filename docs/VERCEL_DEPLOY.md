# Vercel Read-Only Deployment Guide (`docs/VERCEL_DEPLOY.md`)

**TenderIndex** is configured to deploy cleanly on **Vercel** as a strictly **read-only** benchmark dashboard with **zero native C++ addons** and **zero required paid APIs**.

---

## 1. Exact Vercel Project Settings

| Setting | Value |
| :--- | :--- |
| **Framework Preset** | `Next.js` |
| **Root Directory** | `web` |
| **Node.js Version** | `22.x` *(default; works on `20.x`, `22.x`, and `24.x`)* |
| **Install Command** | `npm install` *(default)* |
| **Build Command** | `npm run build` *(default)* |
| **Output Directory** | `.next` *(default)* |
| **Environment Variables** | **None required** *(all routes are strictly read-only `GET`)* |

---

## 2. How Data & Excel Work on Vercel (Read-Only Snapshot Pattern)

Because Vercel sets the working directory to `web/` when **Root Directory = `web`**, sibling folders (`../data/`, `../exports/`) are **not** uploaded into the serverless bundle—and Node 20/22 serverless runtimes may not ship Node 24's built-in `node:sqlite`.

To make deployments 100% deterministic across Node 20/22/24:
1. Run the read-only exporter locally **before** committing/pushing a new data batch:
   ```bash
   python scripts/export_web_snapshot.py
   ```
   This reads `data/infra_costs.db` in `?mode=ro` (never modifies it) and writes:
   - `web/public/data/snapshot.json` (all records + confidence tiers + cost indices)
   - `web/public/exports/India_Infra_Cost_Benchmarks_Jan2027.xlsx` (exact mirror of `exports/`)
2. `web/src/lib/db.ts` **prefers live `node:sqlite`** when running locally on Node 24+ (or on a persistent VPS), and **automatically falls back to `web/public/data/snapshot.json`** on Vercel.
3. `web/src/app/api/export/route.ts` resolves `public/exports/India_Infra_Cost_Benchmarks_Jan2027.xlsx` first (traced via `outputFileTracingIncludes` in `web/next.config.ts`).

---

## 3. Refreshing the Deployed Vercel Site After a New Batch

```bash
# 1. Generate updated PROD workbook
python backend/generate_excel.py --mode prod

# 2. Refresh read-only web snapshot & Excel mirror
python scripts/export_web_snapshot.py

# 3. Verify lint & build in web/
cd web && npm run lint && npm run build

# 4. Commit & push to main -> Vercel auto-redeploys
```

---

## 4. Security & Read-Only Guarantees

- Only `GET /api/projects` and `GET /api/export` exist (zero `POST`/`PUT`/`PATCH`/`DELETE`, ingest, or reset routes).
- Note: The `Viewer` / `Analyst` / `Admin` selector in `web/src/lib/auth.ts` is a **non-production UI stub**—if the site contains internal/confidential rates in the future, enable Vercel Deployment Protection or wire a real IdP before making the URL public.
