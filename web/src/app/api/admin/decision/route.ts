import { NextResponse } from "next/server";
import { isAdminAuthenticated, isAdminConfigured } from "@/lib/admin-auth";
import {
  saveApprovalDecision,
  type DecisionStatus,
} from "@/lib/approvals-store";
import reviewQueue from "@/generated/review_queue.json";

export const dynamic = "force-dynamic";

const ALLOWED_DECISIONS = new Set<DecisionStatus>(["APPROVED", "HOLD", "NOTE"]);

export async function POST(req: Request) {
  if (!isAdminConfigured()) {
    return NextResponse.json(
      { error: "Admin portal not configured (env vars unset)." },
      { status: 503 }
    );
  }
  if (!(await isAdminAuthenticated())) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  let body: { project_id?: string; decision?: string; note?: string } = {};
  try {
    body = (await req.json()) as {
      project_id?: string;
      decision?: string;
      note?: string;
    };
  } catch {
    return NextResponse.json({ error: "Invalid JSON body" }, { status: 400 });
  }

  const pid = String(body.project_id ?? "").trim().toUpperCase();
  const decision = String(body.decision ?? "").trim().toUpperCase() as DecisionStatus;
  const note = String(body.note ?? "").trim().slice(0, 1000);

  const validIds = new Set(reviewQueue.items.map((item) => item.project_id));
  if (!pid || !validIds.has(pid)) {
    return NextResponse.json(
      { error: "Unknown or non-review project_id" },
      { status: 400 }
    );
  }
  if (!ALLOWED_DECISIONS.has(decision)) {
    return NextResponse.json(
      { error: "Decision must be APPROVED, HOLD, or NOTE" },
      { status: 400 }
    );
  }

  try {
    const saved = await saveApprovalDecision({
      project_id: pid,
      decision,
      note,
      decided_at: new Date().toISOString(),
      decided_by: "admin-review-portal",
    });
    return NextResponse.json({
      ok: true,
      storageBackend: saved.backend,
      decision: saved.data.decisions[pid],
    });
  } catch (err) {
    const msg =
      err instanceof Error
        ? err.message
        : "Failed to persist approval decision";
    return NextResponse.json(
      {
        error: `${msg} (On Vercel, configure GITHUB_TOKEN and GITHUB_REPO to commit approvals.json.)`,
      },
      { status: 500 }
    );
  }
}
