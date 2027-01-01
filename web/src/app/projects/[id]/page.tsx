import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft, ExternalLink, Download } from "lucide-react";
import { loadDashboardData } from "@/lib/db";
import { formatFactor, formatInrCr, formatNumber } from "@/lib/format";

export const dynamic = "force-dynamic";

export default async function ProjectDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const targetId = decodeURIComponent(id).toUpperCase();
  const payload = loadDashboardData();
  const project = payload.projects.find((p) => p.project_id === targetId);

  if (!project) {
    notFound();
  }

  const scopeText = `${project.scope_inclusions} ${project.scope_exclusions} ${project.physical_dimensions_notes ?? ""}`.toLowerCase();
  const hasComp = (cat: string) =>
    project.components.some((c) => c.component_category === cat);

  const scopeMatrix: Array<{ label: string; state: "INCL" | "EXCL" | "CHECK" }> = [
    { label: "Civil", state: hasComp("Civil") ? "INCL" : "CHECK" },
    { label: "E&M", state: hasComp("E&M") ? "INCL" : "CHECK" },
    { label: "Track", state: hasComp("Trackwork") ? "INCL" : "CHECK" },
    { label: "S&T", state: hasComp("S&T") ? "INCL" : "CHECK" },
    {
      label: "Land",
      state: project.includes_land_acquisition === 1 ? "INCL" : "EXCL",
    },
    {
      label: "Utility Shift",
      state: project.includes_utility_shifting === 1 ? "INCL" : "EXCL",
    },
    {
      label: "GST",
      state: project.includes_taxes_gst === 1 ? "INCL" : "EXCL",
    },
    {
      label: "IDC",
      state: project.includes_idc === 1 ? "INCL" : "EXCL",
    },
    {
      label: "O&M",
      state: scopeText.includes("o&m") ? "CHECK" : "EXCL",
    },
  ];

  return (
    <div className="min-h-screen bg-[#0B0F17] text-[#F1F5F9]">
      <header className="sticky top-0 z-20 bg-[#0B0F17]/95 backdrop-blur-sm border-b border-[#243044]">
        <div className="max-w-5xl mx-auto px-4 sm:px-6 py-3 flex flex-wrap items-center justify-between gap-3">
          <Link
            href={`/?project=${encodeURIComponent(project.project_id)}`}
            className="inline-flex items-center gap-1.5 text-xs text-[#94A3B8] hover:text-[#38BDF8]"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            Back to Dashboard
          </Link>
          <a
            href="/api/export"
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md text-[11px] font-semibold bg-[#38BDF8] text-[#0B0F17] hover:bg-[#7DD3FC]"
          >
            <Download className="w-3.5 h-3.5" />
            Download Excel
          </a>
        </div>
      </header>

      <main className="max-w-5xl mx-auto px-4 sm:px-6 py-6 space-y-5 text-xs">
        <section className="bg-[#111827] border border-[#243044] rounded-lg p-5 space-y-3">
          <div className="flex flex-wrap items-center gap-2">
            <span className="font-mono-num text-xs font-semibold px-2 py-0.5 rounded bg-[#161F2E] text-[#38BDF8] border border-[#334155]">
              {project.project_id}
            </span>
            <span className="font-mono-num text-[11px] font-semibold px-2 py-0.5 rounded bg-[#064E3B]/40 text-[#34D399] border border-[#34D399]/40">
              {project.verification_stage}
            </span>
            <span className="font-mono-num text-[11px] font-semibold px-2 py-0.5 rounded bg-[#38BDF8]/15 text-[#38BDF8] border border-[#38BDF8]/40">
              Grade {project.reliability_grade} · {project.confidence_tier}
            </span>
          </div>
          <h1 className="text-xl font-semibold text-[#F1F5F9]">
            {project.project_name}
          </h1>
          <p className="text-[#94A3B8]">
            {project.category} · {project.sub_category} · {project.city},{" "}
            {project.state} ({project.region})
          </p>
          <p className="text-[#E2E8F0] leading-relaxed">
            {project.project_description_scope}
          </p>
        </section>

        <section className="grid grid-cols-2 sm:grid-cols-4 gap-3">
          {[
            ["Base Cost", formatInrCr(project.base_cost_cr), project.base_cost_source],
            ["Escalation", formatFactor(project.escalation_factor), `${project.index_type} (${project.price_level_date})`],
            ["Norm Apr 2026", formatInrCr(project.normalized_jan2027_cost_cr), "₹ Crore"],
            ["Unit Rate", formatInrCr(project.unit_cost_jan2027), project.benchmark_unit],
          ].map(([label, val, sub]) => (
            <div
              key={label}
              className="bg-[#111827] border border-[#243044] rounded-lg p-4"
            >
              <div className="text-[10px] uppercase tracking-wider text-[#94A3B8]">
                {label}
              </div>
              <div className="mt-1 text-lg font-semibold font-mono-num text-[#F1F5F9]">
                {val}
              </div>
              <div className="text-[10px] text-[#64748B] mt-0.5">{sub}</div>
            </div>
          ))}
        </section>

        {/* Scope Matrix */}
        <section className="bg-[#111827] border border-[#243044] rounded-lg p-5 space-y-3">
          <h2 className="text-[11px] font-semibold uppercase tracking-wider text-[#94A3B8]">
            Scope Matrix (Civil · E&M · Track · S&T · Land · Utility · GST · IDC · O&M)
          </h2>
          <div className="grid grid-cols-3 sm:grid-cols-9 gap-2">
            {scopeMatrix.map((s) => (
              <div
                key={s.label}
                className={`rounded border px-2 py-2 text-center ${
                  s.state === "INCL"
                    ? "bg-[#064E3B]/35 border-[#34D399]/40 text-[#34D399]"
                    : s.state === "CHECK"
                      ? "bg-[#78350F]/35 border-[#FBBF24]/40 text-[#FCD34D]"
                      : "bg-[#0B0F17] border-[#243044] text-[#64748B]"
                }`}
              >
                <div className="text-[10px] font-medium">{s.label}</div>
                <div className="font-mono-num text-[10px] font-semibold mt-0.5">
                  {s.state}
                </div>
              </div>
            ))}
          </div>
          {(project.parent_project_id || project.revision_of_id) && (
            <div className="pt-2 border-t border-[#243044] text-[11px] text-[#CBD5E1] flex flex-wrap gap-3">
              {project.parent_project_id && (
                <span>
                  Parent:{" "}
                  <Link
                    href={`/projects/${encodeURIComponent(project.parent_project_id)}`}
                    className="font-mono-num text-[#38BDF8] hover:underline"
                  >
                    {project.parent_project_id}
                  </Link>
                </span>
              )}
              {project.revision_of_id && (
                <span>
                  Revision of:{" "}
                  <Link
                    href={`/projects/${encodeURIComponent(project.revision_of_id)}`}
                    className="font-mono-num text-[#38BDF8] hover:underline"
                  >
                    {project.revision_of_id}
                  </Link>
                </span>
              )}
            </div>
          )}
        </section>

        {/* Source & Quantity Summary */}
        <section className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div className="bg-[#111827] border border-[#243044] rounded-lg p-5 space-y-2">
            <h2 className="text-[11px] font-semibold uppercase tracking-wider text-[#94A3B8]">
              Physical Quantities & Location
            </h2>
            <div className="font-mono-num text-[#E2E8F0] space-y-1">
              <div>Primary Qty: {formatNumber(project.primary_quantity)} ({project.benchmark_unit})</div>
              <div>Route / Bore / Total km: {formatNumber(project.route_km)} / {formatNumber(project.individual_bore_km)} / {formatNumber(project.total_constructed_tunnel_km)}</div>
              <div>Capacity MW / MLD / Head m: {formatNumber(project.installed_capacity_mw)} / {formatNumber(project.capacity_mld)} / {formatNumber(project.pumping_head_m)}</div>
              <div>
                Coords:{" "}
                {project.lat !== null && project.lon !== null
                  ? `${project.lat.toFixed(4)}, ${project.lon.toFixed(4)} (${project.location_precision ?? "city_centroid"})`
                  : "—"}
              </div>
            </div>
          </div>

          <div className="bg-[#111827] border border-[#243044] rounded-lg p-5 space-y-2">
            <h2 className="text-[11px] font-semibold uppercase tracking-wider text-[#94A3B8]">
              Source Citation
            </h2>
            <div className="font-mono-num text-[11px] text-[#94A3B8]">
              {project.source_id} · {project.issuing_agency}
            </div>
            <div className="font-semibold text-[#F1F5F9]">
              {project.document_title}
            </div>
            <div className="text-[#94A3B8]">
              Ref: {project.page_table_ref ?? "—"}
            </div>
            {project.source_url && (
              <a
                href={project.source_url}
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-1 text-[#38BDF8] hover:underline font-medium"
              >
                Open Source <ExternalLink className="w-3.5 h-3.5" />
              </a>
            )}
          </div>
        </section>
      </main>
    </div>
  );
}
