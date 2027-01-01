import { NextResponse } from "next/server";
import { isAdminAuthenticated, isAdminConfigured } from "@/lib/admin-auth";
import { readApprovals } from "@/lib/approvals-store";
import reviewQueue from "@/generated/review_queue.json";

export const dynamic = "force-dynamic";

export async function GET() {
  if (!isAdminConfigured()) {
    return NextResponse.json(
      { error: "Admin portal not configured (env vars unset)." },
      { status: 503 }
    );
  }
  if (!(await isAdminAuthenticated())) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  try {
    const approvals = await readApprovals();
    return NextResponse.json({
      queue: reviewQueue,
      approvals: approvals.data.decisions,
      storageBackend: approvals.backend,
    });
  } catch (err) {
    const message =
      err instanceof Error ? err.message : "Failed to load review queue";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
