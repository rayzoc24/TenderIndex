import path from "node:path";
import fs from "node:fs";
import type {
  BidSubmission,
  ComponentBreakdown,
  ConfidenceTier,
  CostIndexRow,
  DashboardPayload,
  ProjectRecord,
} from "@/types/database";

function resolveDataFile(filename: string): string {
  const candidates = [
    path.resolve(process.cwd(), "..", "data", filename),
    path.resolve(process.cwd(), "data", filename),
  ];
  for (const p of candidates) {
    if (fs.existsSync(p)) return p;
  }
  return candidates[0];
}

export function resolveDbPath(): string {
  return resolveDataFile("infra_costs.db");
}

export function resolveSnapshotPath(): string {
  const candidates = [
    path.resolve(process.cwd(), "public", "data", "snapshot.json"),
    path.resolve(process.cwd(), "web", "public", "data", "snapshot.json"),
  ];
  for (const p of candidates) {
    if (fs.existsSync(p)) return p;
  }
  return candidates[0];
}

export function resolveExcelPath(): string {
  const candidates = [
    path.resolve(
      process.cwd(),
      "public",
      "exports",
      "India_Infra_Cost_Benchmarks_Jan2027.xlsx"
    ),
    path.resolve(
      process.cwd(),
      "..",
      "exports",
      "India_Infra_Cost_Benchmarks_Jan2027.xlsx"
    ),
    path.resolve(
      process.cwd(),
      "exports",
      "India_Infra_Cost_Benchmarks_Jan2027.xlsx"
    ),
  ];
  for (const p of candidates) {
    if (fs.existsSync(p)) return p;
  }
  return candidates[0];
}

interface VerificationReportEntry {
  project_id: string;
  confidence_tier: ConfidenceTier;
  warnings?: string[];
}

function loadVerificationMap(): Map<string, VerificationReportEntry> {
  const map = new Map<string, VerificationReportEntry>();
  for (const filename of [
    "verification_report.json",
    "verification_report_batch3.json",
  ]) {
    const reportPath = resolveDataFile(filename);
    if (!fs.existsSync(reportPath)) continue;
    try {
      const entries = JSON.parse(
        fs.readFileSync(reportPath, "utf-8")
      ) as VerificationReportEntry[];
      for (const e of entries) {
        map.set(e.project_id, e);
      }
    } catch {
      // Ignore malformed report and fall back deterministically
    }
  }
  return map;
}

function loadAutoPromotedIds(): Set<string> {
  const auditPath = resolveDataFile("promotion_audit.json");
  const set = new Set<string>();
  if (!fs.existsSync(auditPath)) return set;
  try {
    const audit = JSON.parse(fs.readFileSync(auditPath, "utf-8")) as {
      promoted_ids?: string[];
    };
    for (const id of audit.promoted_ids ?? []) {
      set.add(id);
    }
  } catch {
    // Ignore malformed audit file
  }
  return set;
}

function loadFromSnapshot(): DashboardPayload | null {
  const snapPath = resolveSnapshotPath();
  if (!fs.existsSync(snapPath)) return null;
  try {
    const raw = fs.readFileSync(snapPath, "utf-8");
    return JSON.parse(raw) as DashboardPayload;
  } catch {
    return null;
  }
}

function loadFromSqlite(dbPath: string): DashboardPayload | null {
  // Dynamically require node:sqlite so Node 20/22 runtimes without it cleanly fall back to snapshot.json
  let DatabaseSyncCtor: typeof import("node:sqlite").DatabaseSync | null = null;
  try {
    const mod = require("node:sqlite") as typeof import("node:sqlite");
    DatabaseSyncCtor = mod.DatabaseSync;
  } catch {
    return null;
  }

  if (!DatabaseSyncCtor || !fs.existsSync(dbPath)) return null;

  const verifyMap = loadVerificationMap();
  const autoPromotedIds = loadAutoPromotedIds();

  const db = new DatabaseSyncCtor(dbPath, { readOnly: true });
  try {
    const projectRows = db
      .prepare(
        `
        SELECT p.*,
               s.document_title,
               s.issuing_agency,
               s.source_url,
               s.page_table_ref
        FROM projects p
        JOIN sources s ON s.source_id = p.source_id
        ORDER BY p.category, p.project_id
        `
      )
      .all() as unknown as Omit<
      ProjectRecord,
      "components" | "confidence_tier" | "verification_warnings"
    >[];

    const componentRows = db
      .prepare(
        `
        SELECT *
        FROM component_breakdowns
        ORDER BY project_id, component_id
        `
      )
      .all() as unknown as ComponentBreakdown[];

    const indexRows = db
      .prepare(
        `
        SELECT index_type, year_month, index_value, source_ref
        FROM cost_indices
        ORDER BY index_type, year_month
        `
      )
      .all() as unknown as CostIndexRow[];

    const hasBidsTable = db
      .prepare(
        `SELECT 1 FROM sqlite_master WHERE type='table' AND name='bid_submissions'`
      )
      .get();
    const bidRows = hasBidsTable
      ? (db
          .prepare(
            `SELECT * FROM bid_submissions ORDER BY project_id, bid_rank, bid_id`
          )
          .all() as unknown as BidSubmission[])
      : [];

    const byProject = new Map<string, ComponentBreakdown[]>();
    for (const c of componentRows) {
      const plainComp: ComponentBreakdown = { ...c };
      const list = byProject.get(plainComp.project_id) ?? [];
      list.push(plainComp);
      byProject.set(plainComp.project_id, list);
    }

    const bidsByProject = new Map<string, BidSubmission[]>();
    for (const b of bidRows) {
      const plainBid: BidSubmission = { ...b };
      const list = bidsByProject.get(plainBid.project_id) ?? [];
      list.push(plainBid);
      bidsByProject.set(plainBid.project_id, list);
    }

    const projects: ProjectRecord[] = projectRows.map((p) => {
      const rep = verifyMap.get(p.project_id);
      let tier: ConfidenceTier = "NEEDS_REVIEW";
      if (p.is_dummy === 1 || p.reliability_grade === "D") {
        tier = "QUARANTINED";
      } else if (rep?.confidence_tier) {
        tier = rep.confidence_tier;
      } else if (p.verified_by_reviewer === 1) {
        tier = autoPromotedIds.has(p.project_id)
          ? "AUTO_VERIFIED"
          : "HUMAN_VERIFIED";
      }

      return {
        ...p,
        confidence_tier: tier,
        verification_warnings: rep?.warnings ? [...rep.warnings] : [],
        components: byProject.get(p.project_id) ?? [],
        bids: bidsByProject.get(p.project_id) ?? [],
      };
    });

    const indices: CostIndexRow[] = indexRows.map((r) => ({ ...r }));

    return {
      projects,
      indices,
      generatedAt: new Date().toISOString(),
      dbPath,
    };
  } catch {
    return null;
  } finally {
    db.close();
  }
}

export function loadDashboardData(): DashboardPayload {
  // Prefer live read-only SQLite when available (local dev / VPS);
  // gracefully fall back to the verified JSON snapshot on Vercel / Node 20–22.
  const dbPath = resolveDbPath();
  const fromDb = loadFromSqlite(dbPath);
  if (fromDb) return fromDb;

  const fromSnap = loadFromSnapshot();
  if (fromSnap) return fromSnap;

  return {
    projects: [],
    indices: [],
    generatedAt: new Date().toISOString(),
    dbPath,
  };
}
