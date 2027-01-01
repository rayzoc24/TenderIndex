import type { Metadata } from "next";
import { isAdminAuthenticated, isAdminConfigured } from "@/lib/admin-auth";
import { readApprovals } from "@/lib/approvals-store";
import reviewQueue from "@/generated/review_queue.json";
import {
  ReviewPortalClient,
  type DecisionEntry,
  type ReviewItem,
} from "./ReviewPortalClient";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "TenderIndex — Internal Review Queue",
  robots: {
    index: false,
    follow: false,
  },
};

export default async function AdminReviewPage() {
  const configured = isAdminConfigured();
  const authenticated = configured ? await isAdminAuthenticated() : false;

  let initialApprovals: Record<string, DecisionEntry> = {};
  let initialBackend: "github" | "local" =
    process.env.GITHUB_TOKEN && process.env.GITHUB_REPO ? "github" : "local";

  if (authenticated) {
    try {
      const loaded = await readApprovals();
      initialApprovals = loaded.data.decisions;
      initialBackend = loaded.backend;
    } catch {
      initialApprovals = {};
    }
  }

  return (
    <ReviewPortalClient
      configured={configured}
      initiallyAuthenticated={authenticated}
      summary={reviewQueue.summary}
      items={reviewQueue.items as ReviewItem[]}
      initialApprovals={initialApprovals}
      initialBackend={initialBackend}
    />
  );
}
