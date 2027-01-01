import fs from "node:fs";
import path from "node:path";

export type DecisionStatus = "APPROVED" | "HOLD" | "NOTE";

export interface ApprovalDecision {
  project_id: string;
  decision: DecisionStatus;
  note: string;
  decided_at: string;
  decided_by: string;
}

export interface ApprovalsFile {
  decisions: Record<string, ApprovalDecision>;
}

function resolveApprovalsPath(): string {
  const candidates = [
    path.resolve(process.cwd(), "..", "data", "approvals.json"),
    path.resolve(process.cwd(), "data", "approvals.json"),
  ];
  for (const p of candidates) {
    if (fs.existsSync(p)) return p;
  }
  return candidates[0];
}

async function readFromGitHub(): Promise<{
  data: ApprovalsFile;
  sha: string | null;
} | null> {
  const token = process.env.GITHUB_TOKEN;
  const repo = process.env.GITHUB_REPO; // e.g. "rayzoc24/TenderIndex"
  if (!token || !repo) return null;

  const url = `https://api.github.com/repos/${repo}/contents/data/approvals.json`;
  const resp = await fetch(url, {
    headers: {
      Authorization: `Bearer ${token}`,
      Accept: "application/vnd.github+json",
      "User-Agent": "TenderIndex-AdminReview",
    },
    cache: "no-store",
  });

  if (resp.status === 404) {
    return { data: { decisions: {} }, sha: null };
  }
  if (!resp.ok) {
    throw new Error(`GitHub API read failed (${resp.status})`);
  }
  const body = (await resp.json()) as { content: string; sha: string };
  const decoded = Buffer.from(body.content, "base64").toString("utf-8");
  return {
    data: JSON.parse(decoded) as ApprovalsFile,
    sha: body.sha,
  };
}

export async function readApprovals(): Promise<{
  data: ApprovalsFile;
  backend: "github" | "local";
}> {
  if (process.env.GITHUB_TOKEN && process.env.GITHUB_REPO) {
    const gh = await readFromGitHub();
    if (gh) return { data: gh.data, backend: "github" };
  }

  const filePath = resolveApprovalsPath();
  if (!fs.existsSync(filePath)) {
    return { data: { decisions: {} }, backend: "local" };
  }
  const raw = fs.readFileSync(filePath, "utf-8");
  return { data: JSON.parse(raw) as ApprovalsFile, backend: "local" };
}

export async function saveApprovalDecision(
  entry: ApprovalDecision
): Promise<{ data: ApprovalsFile; backend: "github" | "local" }> {
  const token = process.env.GITHUB_TOKEN;
  const repo = process.env.GITHUB_REPO;
  const branch = process.env.GITHUB_BRANCH || "main";

  if (token && repo) {
    const current = (await readFromGitHub()) ?? {
      data: { decisions: {} },
      sha: null,
    };
    const next: ApprovalsFile = {
      decisions: {
        ...current.data.decisions,
        [entry.project_id]: entry,
      },
    };
    const encoded = Buffer.from(JSON.stringify(next, null, 2), "utf-8").toString(
      "base64"
    );
    const url = `https://api.github.com/repos/${repo}/contents/data/approvals.json`;
    const putResp = await fetch(url, {
      method: "PUT",
      headers: {
        Authorization: `Bearer ${token}`,
        Accept: "application/vnd.github+json",
        "Content-Type": "application/json",
        "User-Agent": "TenderIndex-AdminReview",
      },
      body: JSON.stringify({
        message: `chore(review): ${entry.decision} ${entry.project_id} via /admin/review`,
        content: encoded,
        branch,
        ...(current.sha ? { sha: current.sha } : {}),
      }),
    });
    if (!putResp.ok) {
      throw new Error(`GitHub API write failed (${putResp.status})`);
    }
    return { data: next, backend: "github" };
  }

  // Local fallback (dev only; fails explicitly on read-only serverless FS)
  const filePath = resolveApprovalsPath();
  const current = fs.existsSync(filePath)
    ? (JSON.parse(fs.readFileSync(filePath, "utf-8")) as ApprovalsFile)
    : { decisions: {} };
  const next: ApprovalsFile = {
    decisions: {
      ...current.decisions,
      [entry.project_id]: entry,
    },
  };
  fs.mkdirSync(path.dirname(filePath), { recursive: true });
  fs.writeFileSync(filePath, JSON.stringify(next, null, 2), "utf-8");
  return { data: next, backend: "local" };
}
