"use client";

import { X, ExternalLink } from "lucide-react";
import type { CostBasisMode, ProjectRecord } from "@/types/database";
import { formatFactor, formatInrCr, formatNumber } from "@/lib/format";

interface ProjectDossierDrawerProps {
  project: ProjectRecord | null;
  costBasis: CostBasisMode;
  onClose: () => void;
}

const COMPONENT_COLORS: Record<string, string> = {
  Civil: "#0F2942",
  "E&M": "#1D4ED8",
  Trackwork: "#3B82F6",
  "S&T": "#60A5FA",
  "Taxes/GST": "#64748B",
  "Utility Shifting": "#94A3B8",
  "Land Acquisition": "#D97706",
  IDC: "#F59E0B",
  "General Charges & Contingencies": "#475569",
  Other: "#CBD5E1",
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
}: ProjectDossierDrawerProps) {
  if (!project) return null;

  const isAmber =
    project.reliability_grade === "D" || project.verified_by_reviewer === 0;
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
      {/* Flat translucent backdrop (no blur/glassmorphism) */}
      <div
        className="absolute inset-0 bg-[#0F172A]/35"
        onClick={onClose}
        aria-hidden="true"
      />

      {/* Right-side Dossier Panel */}
      <aside className="relative z-10 w-full max-w-2xl bg-white border-l border-[#CBD5E1] h-full flex flex-col overflow-hidden">
        {/* Header */}
        <header className="px-5 py-3.5 border-b border-[#E2E8F0] bg-[#F8F9FA] flex items-start justify-between gap-4">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2 mb-1">
              <span className="font-mono-num text-xs font-semibold px-1.5 py-0.5 bg-[#0F172A] text-white">
                {project.project_id}
              </span>
              <span
                className={`font-mono-num text-xs font-semibold px-1.5 py-0.5 border ${
                  isAmber
                    ? "bg-[#FEF3C7] text-[#92400E] border-[#FDE68A]"
                    : "bg-[#EFF6FF] text-[#1D4ED8] border-[#BFDBFE]"
                }`}
              >
                Grade {project.reliability_grade} ·{" "}
                {project.verified_by_reviewer === 1 ? "Verified" : "Unverified"}
              </span>
              <span
                className={`font-mono-num text-[11px] font-semibold px-1.5 py-0.5 border ${
                  project.confidence_tier === "HUMAN_VERIFIED"
                    ? "bg-[#0F172A] text-white border-[#0F172A]"
                    : project.confidence_tier === "AUTO_VERIFIED"
                      ? "bg-[#EFF6FF] text-[#1D4ED8] border-[#BFDBFE]"
                      : "bg-[#FEF3C7] text-[#92400E] border-[#FDE68A]"
                }`}
              >
                {project.confidence_tier}
              </span>
              {project.is_dummy === 1 && (
                <span className="font-mono-num text-[11px] font-medium px-1.5 py-0.5 bg-[#FFFBEB] text-[#92400E] border border-[#FDE68A]">
                  SYNTHETIC / DUMMY
                </span>
              )}
            </div>
            <h2 className="text-base font-semibold text-[#0F172A] leading-snug">
              {project.project_name}
            </h2>
            <p className="text-xs text-[#475569] mt-0.5">
              {project.category} · {project.sub_category} · {project.city},{" "}
              {project.state} ({project.region})
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 border border-[#E2E8F0] bg-white hover:bg-[#F1F5F9] text-[#475569]"
            aria-label="Close dossier"
          >
            <X className="w-4 h-4" />
          </button>
        </header>

        {/* Scrollable body */}
        <div className="flex-1 overflow-y-auto px-5 py-4 space-y-5 text-xs">
          {/* Cost Summary Grid (Fields 7-10 + Normalization) */}
          <section>
            <h3 className="text-[11px] font-semibold uppercase tracking-wider text-[#475569] mb-2">
              Cost Summary & April 2026 Normalization (₹ Crore)
            </h3>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-px bg-[#E2E8F0] border border-[#E2E8F0]">
              {[
                ["Original Est.", formatInrCr(project.original_est_cost_cr)],
                ["Awarded Value", formatInrCr(project.awarded_value_cr)],
                ["Revised Cost", formatInrCr(project.revised_cost_cr)],
                [
                  "Actual Completion",
                  formatInrCr(project.actual_completion_cost_cr),
                ],
                ["Selected Base", formatInrCr(project.base_cost_cr)],
                [
                  "Index / Period",
                  `${project.index_type} (${project.price_level_date})`,
                ],
                ["Escalation Factor", formatFactor(project.escalation_factor)],
                [
                  project.is_dummy === 1
                    ? "Norm Jan 2027 (Dummy)"
                    : "Norm Apr 2026",
                  formatInrCr(project.normalized_jan2027_cost_cr),
                ],
              ].map(([label, val]) => (
                <div key={label} className="bg-white px-2.5 py-2">
                  <div className="text-[10px] uppercase tracking-wider text-[#475569]">
                    {label}
                  </div>
                  <div className="mt-0.5 font-mono-num font-semibold text-[#0F172A]">
                    {val}
                  </div>
                </div>
              ))}
            </div>
            <p className="mt-1.5 text-[11px] text-[#475569]">
              Base cost selected from{" "}
              <span className="font-medium text-[#0F172A]">
                {BASE_COST_LABELS[project.base_cost_source] ??
                  project.base_cost_source}
              </span>{" "}
              · Original Index{" "}
              <span className="font-mono-num">
                {formatNumber(project.original_index_value)}
              </span>{" "}
              → Anchor Index{" "}
              <span className="font-mono-num">
                {formatNumber(project.jan2027_index_value)}
              </span>
              {project.is_dummy === 1 ? " (2027-01 dummy)" : " (2026-04 WPI)"}
            </p>
          </section>

          {/* Identification, Agencies & Timeline (Fields 1-6) */}
          <section>
            <h3 className="text-[11px] font-semibold uppercase tracking-wider text-[#475569] mb-2">
              Project Identification & Timeline
            </h3>
            <dl className="grid grid-cols-2 gap-x-4 gap-y-2 border border-[#E2E8F0] p-3 bg-[#F8F9FA]">
              <div>
                <dt className="text-[#475569]">Client Agency</dt>
                <dd className="font-medium text-[#0F172A]">
                  {project.client_agency}
                </dd>
              </div>
              <div>
                <dt className="text-[#475569]">Executing Agency</dt>
                <dd className="font-medium text-[#0F172A]">
                  {project.executing_agency}
                </dd>
              </div>
              <div>
                <dt className="text-[#475569]">Stage / Timeline</dt>
                <dd className="font-mono-num text-[#0F172A]">
                  {project.project_stage} · Award{" "}
                  {project.award_year ?? "—"} / Comp{" "}
                  {project.completion_year ?? "—"}
                </dd>
              </div>
              <div>
                <dt className="text-[#475569]">Scope Type</dt>
                <dd className="font-medium text-[#0F172A]">
                  {project.scope_type}
                </dd>
              </div>
              <div className="col-span-2">
                <dt className="text-[#475569]">Project Description & Scope</dt>
                <dd className="text-[#0F172A] mt-0.5 leading-relaxed">
                  {project.project_description_scope}
                </dd>
              </div>
            </dl>
          </section>

          {/* Physical Quantities & Companion Metrics (Fields 11-12) */}
          <section>
            <h3 className="text-[11px] font-semibold uppercase tracking-wider text-[#475569] mb-2">
              Physical Quantities & Companion Metrics
            </h3>
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-2 border border-[#E2E8F0] p-3">
              <div>
                <div className="text-[#475569]">Benchmark Unit</div>
                <div className="font-mono-num font-semibold text-[#1D4ED8]">
                  {project.benchmark_unit}
                </div>
              </div>
              <div>
                <div className="text-[#475569]">Primary Quantity</div>
                <div className="font-mono-num text-[#0F172A]">
                  {formatNumber(project.primary_quantity)}
                </div>
              </div>
              <div>
                <div className="text-[#475569]">
                  Unit Cost ({project.is_dummy === 1 ? "Jan 2027" : "Apr 2026"})
                </div>
                <div className="font-mono-num font-semibold text-[#0F172A]">
                  {formatInrCr(project.unit_cost_jan2027)}
                </div>
              </div>
              <div>
                <div className="text-[#475569]">Route / Bore / Total km</div>
                <div className="font-mono-num text-[#0F172A]">
                  {formatNumber(project.route_km)} /{" "}
                  {formatNumber(project.individual_bore_km)} /{" "}
                  {formatNumber(project.total_constructed_tunnel_km)}
                </div>
              </div>
              <div>
                <div className="text-[#475569]">Installed Capacity (MW)</div>
                <div className="font-mono-num text-[#0F172A]">
                  {formatNumber(project.installed_capacity_mw)}
                </div>
              </div>
              <div>
                <div className="text-[#475569]">MLD / Pumping Head (m)</div>
                <div className="font-mono-num text-[#0F172A]">
                  {formatNumber(project.capacity_mld)} /{" "}
                  {formatNumber(project.pumping_head_m)}
                </div>
              </div>
              {project.physical_dimensions_notes && (
                <div className="col-span-full pt-1 border-t border-[#E2E8F0] text-[#475569]">
                  {project.physical_dimensions_notes}
                </div>
              )}
            </div>
          </section>

          {/* Stacked Component Breakdown (Fields 13-14) */}
          <section>
            <div className="flex items-center justify-between mb-2">
              <h3 className="text-[11px] font-semibold uppercase tracking-wider text-[#475569]">
                Component Breakdown (
                {costBasis === "jan2027" ? "Normalized Apr 2026" : "Original"})
              </h3>
              <span className="font-mono-num text-[11px] text-[#475569]">
                Sum: {formatInrCr(totalComp)} Cr
              </span>
            </div>
            {/* Flat stacked horizontal bar */}
            <div className="flex h-4 w-full border border-[#CBD5E1] overflow-hidden mb-2">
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
                        COMPONENT_COLORS[c.component_category] ?? "#94A3B8",
                    }}
                    title={`${c.component_name}: ${formatInrCr(val)} Cr (${pct.toFixed(1)}%)`}
                  />
                );
              })}
            </div>
            <div className="border border-[#E2E8F0] overflow-x-auto">
              <table className="w-full text-[11px]">
                <thead className="bg-[#F8F9FA] border-b border-[#E2E8F0]">
                  <tr>
                    <th className="text-left px-2.5 py-1.5 font-semibold text-[#475569]">
                      Component
                    </th>
                    <th className="text-left px-2.5 py-1.5 font-semibold text-[#475569]">
                      Category
                    </th>
                    <th className="text-right px-2.5 py-1.5 font-semibold text-[#475569]">
                      Cost (₹ Cr)
                    </th>
                    <th className="text-right px-2.5 py-1.5 font-semibold text-[#475569]">
                      Share
                    </th>
                    <th className="text-right px-2.5 py-1.5 font-semibold text-[#475569]">
                      Unit Rate
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E2E8F0]">
                  {project.components.map((c) => {
                    const val =
                      costBasis === "jan2027"
                        ? c.normalized_component_cost_cr
                        : c.component_cost_cr;
                    const pct = totalComp > 0 ? (val / totalComp) * 100 : 0;
                    return (
                      <tr key={c.component_id}>
                        <td className="px-2.5 py-1.5 text-[#0F172A]">
                          <span
                            className="inline-block w-2 h-2 mr-1.5"
                            style={{
                              backgroundColor:
                                COMPONENT_COLORS[c.component_category] ??
                                "#94A3B8",
                            }}
                          />
                          {c.component_name}
                        </td>
                        <td className="px-2.5 py-1.5 text-[#475569]">
                          {c.component_category}
                        </td>
                        <td className="px-2.5 py-1.5 text-right font-mono-num text-[#0F172A]">
                          {formatInrCr(val)}
                        </td>
                        <td className="px-2.5 py-1.5 text-right font-mono-num text-[#475569]">
                          {pct.toFixed(1)}%
                        </td>
                        <td className="px-2.5 py-1.5 text-right font-mono-num text-[#475569]">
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

          {/* Methodology, Geology & Scope (Fields 15-17) */}
          <section className="space-y-2">
            <h3 className="text-[11px] font-semibold uppercase tracking-wider text-[#475569]">
              Methodology, Geology & Scope Boundaries
            </h3>
            <div className="border border-[#E2E8F0] divide-y divide-[#E2E8F0]">
              <div className="p-2.5">
                <div className="text-[#475569] font-medium">
                  Construction Methodology
                </div>
                <div className="text-[#0F172A] mt-0.5">
                  {project.construction_methodology ?? "—"}
                </div>
              </div>
              <div className="p-2.5">
                <div className="text-[#475569] font-medium">
                  Geology & Site Conditions
                </div>
                <div className="text-[#0F172A] mt-0.5">
                  {project.geology_site_conditions ?? "—"}
                </div>
              </div>
              <div className="p-2.5">
                <div className="text-[#475569] font-medium">
                  Regional Variance Drivers
                </div>
                <div className="text-[#0F172A] mt-0.5">
                  {project.regional_variance_drivers ?? "—"}
                </div>
              </div>
              <div className="p-2.5 grid grid-cols-1 sm:grid-cols-2 gap-3 bg-[#F8F9FA]">
                <div>
                  <div className="text-[#0F172A] font-semibold">
                    Scope Inclusions
                  </div>
                  <div className="text-[#475569] mt-0.5 leading-relaxed">
                    {project.scope_inclusions}
                  </div>
                </div>
                <div>
                  <div className="text-[#0F172A] font-semibold">
                    Scope Exclusions
                  </div>
                  <div className="text-[#475569] mt-0.5 leading-relaxed">
                    {project.scope_exclusions}
                  </div>
                </div>
              </div>
              <div className="p-2.5 flex flex-wrap gap-2">
                {[
                  ["Land Acq.", project.includes_land_acquisition],
                  ["Utility Shift", project.includes_utility_shifting],
                  ["Taxes/GST", project.includes_taxes_gst],
                  ["IDC", project.includes_idc],
                ].map(([label, flag]) => (
                  <span
                    key={label as string}
                    className={`px-2 py-0.5 text-[11px] font-mono-num border ${
                      flag === 1
                        ? "bg-[#EFF6FF] text-[#1D4ED8] border-[#BFDBFE]"
                        : "bg-white text-[#64748B] border-[#E2E8F0]"
                    }`}
                  >
                    {label}: {flag === 1 ? "INCL" : "EXCL"}
                  </span>
                ))}
              </div>
            </div>
          </section>

          {/* Source Citation (Field 18) */}
          <section>
            <h3 className="text-[11px] font-semibold uppercase tracking-wider text-[#475569] mb-2">
              Source Citation & Governance
            </h3>
            <div className="border border-[#E2E8F0] p-3 bg-[#F8F9FA]">
              <div className="font-mono-num text-[11px] text-[#475569]">
                {project.source_id} · {project.issuing_agency}
              </div>
              <div className="font-semibold text-[#0F172A] mt-0.5">
                {project.document_title}
              </div>
              <div className="text-[#475569] mt-0.5">
                Reference: {project.page_table_ref ?? "Not specified"}
              </div>
              {project.source_url ? (
                <a
                  href={project.source_url}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-1 mt-2 text-[#1D4ED8] hover:underline font-medium"
                >
                  Open Source Document <ExternalLink className="w-3.5 h-3.5" />
                </a>
              ) : (
                <div className="mt-2 text-[11px] text-[#64748B] font-mono-num">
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
