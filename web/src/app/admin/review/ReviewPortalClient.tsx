"use client";

import { useState } from "react";
import {
  CheckCircle2,
  PauseCircle,
  MessageSquarePlus,
  LogOut,
  Lock,
  ExternalLink,
  AlertTriangle,
} from "lucide-react";

export interface ReviewItem {
  project_id: string;
  project_name: string;
  city: string;
  state: string;
  region: string;
  category: string;
  sub_category: string;
  project_stage: string;
  price_level_date: string;
  base_cost_cr: number;
  norm_cost_cr: number;
  unit_rate_norm: number;
  benchmark_unit: string;
  primary_quantity: number;
  pumping_head_m: number | null;
  capacity_mld: number | null;
  installed_capacity_mw: number | null;
  source_grade: string;
  confidence_tier: string;
  source_id: string;
  document_title: string;
  issuing_agency: string;
  source_url: string | null;
  scope_warning: string;
  why_flagged: string;
}

export interface ReviewSummary {
  published_prod: number;
  auto_verified_staging: number;
  needs_review: number;
  quarantined: number;
  staging_total: number;
}

export interface DecisionEntry {
  project_id: string;
  decision: "APPROVED" | "HOLD" | "NOTE";
  note: string;
  decided_at: string;
  decided_by: string;
}

interface Props {
  configured: boolean;
  initiallyAuthenticated: boolean;
  summary: ReviewSummary;
  items: ReviewItem[];
  initialApprovals: Record<string, DecisionEntry>;
  initialBackend: "github" | "local";
}

