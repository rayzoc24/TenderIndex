"use client";

import Link from "next/link";
import { X, ExternalLink, ArrowUpRight } from "lucide-react";
import type { CostBasisMode, ProjectRecord } from "@/types/database";
import { formatFactor, formatInrCr, formatNumber } from "@/lib/format";

interface ProjectDossierDrawerProps {
  project: ProjectRecord | null;
  costBasis: CostBasisMode;
  onClose: () => void;
  onSelectProjectId?: (projectId: string) => void;
}

const COMPONENT_COLORS: Record<string, string> = {
  Civil: "#38BDF8",
  "E&M": "#818CF8",
  Trackwork: "#34D399",
  "S&T": "#22D3EE",
  "Taxes/GST": "#94A3B8",
  "Utility Shifting": "#64748B",
  "Land Acquisition": "#FBBF24",
  IDC: "#F97316",
  "General Charges & Contingencies": "#A78BFA",
  Other: "#3B82F6",
};

const BASE_COST_LABELS: Record<string, string> = {
  actual_completion_cost_cr: "Actual Completion Cost",
  awarded_value_cr: "Awarded Contract Value",
  original_est_cost_cr: "Original Estimated Cost",
};

export function ProjectDossierDrawer({
  project,
  costBasis,
  onClose,
  onSelectProjectId,
}: ProjectDossierDrawerProps) {
  if (!project) return null;

  const isAmber =
    project.reliability_grade === "D" || project.verified_by_reviewer === 0;
  const scopeText = `${project.scope_inclusions} ${project.scope_exclusions} ${project.physical_dimensions_notes ?? ""}`.toLowerCase();
  const hasComp = (cat: string) =>
    project.components.some((c) => c.component_category === cat);
  const scopeMatrix: Array<{ label: string; state: "INCL" | "EXCL" | "CHECK" }> = [
    { label: "Civil", state: hasComp("Civil") ? "INCL" : "CHECK" },
    { label: "E&M", state: hasComp("E&M") ? "INCL" : "CHECK" },
    { label: "Track", state: hasComp("Trackwork") ? "INCL" : "CHECK" },
    { label: "S&T", state: hasComp("S&T") ? "INCL" : "CHECK" },
    { label: "Land", state: project.includes_land_acquisition === 1 ? "INCL" : "EXCL" },
    { label: "Utility", state: project.includes_utility_shifting === 1 ? "INCL" : "EXCL" },
    { label: "GST", state: project.includes_taxes_gst === 1 ? "INCL" : "EXCL" },
    { label: "IDC", state: project.includes_idc === 1 ? "INCL" : "EXCL" },
    { label: "O&M", state: scopeText.includes("o&m") ? "CHECK" : "EXCL" },
  ];
  const totalComp = project.components.reduce(
    (s, c) =>
      s +
      (costBasis === "jan2027"
        ? c.normalized_component_cost_cr
        : c.component_cost_cr),
    0
  );

  return (
    <div className="fixed inset-0 z-50 flex justify-end">
      <div
        className="absolute inset-0 bg-black/65"
        onClick={onClose}
        aria-hidden="true"
      />

      <aside className="relative z-10 w-full sm:max-w-2xl bg-[#111827] border-l border-[#243044] h-full flex flex-col overflow-hidden text-[#F1F5F9]">
        {/* Header */}
        <header className="px-4 sm:px-6 py-4 border-b border-[#243044] bg-[#0B0F17] flex items-start justify-between gap-4">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2 mb-1.5">
              <span className="font-mono-num text-xs font-semibold px-2 py-0.5 rounded bg-[#161F2E] text-[#38BDF8] border border-[#334155]">
                {project.project_id}
              </span>
              <span
                className={`font-mono-num text-[11px] font-semibold px-2 py-0.5 rounded border ${
                  isAmber
                    ? "bg-[#78350F]/40 text-[#FCD34D] border-[#FBBF24]/40"
                    : "bg-[#064E3B]/40 text-[#34D399] border-[#34D399]/40"
                }`}
              >
                Grade {project.reliability_grade} ·{" "}
                {project.verified_by_reviewer === 1 ? "Verified" : "Unverified"}
              </span>
              <span
                className={`font-mono-num text-[11px] font-semibold px-2 py-0.5 rounded border ${
                  project.confidence_tier === "HUMAN_VERIFIED"
                    ? "bg-[#34D399]/20 text-[#34D399] border-[#34D399]/40"
                    : project.confidence_tier === "AUTO_VERIFIED"
                      ? "bg-[#38BDF8]/15 text-[#38BDF8] border-[#38BDF8]/40"
                      : project.confidence_tier === "NEEDS_REVIEW"
                        ? "bg-[#78350F]/40 text-[#FCD34D] border-[#FBBF24]/40"
                        : "bg-[#7F1D1D]/40 text-[#FCA5A5] border-[#F87171]/40"
                }`}
              >
                {project.confidence_tier}
              </span>
              {project.is_dummy === 1 && (
                <span className="font-mono-num text-[11px] font-medium px-2 py-0.5 rounded bg-[#78350F]/40 text-[#FCD34D] border border-[#FBBF24]/40">
                  SYNTHETIC / DUMMY
                </span>
              )}
            </div>
            <h2 className="text-base sm:text-lg font-semibold text-[#F1F5F9] leading-snug">
              {project.project_name}
            </h2>
            <p className="text-xs text-[#94A3B8] mt-1">
              {project.category} · {project.sub_category} · {project.city},{" "}
              {project.state} ({project.region})
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded border border-[#334155] bg-[#161F2E] hover:border-[#38BDF8] text-[#94A3B8] hover:text-[#F1F5F9] transition-colors shrink-0"
            aria-label="Close dossier"
          >
            <X className="w-4 h-4" />
          </button>
        </header>

        {/* Scrollable Body */}
        <div className="flex-1 overflow-y-auto px-4 sm:px-6 py-5 space-y-6 text-xs">
          {/* Cost Summary */}
          <section>
            <h3 className="text-[11px] font-semibold uppercase tracking-wider text-[#94A3B8] mb-2.5">
              Cost Summary & April 2026 Normalization (₹ Crore)
            </h3>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
              {[
                ["Original Est.", formatInrCr(project.original_est_cost_cr), false],
                ["Awarded Value", formatInrCr(project.awarded_value_cr), false],
                ["Revised Cost", formatInrCr(project.revised_cost_cr), false],
                [
                  "Actual Completion",
                  formatInrCr(project.actual_completion_cost_cr),
                  false,
                ],
                ["Selected Base", formatInrCr(project.base_cost_cr), false],
                [
                  "Index / Period",
                  `${project.index_type} (${project.price_level_date})`,
                  false,
                ],
                ["Escalation Factor", formatFactor(project.escalation_factor), false],
                [
                  project.is_dummy === 1
                    ? "Norm Jan 2027 (Dummy)"
                    : "Norm Apr 2026",
                  formatInrCr(project.normalized_jan2027_cost_cr),
                  true,
                ],
              ].map(([label, val, highlight]) => (
                <div
                  key={label as string}
                  className={`rounded-md px-3 py-2.5 border ${
                    highlight
                      ? "bg-[#38BDF8]/10 border-[#38BDF8]/40"
                      : "bg-[#0B0F17] border-[#243044]"
                  }`}
                >
                  <div className="text-[10px] uppercase tracking-wider text-[#94A3B8]">
                    {label as string}
                  </div>
                  <div
                    className={`mt-1 font-mono-num font-semibold text-sm ${
                      highlight ? "text-[#38BDF8]" : "text-[#F1F5F9]"
                    }`}
                  >
                    {val as string}
                  </div>
                </div>
              ))}
            </div>
            <p className="mt-2 text-[11px] text-[#94A3B8]">
              Base cost selected from{" "}
              <span className="font-medium text-[#F1F5F9]">
                {BASE_COST_LABELS[project.base_cost_source] ??
                  project.base_cost_source}
              </span>{" "}
              · Original Index{" "}
              <span className="font-mono-num text-[#E2E8F0]">
                {formatNumber(project.original_index_value)}
              </span>{" "}
              → Anchor Index{" "}
              <span className="font-mono-num text-[#38BDF8]">
                {formatNumber(project.jan2027_index_value)}
              </span>
              {project.is_dummy === 1 ? " (2027-01 dummy)" : " (2026-04 WPI)"}
            </p>
          </section>

          {/* Identification */}
          <section>
            <h3 className="text-[11px] font-semibold uppercase tracking-wider text-[#94A3B8] mb-2.5">
              Project Identification & Timeline
            </h3>
            <dl className="grid grid-cols-1 sm:grid-cols-2 gap-x-4 gap-y-3 rounded-md border border-[#243044] p-4 bg-[#0B0F17]">
              <div>
                <dt className="text-[#94A3B8]">Client Agency</dt>
                <dd className="font-medium text-[#F1F5F9] mt-0.5">
                  {project.client_agency}
                </dd>
              </div>
              <div>
                <dt className="text-[#94A3B8]">Executing Agency</dt>
                <dd className="font-medium text-[#F1F5F9] mt-0.5">
                  {project.executing_agency}
                </dd>
              </div>
              <div>
                <dt className="text-[#94A3B8]">Stage / Timeline</dt>
                <dd className="font-mono-num text-[#F1F5F9] mt-0.5">
                  {project.project_stage} · Award {project.award_year ?? "—"} /
                  Comp {project.completion_year ?? "—"}
                </dd>
              </div>
              <div>
                <dt className="text-[#94A3B8]">Scope Type</dt>
                <dd className="font-medium text-[#F1F5F9] mt-0.5">
                  {project.scope_type}
                </dd>
              </div>
              <div>
                <dt className="text-[#94A3B8]">Verification Stage</dt>
                <dd className="font-mono-num text-[#34D399] mt-0.5">
                  {project.verification_stage}
                </dd>
              </div>
              <div>
                <dt className="text-[#94A3B8]">Location / Precision</dt>
                <dd className="font-mono-num text-[#F1F5F9] mt-0.5">
                  {project.lat !== null && project.lon !== null
                    ? `${project.lat.toFixed(4)}, ${project.lon.toFixed(4)} (${project.location_precision ?? "city_centroid"})`
                    : "No coordinates"}
                </dd>
              </div>
              {(project.parent_project_id || project.revision_of_id) && (
                <div className="sm:col-span-2 flex flex-wrap gap-3">
                  <dt className="text-[#94A3B8] w-full">Lineage</dt>
                  {project.parent_project_id && (
                    <dd className="font-mono-num text-[#E2E8F0]">
                      Parent:{" "}
                      {onSelectProjectId ? (
                        <button
                          type="button"
                          onClick={() =>
                            onSelectProjectId(project.parent_project_id!)
                          }
                          className="text-[#38BDF8] hover:underline"
                        >
                          {project.parent_project_id}
                        </button>
                      ) : (
                        project.parent_project_id
                      )}
                    </dd>
                  )}
                  {project.revision_of_id && (
                    <dd className="font-mono-num text-[#E2E8F0]">
                      Revision of:{" "}
                      {onSelectProjectId ? (
                        <button
                          type="button"
                          onClick={() =>
                            onSelectProjectId(project.revision_of_id!)
                          }
                          className="text-[#38BDF8] hover:underline"
                        >
                          {project.revision_of_id}
                        </button>
                      ) : (
                        project.revision_of_id
                      )}
                    </dd>
                  )}
                </div>
              )}
              <div className="sm:col-span-2 pt-1">
                <Link
                  href={`/projects/${encodeURIComponent(project.project_id)}`}
                  className="inline-flex items-center gap-1 text-[11px] font-medium text-[#38BDF8] hover:underline"
                >
                  Open shareable page (/projects/{project.project_id})
                  <ArrowUpRight className="w-3 h-3" />
                </Link>
              </div>
              <div className="sm:col-span-2 pt-2 border-t border-[#243044]">
                <dt className="text-[#94A3B8]">Project Description & Scope</dt>
                <dd className="text-[#E2E8F0] mt-1 leading-relaxed">
                  {project.project_description_scope}
                </dd>
              </div>
            </dl>
          </section>

          {/* Bid Intelligence (L1 / L2 / L3) */}
          <section>
            <h3 className="text-[11px] font-semibold uppercase tracking-wider text-[#94A3B8] mb-2.5">
              Bid Intelligence (L1 / L2 / L3)
            </h3>
            {project.bids && project.bids.length > 0 ? (
              <div className="rounded-md border border-[#243044] overflow-x-auto bg-[#0B0F17]">
                <table className="w-full text-[11px]">
                  <thead className="bg-[#161F2E] border-b border-[#243044]">
                    <tr>
                      <th className="text-left px-3 py-2 font-semibold text-[#94A3B8]">
                        Rank
                      </th>
                      <th className="text-left px-3 py-2 font-semibold text-[#94A3B8]">
                        Bidder
                      </th>
                      <th className="text-right px-3 py-2 font-semibold text-[#94A3B8]">
                        Quoted (₹ Cr)
                      </th>
                      <th className="text-right px-3 py-2 font-semibold text-[#94A3B8]">
                        vs Est.
                      </th>
                      <th className="text-left px-3 py-2 font-semibold text-[#94A3B8]">
                        Status
                      </th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#243044]">
                    {project.bids.map((b) => (
                      <tr key={b.bid_id}>
                        <td className="px-3 py-2 font-mono-num font-semibold text-[#38BDF8]">
                          {b.bid_rank}
                        </td>
                        <td className="px-3 py-2 text-[#F1F5F9]">
                          {b.source_url ? (
                            <a
                              href={b.source_url}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="hover:underline text-[#38BDF8]"
                            >
                              {b.bidder_name}
                            </a>
                          ) : (
                            b.bidder_name
                          )}
                        </td>
                        <td className="px-3 py-2 text-right font-mono-num text-[#F1F5F9]">
                          {formatInrCr(b.quoted_cost_cr)}
                        </td>
                        <td className="px-3 py-2 text-right font-mono-num text-[#94A3B8]">
                          {b.pct_diff_vs_est !== null
                            ? `${b.pct_diff_vs_est > 0 ? "+" : ""}${b.pct_diff_vs_est.toFixed(1)}%`
                            : "—"}
                        </td>
                        <td className="px-3 py-2 text-[#E2E8F0]">
                          {b.bid_status}
                          {b.bid_date ? (
                            <span className="ml-1.5 text-[10px] font-mono-num text-[#64748B]">
                              {b.bid_date}
                            </span>
                          ) : null}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ) : (
              <div className="rounded-md border border-[#243044] bg-[#0B0F17] px-4 py-2.5 text-[11px] text-[#94A3B8]">
                Not recorded — competitive L1/L2/L3 quotes are never fabricated.{" "}
                <span className="text-[#CBD5E1]">awarded_value_cr</span> remains
                the normalization anchor.
              </div>
            )}
          </section>

          {/* Physical Quantities */}
          <section>
            <h3 className="text-[11px] font-semibold uppercase tracking-wider text-[#94A3B8] mb-2.5">
              Physical Quantities & Companion Metrics
            </h3>
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 rounded-md border border-[#243044] bg-[#0B0F17] p-4">
              <div>
                <div className="text-[#94A3B8]">Benchmark Unit</div>
                <div className="font-mono-num font-semibold text-[#38BDF8] mt-0.5">
                  {project.benchmark_unit}
                </div>
              </div>
              <div>
                <div className="text-[#94A3B8]">Primary Quantity</div>
                <div className="font-mono-num text-[#F1F5F9] mt-0.5">
                  {formatNumber(project.primary_quantity)}
                </div>
              </div>
              <div>
                <div className="text-[#94A3B8]">
                  Unit Cost ({project.is_dummy === 1 ? "Jan 2027" : "Apr 2026"})
                </div>
                <div className="font-mono-num font-semibold text-[#34D399] mt-0.5">
                  {formatInrCr(project.unit_cost_jan2027)}
                </div>
              </div>
              <div>
                <div className="text-[#94A3B8]">Route / Bore / Total km</div>
                <div className="font-mono-num text-[#F1F5F9] mt-0.5">
                  {formatNumber(project.route_km)} /{" "}
                  {formatNumber(project.individual_bore_km)} /{" "}
                  {formatNumber(project.total_constructed_tunnel_km)}
                </div>
              </div>
              <div>
                <div className="text-[#94A3B8]">Installed Capacity (MW)</div>
                <div className="font-mono-num text-[#F1F5F9] mt-0.5">
                  {formatNumber(project.installed_capacity_mw)}
                </div>
              </div>
              <div>
                <div className="text-[#94A3B8]">MLD / Pumping Head (m)</div>
                <div className="font-mono-num text-[#F1F5F9] mt-0.5">
                  {formatNumber(project.capacity_mld)} /{" "}
                  {formatNumber(project.pumping_head_m)}
                </div>
              </div>
              {project.physical_dimensions_notes && (
                <div className="col-span-full pt-2 border-t border-[#243044] text-[#94A3B8] leading-relaxed">
                  {project.physical_dimensions_notes}
                </div>
              )}
            </div>
          </section>

          {/* Component Breakdown */}
          <section>
            <div className="flex items-center justify-between mb-2.5">
              <h3 className="text-[11px] font-semibold uppercase tracking-wider text-[#94A3B8]">
                Component Breakdown (
                {costBasis === "jan2027" ? "Normalized Apr 2026" : "Original"})
              </h3>
              <span className="font-mono-num text-[11px] text-[#E2E8F0]">
                Sum: {formatInrCr(totalComp)} Cr
              </span>
            </div>
            <div className="flex h-4 w-full rounded overflow-hidden border border-[#334155] mb-3">
              {project.components.map((c) => {
                const val =
                  costBasis === "jan2027"
                    ? c.normalized_component_cost_cr
                    : c.component_cost_cr;
                const pct = totalComp > 0 ? (val / totalComp) * 100 : 0;
                return (
                  <div
                    key={c.component_id}
                    style={{
                      width: `${pct}%`,
                      backgroundColor:
                        COMPONENT_COLORS[c.component_category] ?? "#64748B",
                    }}
                    title={`${c.component_name}: ${formatInrCr(val)} Cr (${pct.toFixed(1)}%)`}
                  />
                );
              })}
            </div>
            <div className="rounded-md border border-[#243044] overflow-x-auto bg-[#0B0F17]">
              <table className="w-full text-[11px]">
                <thead className="bg-[#161F2E] border-b border-[#243044]">
                  <tr>
                    <th className="text-left px-3 py-2 font-semibold text-[#94A3B8]">
                      Component
                    </th>
                    <th className="text-left px-3 py-2 font-semibold text-[#94A3B8]">
                      Category
                    </th>
                    <th className="text-right px-3 py-2 font-semibold text-[#94A3B8]">
                      Cost (₹ Cr)
                    </th>
                    <th className="text-right px-3 py-2 font-semibold text-[#94A3B8]">
                      Share
                    </th>
                    <th className="text-right px-3 py-2 font-semibold text-[#94A3B8]">
                      Unit Rate
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#243044]">
                  {project.components.map((c) => {
                    const val =
                      costBasis === "jan2027"
                        ? c.normalized_component_cost_cr
                        : c.component_cost_cr;
                    const pct = totalComp > 0 ? (val / totalComp) * 100 : 0;
                    return (
                      <tr key={c.component_id}>
                        <td className="px-3 py-2 text-[#F1F5F9]">
                          <span
                            className="inline-block w-2 h-2 rounded-sm mr-2"
                            style={{
                              backgroundColor:
                                COMPONENT_COLORS[c.component_category] ??
                                "#64748B",
                            }}
                          />
                          {c.component_name}
                        </td>
                        <td className="px-3 py-2 text-[#94A3B8]">
                          {c.component_category}
                        </td>
                        <td className="px-3 py-2 text-right font-mono-num text-[#F1F5F9]">
                          {formatInrCr(val)}
                        </td>
                        <td className="px-3 py-2 text-right font-mono-num text-[#94A3B8]">
                          {pct.toFixed(1)}%
                        </td>
                        <td className="px-3 py-2 text-right font-mono-num text-[#94A3B8]">
                          {c.unit_rate !== null
                            ? `${formatNumber(c.unit_rate)} ${c.unit_measure ?? ""}`
                            : "—"}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </section>

          {/* Methodology, Geology & Scope */}
          <section>
            <h3 className="text-[11px] font-semibold uppercase tracking-wider text-[#94A3B8] mb-2.5">
              Methodology, Geology & Scope Boundaries
            </h3>
            <div className="rounded-md border border-[#243044] bg-[#0B0F17] divide-y divide-[#243044]">
              <div className="p-3.5">
                <div className="text-[#94A3B8] font-medium">
                  Construction Methodology
                </div>
                <div className="text-[#F1F5F9] mt-1">
                  {project.construction_methodology ?? "—"}
                </div>
              </div>
              <div className="p-3.5">
                <div className="text-[#94A3B8] font-medium">
                  Geology & Site Conditions
                </div>
                <div className="text-[#F1F5F9] mt-1">
                  {project.geology_site_conditions ?? "—"}
                </div>
              </div>
              <div className="p-3.5">
                <div className="text-[#94A3B8] font-medium">
                  Regional Variance Drivers
                </div>
                <div className="text-[#F1F5F9] mt-1">
                  {project.regional_variance_drivers ?? "—"}
                </div>
              </div>
              <div className="p-3.5 grid grid-cols-1 sm:grid-cols-2 gap-4 bg-[#161F2E]/50">
                <div>
                  <div className="text-[#34D399] font-semibold">
                    Scope Inclusions
                  </div>
                  <div className="text-[#E2E8F0] mt-1 leading-relaxed">
                    {project.scope_inclusions}
                  </div>
                </div>
                <div>
                  <div className="text-[#FBBF24] font-semibold">
                    Scope Exclusions
                  </div>
                  <div className="text-[#E2E8F0] mt-1 leading-relaxed">
                    {project.scope_exclusions}
                  </div>
                </div>
              </div>
              <div className="p-3.5">
                <div className="text-[10px] uppercase tracking-wider text-[#94A3B8] font-semibold mb-2">
                  Scope Matrix (9 Core Categories)
                </div>
                <div className="grid grid-cols-3 sm:grid-cols-9 gap-1.5">
                  {scopeMatrix.map((s) => (
                    <div
                      key={s.label}
                      className={`rounded px-1.5 py-1.5 text-center border ${
                        s.state === "INCL"
                          ? "bg-[#064E3B]/35 text-[#34D399] border-[#34D399]/40"
                          : s.state === "CHECK"
                            ? "bg-[#78350F]/35 text-[#FCD34D] border-[#FBBF24]/40"
                            : "bg-[#111827] text-[#64748B] border-[#243044]"
                      }`}
                    >
                      <div className="text-[10px] font-medium">{s.label}</div>
                      <div className="font-mono-num text-[9px] font-semibold">
                        {s.state}
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          </section>

          {/* Source Citation */}
          <section>
            <h3 className="text-[11px] font-semibold uppercase tracking-wider text-[#94A3B8] mb-2.5">
              Source Citation & Governance
            </h3>
            <div className="rounded-md border border-[#243044] p-4 bg-[#0B0F17]">
              <div className="font-mono-num text-[11px] text-[#94A3B8]">
                {project.source_id} · {project.issuing_agency}
              </div>
              <div className="font-semibold text-[#F1F5F9] mt-1">
                {project.document_title}
              </div>
              <div className="text-[#94A3B8] mt-1">
                Reference: {project.page_table_ref ?? "Not specified"}
              </div>
              {project.source_url ? (
                <a
                  href={project.source_url}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-1.5 mt-2.5 text-[#38BDF8] hover:text-[#7DD3FC] font-medium"
                >
                  Open Source Document <ExternalLink className="w-3.5 h-3.5" />
                </a>
              ) : (
                <div className="mt-2.5 text-[11px] text-[#64748B] font-mono-num">
                  Local / offline reference (no external URL attached)
                </div>
              )}
            </div>
          </section>
        </div>
      </aside>
    </div>
  );
}
