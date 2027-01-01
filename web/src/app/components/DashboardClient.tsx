"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { Download, Printer, SlidersHorizontal } from "lucide-react";
import type {
  CostBasisMode,
  DashboardPayload,
  DataMode,
  ProjectRecord,
  ScopeType,
} from "@/types/database";
import {
  computeStats,
  formatFactor,
  formatInrCr,
  formatNumber,
  getDisplayCost,
  REGIONS,
  SECTORS,
} from "@/lib/format";
import { KpiStrip } from "./KpiStrip";
import { RegionalRangeChart } from "./RegionalRangeChart";
import { BidSanityCalc } from "./BidSanityCalc";
import { ProjectDossierDrawer } from "./ProjectDossierDrawer";

const SCOPE_PILLS: ScopeType[] = ["Civil Only", "Civil + E&M", "Full Turnkey"];

export function DashboardClient({ payload }: { payload: DashboardPayload }) {
  const [activeSector, setActiveSector] = useState<string>("ALL");
  const [selectedRegion, setSelectedRegion] = useState<string>("ALL");
  const [selectedScopes, setSelectedScopes] = useState<ScopeType[]>([]);
  const [excludeLandIdc, setExcludeLandIdc] = useState(false);
  const [verifiedABOnly, setVerifiedABOnly] = useState(false);
  const [costBasis, setCostBasis] = useState<CostBasisMode>("jan2027");
  // Default to PROD now that 23 verified real records are promoted into data/infra_costs.db
  const [dataMode, setDataMode] = useState<DataMode>("prod");
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [activeProject, setActiveProject] = useState<ProjectRecord | null>(null);
  const popoverRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!filtersOpen) return;
    const handleClick = (e: MouseEvent) => {
      if (
        popoverRef.current &&
        !popoverRef.current.contains(e.target as Node)
      ) {
        setFiltersOpen(false);
      }
    };
    document.addEventListener("mousedown", handleClick);
    return () => document.removeEventListener("mousedown", handleClick);
  }, [filtersOpen]);

  const toggleScope = (scope: ScopeType) => {
    setSelectedScopes((prev) =>
      prev.includes(scope) ? prev.filter((s) => s !== scope) : [...prev, scope]
    );
  };

  const activeAdvancedCount =
    selectedScopes.length +
    (excludeLandIdc ? 1 : 0) +
    (verifiedABOnly ? 1 : 0);

  const activeSectorMeta = SECTORS.find((s) => s.key === activeSector);
  const activeUnit = activeSectorMeta?.unit ?? null;

  const visibleProjects = useMemo(() => {
    return payload.projects.filter((p) => {
      if (dataMode === "prod" && p.is_dummy === 1) return false;
      if (activeSector !== "ALL" && p.category !== activeSector) return false;
      if (selectedRegion !== "ALL" && p.region !== selectedRegion) return false;
      if (selectedScopes.length > 0 && !selectedScopes.includes(p.scope_type)) {
        return false;
      }
      if (verifiedABOnly) {
        if (
          !(
            (p.reliability_grade === "A" || p.reliability_grade === "B") &&
            p.verified_by_reviewer === 1
          )
        ) {
          return false;
        }
      }
      return true;
    });
  }, [
    payload.projects,
    dataMode,
    activeSector,
    selectedRegion,
    selectedScopes,
    verifiedABOnly,
  ]);

  const eligibleProjects = useMemo(() => {
    return visibleProjects.filter((p) => {
      const gradeOk =
        p.reliability_grade === "A" ||
        p.reliability_grade === "B" ||
        p.reliability_grade === "C";
      const verifiedOk = p.verified_by_reviewer === 1;
      const dummyOk = dataMode === "qa" || p.is_dummy === 0;
      return gradeOk && verifiedOk && dummyOk;
    });
  }, [visibleProjects, dataMode]);

  const activeStats = useMemo(() => {
    const unitValues = eligibleProjects.map(
      (p) => getDisplayCost(p, costBasis, excludeLandIdc).unitCr
    );
    return computeStats(unitValues);
  }, [eligibleProjects, costBasis, excludeLandIdc]);

  const dummyOnlyWarning =
    dataMode === "qa" &&
    payload.projects.length > 0 &&
    payload.projects.every((p) => p.is_dummy === 1);

  return (
    <div className="min-h-screen bg-[#F8F9FA] text-[#0F172A]">
      {/* Two-Tier Sticky Header */}
      <header className="sticky top-0 z-30 bg-white border-b border-[#E2E8F0] no-print">
        <div className="max-w-[1440px] mx-auto px-4 lg:px-6">
          {/* Tier 1: Brand + Cost Basis Toggle + Download Excel */}
          <div className="flex flex-wrap items-center justify-between gap-3 py-2.5 border-b border-[#E2E8F0]">
            <div className="flex items-center gap-3">
              <div className="w-2.5 h-6 bg-[#1D4ED8]" aria-hidden="true" />
              <div>
                <h1 className="text-sm font-semibold tracking-tight text-[#0F172A] leading-none">
                  TenderIndex
                </h1>
                <p className="text-[11px] text-[#475569] mt-0.5 leading-none">
                  Normalized to April 2026 (Latest Official Base 2011-12 WPI)
                </p>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <div className="inline-flex border border-[#CBD5E1] bg-[#F8F9FA]">
                <button
                  type="button"
                  onClick={() => setCostBasis("original")}
                  className={`px-2.5 py-1 text-[11px] font-medium transition-colors ${
                    costBasis === "original"
                      ? "bg-[#0F172A] text-white"
                      : "text-[#475569] hover:text-[#0F172A]"
                  }`}
                >
                  Original Reported
                </button>
                <button
                  type="button"
                  onClick={() => setCostBasis("jan2027")}
                  className={`px-2.5 py-1 text-[11px] font-medium transition-colors ${
                    costBasis === "jan2027"
                      ? "bg-[#1D4ED8] text-white"
                      : "text-[#475569] hover:text-[#0F172A]"
                  }`}
                >
                  Normalized Apr 2026
                </button>
              </div>

              <a
                href="/api/export"
                className="inline-flex items-center gap-1.5 px-3 py-1 text-[11px] font-semibold bg-[#1D4ED8] text-white hover:bg-[#1E40AF] border border-[#1D4ED8]"
              >
                <Download className="w-3.5 h-3.5" />
                Download Excel
              </a>
            </div>
          </div>

          {/* Tier 2: Sector Tabs + Region Dropdown + Filters & Mode Popover */}
          <div className="flex flex-wrap items-center justify-between gap-2">
            <nav
              className="flex items-center gap-1 overflow-x-auto -mb-px"
              aria-label="Sector tabs"
            >
              {SECTORS.map((sec) => {
                const active = activeSector === sec.key;
                return (
                  <button
                    key={sec.key}
                    type="button"
                    onClick={() => setActiveSector(sec.key)}
                    className={`whitespace-nowrap px-3 py-2 text-xs font-medium border-b-2 transition-colors ${
                      active
                        ? "border-[#1D4ED8] text-[#1D4ED8]"
                        : "border-transparent text-[#475569] hover:text-[#0F172A]"
                    }`}
                  >
                    {sec.label}
                  </button>
                );
              })}
            </nav>

            <div className="flex items-center gap-2 py-1.5">
              <label className="inline-flex items-center gap-1.5 text-[11px] text-[#475569]">
                <span className="uppercase tracking-wider font-medium">
                  Region
                </span>
                <select
                  value={selectedRegion}
                  onChange={(e) => setSelectedRegion(e.target.value)}
                  className="border border-[#CBD5E1] bg-white px-2 py-1 text-xs text-[#0F172A] focus:outline-none focus:border-[#1D4ED8]"
                >
                  <option value="ALL">All Regions</option>
                  {REGIONS.map((reg) => (
                    <option key={reg} value={reg}>
                      {reg}
                    </option>
                  ))}
                </select>
              </label>

              {/* Single Filters & Mode Popover */}
              <div className="relative" ref={popoverRef}>
                <button
                  type="button"
                  onClick={() => setFiltersOpen((prev) => !prev)}
                  className={`inline-flex items-center gap-1.5 px-2.5 py-1 text-xs font-medium border transition-colors ${
                    filtersOpen || activeAdvancedCount > 0
                      ? "border-[#1D4ED8] bg-[#EFF6FF] text-[#1D4ED8]"
                      : "border-[#CBD5E1] bg-white text-[#0F172A] hover:bg-[#F8F9FA]"
                  }`}
                >
                  <SlidersHorizontal className="w-3.5 h-3.5" />
                  <span>Filters & Mode</span>
                  <span className="font-mono-num text-[10px] px-1 bg-white border border-[#CBD5E1] text-[#0F172A]">
                    {dataMode.toUpperCase()}
                    {activeAdvancedCount > 0 ? ` · ${activeAdvancedCount}` : ""}
                  </span>
                </button>

                {filtersOpen && (
                  <div className="absolute right-0 mt-1.5 w-72 bg-white border border-[#CBD5E1] p-3.5 z-40 space-y-3">
                    {/* Dataset Mode */}
                    <div>
                      <div className="text-[10px] font-semibold uppercase tracking-wider text-[#475569] mb-1.5">
                        Dataset Mode
                      </div>
                      <div className="grid grid-cols-2 border border-[#CBD5E1] bg-[#F8F9FA]">
                        <button
                          type="button"
                          onClick={() => setDataMode("qa")}
                          className={`py-1 text-[11px] font-mono-num font-medium ${
                            dataMode === "qa"
                              ? "bg-[#D97706] text-white"
                              : "text-[#475569] hover:text-[#0F172A]"
                          }`}
                        >
                          QA (Test Data)
                        </button>
                        <button
                          type="button"
                          onClick={() => setDataMode("prod")}
                          className={`py-1 text-[11px] font-mono-num font-medium ${
                            dataMode === "prod"
                              ? "bg-[#0F172A] text-white"
                              : "text-[#475569] hover:text-[#0F172A]"
                          }`}
                        >
                          PROD (Verified)
                        </button>
                      </div>
                    </div>

                    {/* Verification Gate */}
                    <div className="pt-2 border-t border-[#E2E8F0]">
                      <label className="flex items-center justify-between gap-2 text-xs text-[#0F172A] cursor-pointer">
                        <span>Verified A/B Sources Only</span>
                        <input
                          type="checkbox"
                          checked={verifiedABOnly}
                          onChange={(e) => setVerifiedABOnly(e.target.checked)}
                          className="accent-[#1D4ED8] w-3.5 h-3.5"
                        />
                      </label>
                    </div>

                    {/* Scope Compatibility Pills */}
                    <div className="pt-2 border-t border-[#E2E8F0]">
                      <div className="text-[10px] font-semibold uppercase tracking-wider text-[#475569] mb-1.5">
                        Scope Compatibility
                      </div>
                      <div className="flex flex-wrap gap-1.5">
                        {SCOPE_PILLS.map((scope) => {
                          const selected = selectedScopes.includes(scope);
                          return (
                            <button
                              key={scope}
                              type="button"
                              onClick={() => toggleScope(scope)}
                              className={`px-2 py-0.5 text-[11px] border transition-colors ${
                                selected
                                  ? "bg-[#1D4ED8] text-white border-[#1D4ED8]"
                                  : "bg-white text-[#475569] border-[#CBD5E1] hover:text-[#0F172A]"
                              }`}
                            >
                              {scope}
                            </button>
                          );
                        })}
                        <button
                          type="button"
                          onClick={() => setExcludeLandIdc((prev) => !prev)}
                          className={`px-2 py-0.5 text-[11px] border transition-colors ${
                            excludeLandIdc
                              ? "bg-[#0F172A] text-white border-[#0F172A]"
                              : "bg-white text-[#475569] border-[#CBD5E1] hover:text-[#0F172A]"
                          }`}
                        >
                          Exclude Land/IDC
                        </button>
                      </div>
                    </div>

                    {/* Footer actions */}
                    <div className="pt-2 border-t border-[#E2E8F0] flex items-center justify-between">
                      <button
                        type="button"
                        onClick={() => {
                          setSelectedScopes([]);
                          setExcludeLandIdc(false);
                          setVerifiedABOnly(false);
                        }}
                        className="text-[11px] text-[#475569] hover:text-[#0F172A] underline"
                      >
                        Reset filters
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setFiltersOpen(false);
                          window.print();
                        }}
                        className="inline-flex items-center gap-1 px-2 py-1 text-[11px] font-medium border border-[#CBD5E1] bg-white text-[#0F172A] hover:bg-[#F8F9FA]"
                      >
                        <Printer className="w-3 h-3" />
                        Print
                      </button>
                    </div>
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main className="max-w-[1440px] mx-auto px-4 lg:px-6 py-4 space-y-4">
        {dummyOnlyWarning && (
          <div className="px-3.5 py-2 bg-[#FFFBEB] border border-[#FDE68A] text-[11px] text-[#92400E]">
            <strong>QA Mode Active:</strong> Showing synthetic seed records (
            <span className="font-mono-num">is_dummy=1</span>) and placeholder
            WPI/CPWD indices for formula and UI verification. Switch to{" "}
            <span className="font-mono-num font-semibold">PROD</span> inside
            Filters & Mode once verified project records are ingested.
          </div>
        )}

        {/* 1-line "How to read this" strip */}
        <div className="px-3.5 py-1.5 bg-white border border-[#E2E8F0] text-[11px] text-[#475569]">
          <span className="font-semibold text-[#0F172A] mr-1.5">
            How to read this:
          </span>
          Click any row to open its full dossier → switch to a Sector tab for
          apples-to-apples rates → export the 13-sheet Excel.
        </div>

        {/* KPI Strip (Category-Specific — NO Blended Cross-Category Avg) */}
        <KpiStrip
          activeSector={activeSector}
          activeUnit={activeUnit}
          costBasis={costBasis}
          visibleProjects={visibleProjects}
          eligibleProjects={eligibleProjects}
          stats={activeStats}
          excludeLandIdc={excludeLandIdc}
        />

        {/* Master Benchmark Data Table (Moved ABOVE Chart for immediate clickable rows) */}
        <section className="bg-white border border-[#E2E8F0]">
          <div className="flex flex-wrap items-center justify-between gap-2 px-4 py-2.5 border-b border-[#E2E8F0]">
            <h2 className="text-xs font-semibold uppercase tracking-wider text-[#0F172A]">
              Project Benchmark Register ({visibleProjects.length})
            </h2>
            <span className="text-[11px] text-[#475569]">
              Click any row to open the full 18-field Project Dossier Drawer
            </span>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-xs border-collapse">
              <thead className="bg-[#F8F9FA] border-b border-[#E2E8F0]">
                <tr>
                  <th className="text-left px-3 py-2 font-semibold text-[#475569] uppercase text-[10px] tracking-wider">
                    Project ID
                  </th>
                  <th className="text-left px-3 py-2 font-semibold text-[#475569] uppercase text-[10px] tracking-wider">
                    Project Name
                  </th>
                  <th className="text-left px-3 py-2 font-semibold text-[#475569] uppercase text-[10px] tracking-wider">
                    Category
                  </th>
                  <th className="text-left px-3 py-2 font-semibold text-[#475569] uppercase text-[10px] tracking-wider">
                    Region
                  </th>
                  <th className="text-left px-3 py-2 font-semibold text-[#475569] uppercase text-[10px] tracking-wider">
                    Scope
                  </th>
                  <th className="text-center px-3 py-2 font-semibold text-[#475569] uppercase text-[10px] tracking-wider">
                    Index
                  </th>
                  <th className="text-right px-3 py-2 font-semibold text-[#475569] uppercase text-[10px] tracking-wider">
                    Factor
                  </th>
                  <th className="text-right px-3 py-2 font-semibold text-[#475569] uppercase text-[10px] tracking-wider">
                    {costBasis === "jan2027"
                      ? "Apr 2026 Cost (₹ Cr)"
                      : "Reported Cost (₹ Cr)"}
                  </th>
                  <th className="text-right px-3 py-2 font-semibold text-[#475569] uppercase text-[10px] tracking-wider">
                    Qty
                  </th>
                  <th className="text-right px-3 py-2 font-semibold text-[#475569] uppercase text-[10px] tracking-wider">
                    Unit Rate (₹ Cr/u)
                  </th>
                  <th className="text-center px-3 py-2 font-semibold text-[#475569] uppercase text-[10px] tracking-wider">
                    Grade / Confidence
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E2E8F0]">
                {visibleProjects.length === 0 ? (
                  <tr>
                    <td
                      colSpan={11}
                      className="px-4 py-10 text-center text-xs text-[#475569]"
                    >
                      No records match the current filters.
                    </td>
                  </tr>
                ) : (
                  visibleProjects.map((p) => {
                    const amber =
                      p.reliability_grade === "D" || p.verified_by_reviewer === 0;
                    const display = getDisplayCost(p, costBasis, excludeLandIdc);
                    return (
                      <tr
                        key={p.project_id}
                        onClick={() => setActiveProject(p)}
                        className={`cursor-pointer transition-colors ${
                          amber
                            ? "bg-[#FFFBEB] hover:bg-[#FEF3C7]"
                            : "bg-white hover:bg-[#EFF6FF]/60"
                        }`}
                      >
                        <td className="px-3 py-2 font-mono-num font-semibold text-[#0F172A] whitespace-nowrap">
                          {p.project_id}
                        </td>
                        <td className="px-3 py-2 text-[#0F172A] min-w-[230px]">
                          <div className="font-medium leading-snug">
                            {p.project_name}
                          </div>
                          <div className="text-[11px] text-[#475569]">
                            {p.city}, {p.state} · {p.project_stage}
                          </div>
                        </td>
                        <td className="px-3 py-2 text-[#475569] whitespace-nowrap">
                          <div>{p.category}</div>
                          <div className="text-[11px] text-[#64748B]">
                            {p.benchmark_unit}
                          </div>
                        </td>
                        <td className="px-3 py-2 text-[#0F172A] whitespace-nowrap">
                          {p.region}
                        </td>
                        <td className="px-3 py-2 text-[#475569] whitespace-nowrap">
                          {p.scope_type}
                        </td>
                        <td className="px-3 py-2 text-center font-mono-num text-[#475569] whitespace-nowrap">
                          <div>{p.index_type}</div>
                          <div className="text-[10px]">
                            {p.price_level_date}
                          </div>
                        </td>
                        <td className="px-3 py-2 text-right font-mono-num text-[#475569] whitespace-nowrap">
                          {formatFactor(p.escalation_factor)}
                        </td>
                        <td className="px-3 py-2 text-right font-mono-num font-medium text-[#0F172A] whitespace-nowrap">
                          {formatInrCr(display.totalCr)}
                        </td>
                        <td className="px-3 py-2 text-right font-mono-num text-[#475569] whitespace-nowrap">
                          {formatNumber(p.primary_quantity)}
                        </td>
                        <td className="px-3 py-2 text-right font-mono-num font-semibold text-[#1D4ED8] whitespace-nowrap">
                          {formatInrCr(display.unitCr)}
                        </td>
                        <td className="px-3 py-2 text-center whitespace-nowrap">
                          <div className="inline-flex flex-col items-center gap-0.5">
                            <span
                              className={`inline-block px-1.5 py-0.5 text-[10px] font-mono-num font-semibold border ${
                                p.confidence_tier === "HUMAN_VERIFIED"
                                  ? "bg-[#0F172A] text-white border-[#0F172A]"
                                  : p.confidence_tier === "AUTO_VERIFIED"
                                    ? "bg-[#EFF6FF] text-[#1D4ED8] border-[#BFDBFE]"
                                    : "bg-[#FEF3C7] text-[#92400E] border-[#FDE68A]"
                              }`}
                            >
                              {p.reliability_grade} · {p.confidence_tier}
                            </span>
                          </div>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </section>

        {/* Regional Range Chart (empty n=0 regions hidden by default) */}
        <RegionalRangeChart
          eligibleProjects={eligibleProjects}
          activeSector={activeSector}
          activeUnit={activeUnit}
          costBasis={costBasis}
          excludeLandIdc={excludeLandIdc}
          onSelectProject={setActiveProject}
        />

        {/* Collapsible Bid Sanity Check Mini-Calculator */}
        <BidSanityCalc
          activeSector={activeSector}
          activeUnit={activeUnit}
          stats={activeStats}
        />

        <footer className="pb-4 flex flex-wrap items-center justify-between gap-2 text-[11px] text-[#475569]">
          <span>
            Source of truth:{" "}
            <span className="font-mono-num">data/infra_costs.db</span> ·
            Workbook:{" "}
            <span className="font-mono-num">
              exports/India_Infra_Cost_Benchmarks_Jan2027.xlsx
            </span>
          </span>
          <span className="font-mono-num">
            {payload.projects.length} total records · {payload.indices.length}{" "}
            index entries
          </span>
        </footer>
      </main>

      {/* Right-Side Slide-Over Project Dossier Drawer */}
      <ProjectDossierDrawer
        project={activeProject}
        costBasis={costBasis}
        onClose={() => setActiveProject(null)}
      />
    </div>
  );
}