function fmtCr(val: number): string {
  return `₹ ${val.toLocaleString("en-IN", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;
}

export function ReviewPortalClient({
  configured,
  initiallyAuthenticated,
  summary,
  items,
  initialApprovals,
  initialBackend,
}: Props) {
  const [authenticated, setAuthenticated] = useState(initiallyAuthenticated);
  const [password, setPassword] = useState("");
  const [loginError, setLoginError] = useState<string | null>(null);
  const [loggingIn, setLoggingIn] = useState(false);

  const [approvals, setApprovals] =
    useState<Record<string, DecisionEntry>>(initialApprovals);
  const [backend, setBackend] = useState<"github" | "local">(initialBackend);
  const [draftNotes, setDraftNotes] = useState<Record<string, string>>(() => {
    const init: Record<string, string> = {};
    for (const [k, v] of Object.entries(initialApprovals)) {
      init[k] = v.note;
    }
    return init;
  });
  const [savingId, setSavingId] = useState<string | null>(null);
  const [statusMsg, setStatusMsg] = useState<{
    type: "ok" | "err";
    text: string;
  } | null>(null);

  async function handleLogin(e: React.FormEvent) {
    e.preventDefault();
    setLoginError(null);
    setLoggingIn(true);
    try {
      const resp = await fetch("/api/admin/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ password }),
      });
      const body = (await resp.json()) as { error?: string };
      if (!resp.ok) {
        setLoginError(body.error ?? "Sign-in failed");
        return;
      }
      setAuthenticated(true);
      setPassword("");
      // Refresh decisions from server after cookie is set
      const rev = await fetch("/api/admin/review");
      if (rev.ok) {
        const data = (await rev.json()) as {
          approvals: Record<string, DecisionEntry>;
          storageBackend: "github" | "local";
        };
        setApprovals(data.approvals);
        setBackend(data.storageBackend);
      }
    } catch {
      setLoginError("Network error during sign-in");
    } finally {
      setLoggingIn(false);
    }
  }

  async function handleLogout() {
    await fetch("/api/admin/logout", { method: "POST" });
    setAuthenticated(false);
  }

  async function submitDecision(
    projectId: string,
    decision: "APPROVED" | "HOLD" | "NOTE"
  ) {
    setSavingId(projectId);
    setStatusMsg(null);
    try {
      const resp = await fetch("/api/admin/decision", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          project_id: projectId,
          decision,
          note: draftNotes[projectId] ?? "",
        }),
      });
      const body = (await resp.json()) as {
        error?: string;
        storageBackend?: "github" | "local";
        decision?: DecisionEntry;
      };
      if (!resp.ok || !body.decision) {
        setStatusMsg({
          type: "err",
          text: body.error ?? "Failed to record decision",
        });
        return;
      }
      setApprovals((prev) => ({
        ...prev,
        [projectId]: body.decision as DecisionEntry,
      }));
      if (body.storageBackend) setBackend(body.storageBackend);
      setStatusMsg({
        type: "ok",
        text: `Saved ${decision} for ${projectId} (${body.storageBackend}).`,
      });
    } catch {
      setStatusMsg({
        type: "err",
        text: "Network error saving decision.",
      });
    } finally {
      setSavingId(null);
    }
  }

  if (!configured) {
    return (
      <main className="min-h-screen bg-[#0B0F17] text-[#F1F5F9] flex items-center justify-center p-6">
        <div className="max-w-lg w-full bg-[#111827] border border-[#FBBF24]/40 rounded-lg p-6 space-y-3">
          <div className="inline-flex items-center gap-2 text-[#FBBF24] text-sm font-semibold">
            <AlertTriangle className="w-4 h-4" />
            Admin Portal Locked (Fail-Closed)
          </div>
          <p className="text-xs text-[#CBD5E1] leading-relaxed">
            Set both <code className="font-mono-num text-[#38BDF8]">ADMIN_PASSWORD</code> (6+ chars) and{" "}
            <code className="font-mono-num text-[#38BDF8]">ADMIN_SESSION_SECRET</code> (16+ chars) in your environment variables to unlock this internal review queue.
          </p>
          <p className="text-[11px] text-[#94A3B8]">
            Optional for Vercel write-back: set{" "}
            <code className="font-mono-num">GITHUB_TOKEN</code> and{" "}
            <code className="font-mono-num">GITHUB_REPO</code> to commit decisions to{" "}
            <code className="font-mono-num">data/approvals.json</code>.
          </p>
        </div>
      </main>
    );
  }

  if (!authenticated) {
    return (
      <main className="min-h-screen bg-[#0B0F17] text-[#F1F5F9] flex items-center justify-center p-6">
        <form
          onSubmit={handleLogin}
          className="max-w-sm w-full bg-[#111827] border border-[#243044] rounded-lg p-6 space-y-4"
        >
          <div className="flex items-center gap-2">
            <Lock className="w-4 h-4 text-[#38BDF8]" />
            <h1 className="text-sm font-semibold tracking-tight">
              TenderIndex · Internal Review
            </h1>
          </div>
          <p className="text-xs text-[#94A3B8]">
            Sign in to inspect flagged records waiting for domain review.
          </p>
          <label className="block">
            <span className="text-[11px] uppercase tracking-wider text-[#94A3B8]">
              Admin Password
            </span>
            <input
              type="password"
              required
              autoComplete="current-password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              className="mt-1.5 w-full rounded-md border border-[#334155] bg-[#0B0F17] px-3 py-2 text-sm text-[#F1F5F9] focus:outline-none focus:border-[#38BDF8]"
            />
          </label>
          {loginError && (
            <div className="text-xs text-[#FCA5A5] bg-[#7F1D1D]/30 border border-[#F87171]/40 rounded px-3 py-2">
              {loginError}
            </div>
          )}
          <button
            type="submit"
            disabled={loggingIn}
            className="w-full py-2 rounded-md bg-[#38BDF8] text-[#0B0F17] text-xs font-semibold hover:bg-[#7DD3FC] disabled:opacity-50 transition-colors"
          >
            {loggingIn ? "Verifying…" : "Sign In"}
          </button>
        </form>
      </main>
    );
  }

  return (
    <div className="min-h-screen bg-[#0B0F17] text-[#F1F5F9]">
      <header className="sticky top-0 z-20 bg-[#0B0F17]/95 backdrop-blur-sm border-b border-[#243044]">
        <div className="max-w-5xl mx-auto px-4 sm:px-6 py-3.5 flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="text-sm font-semibold text-[#F1F5F9]">
              TenderIndex · Human Review Queue
            </h1>
            <p className="text-[11px] text-[#94A3B8] mt-0.5">
              Unlisted internal queue · Storage backend:{" "}
              <span className="font-mono-num text-[#38BDF8]">
                {backend === "github"
                  ? "GitHub Contents API (data/approvals.json)"
                  : "Local file (data/approvals.json)"}
              </span>
            </p>
          </div>
          <button
            type="button"
            onClick={handleLogout}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md border border-[#334155] bg-[#111827] text-xs text-[#F1F5F9] hover:border-[#38BDF8]"
          >
            <LogOut className="w-3.5 h-3.5" />
            Sign Out
          </button>
        </div>
      </header>

      <main className="max-w-5xl mx-auto px-4 sm:px-6 py-6 space-y-5">
        {/* Counts strip */}
        <section className="grid grid-cols-2 sm:grid-cols-4 gap-3">
          {[
            ["Published (PROD)", summary.published_prod, "text-[#34D399]"],
            ["Auto-Verified (Staging)", summary.auto_verified_staging, "text-[#38BDF8]"],
            ["Needs Review", summary.needs_review, "text-[#FBBF24]"],
            ["Quarantined", summary.quarantined, "text-[#F87171]"],
          ].map(([label, val, cls]) => (
            <div
              key={label as string}
              className="bg-[#111827] border border-[#243044] rounded-lg px-4 py-3"
            >
              <div className="text-[10px] uppercase tracking-wider text-[#94A3B8]">
                {label as string}
              </div>
              <div className={`mt-1 text-2xl font-semibold font-mono-num ${cls as string}`}>
                {val as number}
              </div>
            </div>
          ))}
        </section>

        {statusMsg && (
          <div
            className={`rounded-md px-3.5 py-2 text-xs border ${
              statusMsg.type === "ok"
                ? "bg-[#064E3B]/35 border-[#34D399]/40 text-[#34D399]"
                : "bg-[#7F1D1D]/35 border-[#F87171]/40 text-[#FCA5A5]"
            }`}
          >
            {statusMsg.text}
          </div>
        )}

        {/* Flagged project cards */}
        <section className="space-y-4">
          {items.length === 0 ? (
            <div className="bg-[#111827] border border-[#243044] rounded-lg p-8 text-center text-xs text-[#94A3B8]">
              Queue is clear — no flagged records awaiting review.
            </div>
          ) : (
            items.map((item) => {
              const dec = approvals[item.project_id];
              const isSaving = savingId === item.project_id;
              return (
                <article
                  key={item.project_id}
                  className="bg-[#111827] border border-[#243044] rounded-lg p-5 space-y-3.5"
                >
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2 mb-1">
                        <span className="font-mono-num text-xs font-semibold text-[#38BDF8]">
                          {item.project_id}
                        </span>
                        <span className="font-mono-num text-[11px] font-semibold px-2 py-0.5 rounded bg-[#78350F]/40 text-[#FCD34D] border border-[#FBBF24]/40">
                          Grade {item.source_grade} · {item.confidence_tier}
                        </span>
                        {dec && (
                          <span
                            className={`font-mono-num text-[11px] font-semibold px-2 py-0.5 rounded border ${
                              dec.decision === "APPROVED"
                                ? "bg-[#064E3B]/40 text-[#34D399] border-[#34D399]/40"
                                : dec.decision === "HOLD"
                                  ? "bg-[#7F1D1D]/40 text-[#FCA5A5] border-[#F87171]/40"
                                  : "bg-[#161F2E] text-[#CBD5E1] border-[#334155]"
                            }`}
                          >
                            {dec.decision}
                          </span>
                        )}
                      </div>
                      <h2 className="text-base font-semibold text-[#F1F5F9]">
                        {item.project_name}
                      </h2>
                      <p className="text-xs text-[#94A3B8] mt-0.5">
                        {item.city}, {item.state} ({item.region}) · {item.category} ·{" "}
                        {item.project_stage} ({item.price_level_date})
                      </p>
                    </div>
                    <div className="text-right font-mono-num">
                      <div className="text-sm font-semibold text-[#34D399]">
                        {fmtCr(item.unit_rate_norm)}
                      </div>
                      <div className="text-[11px] text-[#94A3B8]">
                        {item.benchmark_unit} (Apr 2026)
                      </div>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs">
                    <div className="rounded-md bg-[#0B0F17] border border-[#243044] p-3">
                      <div className="text-[10px] uppercase tracking-wider text-[#FBBF24] font-semibold mb-1">
                        Why It Was Flagged
                      </div>
                      <p className="text-[#E2E8F0] leading-relaxed">
                        {item.why_flagged}
                      </p>
                    </div>
                    <div className="rounded-md bg-[#0B0F17] border border-[#243044] p-3">
                      <div className="text-[10px] uppercase tracking-wider text-[#94A3B8] font-semibold mb-1">
                        Scope Warning
                      </div>
                      <p className="text-[#CBD5E1] leading-relaxed">
                        {item.scope_warning}
                      </p>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-[#94A3B8]">
                    <span>
                      Base: <span className="font-mono-num text-[#F1F5F9]">{fmtCr(item.base_cost_cr)} Cr</span>
                      {" · "}Source: {item.issuing_agency}
                    </span>
                    {item.source_url && (
                      <a
                        href={item.source_url}
                        target="_blank"
                        rel="noreferrer"
                        className="inline-flex items-center gap-1 text-[#38BDF8] hover:underline"
                      >
                        Open source <ExternalLink className="w-3 h-3" />
                      </a>
                    )}
                  </div>

                  <div className="pt-3 border-t border-[#243044] space-y-2.5">
                    <textarea
                      rows={2}
                      placeholder="Add reviewer note (e.g., LoA reference, Capex/O&M split, head confirmation)…"
                      value={draftNotes[item.project_id] ?? ""}
                      onChange={(e) =>
                        setDraftNotes((prev) => ({
                          ...prev,
                          [item.project_id]: e.target.value,
                        }))
                      }
                      className="w-full rounded-md border border-[#334155] bg-[#0B0F17] px-3 py-2 text-xs text-[#F1F5F9] placeholder:text-[#64748B] focus:outline-none focus:border-[#38BDF8]"
                    />
                    <div className="flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        disabled={isSaving}
                        onClick={() => submitDecision(item.project_id, "APPROVED")}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-semibold bg-[#064E3B] text-[#34D399] border border-[#34D399]/40 hover:bg-[#065F46] disabled:opacity-50"
                      >
                        <CheckCircle2 className="w-3.5 h-3.5" />
                        Approve
                      </button>
                      <button
                        type="button"
                        disabled={isSaving}
                        onClick={() => submitDecision(item.project_id, "HOLD")}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-semibold bg-[#78350F]/60 text-[#FCD34D] border border-[#FBBF24]/40 hover:bg-[#78350F] disabled:opacity-50"
                      >
                        <PauseCircle className="w-3.5 h-3.5" />
                        Hold
                      </button>
                      <button
                        type="button"
                        disabled={isSaving}
                        onClick={() => submitDecision(item.project_id, "NOTE")}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-medium bg-[#161F2E] text-[#F1F5F9] border border-[#334155] hover:border-[#38BDF8] disabled:opacity-50"
                      >
                        <MessageSquarePlus className="w-3.5 h-3.5" />
                        Save Note
                      </button>
                      {dec && (
                        <span className="ml-auto text-[11px] font-mono-num text-[#64748B]">
                          Last updated: {dec.decided_at.slice(0, 19).replace("T", " ")} UTC
                        </span>
                      )}
                    </div>
                  </div>
                </article>
              );
            })
          )}
        </section>
      </main>
    </div>
  );
}
