import fs from "node:fs";
import path from "node:path";
import { NextResponse } from "next/server";
import { resolveExcelPath } from "@/lib/db";

export const dynamic = "force-dynamic";

export async function GET() {
  const excelPath = resolveExcelPath();
  if (!fs.existsSync(excelPath)) {
    return NextResponse.json(
      { error: "Excel workbook not found. Run backend/generate_excel.py first." },
      { status: 404 }
    );
  }

  const buffer = fs.readFileSync(excelPath);
  const filename = path.basename(excelPath);

  return new NextResponse(buffer, {
    status: 200,
    headers: {
      "Content-Type":
        "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      "Content-Disposition": `attachment; filename="${filename}"`,
      "Cache-Control": "no-store",
    },
  });
}
