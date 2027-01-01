import { NextResponse } from "next/server";
import { loadDashboardData } from "@/lib/db";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const payload = loadDashboardData();
    return NextResponse.json(payload);
  } catch (err) {
    const message = err instanceof Error ? err.message : "Failed to load SQLite data";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
