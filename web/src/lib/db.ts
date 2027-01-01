import path from "node:path";
import fs from "node:fs";
import { DatabaseSync } from "node:sqlite";
import type {
  ComponentBreakdown,
  CostIndexRow,
  DashboardPayload,
  ProjectRecord,
} from "@/types/database";

export function resolveDbPath(): string {
  const candidates = [
    path.resolve(process.cwd(), "..", "data", "infra_costs.db"),
    path.resolve(process.cwd(), "data", "infra_costs.db"),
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

export function loadDashboardData(): DashboardPayload {
  const dbPath = resolveDbPath();
  if (!fs.existsSync(dbPath)) {
    return {
      projects: [],
      indices: [],
      generatedAt: new Date().toISOString(),
      dbPath,
    };
  }

  const db = new DatabaseSync(dbPath, { readOnly: true });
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
      .all() as unknown as Omit<ProjectRecord, "components">[];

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

    const byProject = new Map<string, ComponentBreakdown[]>();
    for (const c of componentRows) {
      const plainComp: ComponentBreakdown = { ...c };
      const list = byProject.get(plainComp.project_id) ?? [];
      list.push(plainComp);
      byProject.set(plainComp.project_id, list);
    }

    const projects: ProjectRecord[] = projectRows.map((p) => ({
      ...p,
      components: byProject.get(p.project_id) ?? [],
    }));

    const indices: CostIndexRow[] = indexRows.map((r) => ({ ...r }));

    return {
      projects,
      indices,
      generatedAt: new Date().toISOString(),
      dbPath,
    };
  } finally {
    db.close();
  }
}
