"use client";

import dynamic from "next/dynamic";
import { useEffect, useMemo, useRef, useState } from "react";
import {
  Download,
  Printer,
  SlidersHorizontal,
  ChevronRight,
  ChevronLeft,
  ArrowUpDown,
  Map as MapIcon,
  Table2,
  ShieldAlert,
  Search,
  X,
} from "lucide-react";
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
import { ROLE_CAPABILITIES, ROLES, type UserRole } from "@/lib/auth";
import { KpiStrip } from "./KpiStrip";
import { RegionalRangeChart } from "./RegionalRangeChart";
import { RateTrendChart } from "./RateTrendChart";
import { BidSanityCalc } from "./BidSanityCalc";
import { ProjectDossierDrawer } from "./ProjectDossierDrawer";

const CorridorMap = dynamic(() => import("./CorridorMap"), {
  ssr: false,
  loading: () => (
    <div className="h-[460px] flex items-center justify-center text-xs text-[#94A3B8] bg-[#0B0F17] border-t border-[#243044]">
      Loading corridor map…
    </div>
  ),
});

const SCOPE_PILLS: ScopeType[] = ["Civil Only", "Civil + E&M", "Full Turnkey"];
type ViewMode = "table" | "map";
type SortKey = "project_id" | "factor" | "totalCr" | "qty" | "unitCr";
type SortDir = "asc" | "desc";
const PAGE_SIZE = 10;

function tierBadgeClasses(tier: ProjectRecord["confidence_tier"]): string {
  if (tier === "HUMAN_VERIFIED") {
    return "bg-[#34D399]/20 text-[#34D399] border-[#34D399]/40";
  }
  if (tier === "AUTO_VERIFIED") {
    return "bg-[#38BDF8]/15 text-[#38BDF8] border-[#38BDF8]/40";
  }
  if (tier === "NEEDS_REVIEW") {
    return "bg-[#78350F]/40 text-[#FCD34D] border-[#FBBF24]/40";
  }
  return "bg-[#7F1D1D]/40 text-[#FCA5A5] border-[#F87171]/40";
}

export function DashboardClient({ payload }: { payload: DashboardPayload }) {
  const [activeSector, setActiveSector] = useState<string>("ALL");
  const [selectedRegion, setSelectedRegion] = useState<string>("ALL");
  const [selectedScopes, setSelectedScopes] = useState<ScopeType[]>([]);
  const [searchQuery, setSearchQuery] = useState<string>("");
  const [excludeLandIdc, setExcludeLandIdc] = useState(false);
  const [verifiedABOnly, setVerifiedABOnly] = useState(false);
  const [costBasis, setCostBasis] = useState<CostBasisMode>("jan2027");
  const [dataMode, setDataMode] = useState<DataMode>("prod");
  const [viewMode, setViewMode] = useState<ViewMode>("table");
  const [sortKey, setSortKey] = useState<SortKey>("project_id");
  const [sortDir, setSortDir] = useState<SortDir>("asc");
  const [page, setPage] = useState<number>(1);
  const [showAllRows, setShowAllRows] = useState<boolean>(false);
  const [role, setRole] = useState<UserRole>("Analyst");
  const [hydrated, setHydrated] = useState(false);

  const [filtersOpen, setFiltersOpen] = useState(false);
  const [activeProject, setActiveProject] = useState<ProjectRecord | null>(null);
  const popoverRef = useRef<HTMLDivElement | null>(null);

  // Hydrate initial filter/sort/pagination/view state from URL query params
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const sec = params.get("sector");
    if (sec) setActiveSector(sec);
    const reg = params.get("region");
    if (reg) setSelectedRegion(reg);
    const scopes = params.get("scope");
    if (scopes) {
      const valid = scopes
        .split(",")
        .filter((s): s is ScopeType => SCOPE_PILLS.includes(s as ScopeType));
      setSelectedScopes(valid);
    }
    if (params.get("exclLand") === "1") setExcludeLandIdc(true);
    if (params.get("abOnly") === "1") setVerifiedABOnly(true);
    const basis = params.get("basis");
    if (basis === "original" || basis === "jan2027") setCostBasis(basis);
    const mode = params.get("mode");
    if (mode === "qa" || mode === "prod") setDataMode(mode);
    const view = params.get("view");
    if (view === "table" || view === "map") setViewMode(view);
    const sk = params.get("sort");
    if (
      sk === "project_id" ||
      sk === "factor" ||
      sk === "totalCr" ||
      sk === "qty" ||
      sk === "unitCr"
    ) {
      setSortKey(sk);
    }
    const sd = params.get("dir");
    if (sd === "asc" || sd === "desc") setSortDir(sd);
    const pg = Number.parseInt(params.get("page") ?? "", 10);
    if (Number.isFinite(pg) && pg > 0) setPage(pg);
    if (params.get("pageSize") === "all") setShowAllRows(true);
    const qParam = params.get("q");
    if (qParam) setSearchQuery(qParam);
    const projParam = params.get("project");
    if (projParam) {
      const match = payload.projects.find(
        (p) => p.project_id === projParam.toUpperCase()
      );
      if (match) setActiveProject(match);
    }
    setHydrated(true);
  }, [payload.projects]);

  // Persist active state back to URL query string without page reload
  useEffect(() => {
    if (!hydrated) return;
    const params = new URLSearchParams();
    if (activeSector !== "ALL") params.set("sector", activeSector);
    if (selectedRegion !== "ALL") params.set("region", selectedRegion);
    if (selectedScopes.length > 0) params.set("scope", selectedScopes.join(","));
    if (excludeLandIdc) params.set("exclLand", "1");
    if (verifiedABOnly) params.set("abOnly", "1");
    if (costBasis !== "jan2027") params.set("basis", costBasis);
    if (dataMode !== "prod") params.set("mode", dataMode);
    if (viewMode !== "table") params.set("view", viewMode);
    if (sortKey !== "project_id") params.set("sort", sortKey);
    if (sortDir !== "asc") params.set("dir", sortDir);
    if (showAllRows) params.set("pageSize", "all");
    else if (page > 1) params.set("page", String(page));
    if (searchQuery.trim()) params.set("q", searchQuery.trim());
    if (activeProject) params.set("project", activeProject.project_id);

    const qs = params.toString();
    const nextUrl = qs ? `${window.location.pathname}?${qs}` : window.location.pathname;
    window.history.replaceState(null, "", nextUrl);
  }, [
    hydrated,
    activeSector,
    selectedRegion,
    selectedScopes,
    excludeLandIdc,
    verifiedABOnly,
    costBasis,
    dataMode,
    viewMode,
    sortKey,
    sortDir,
    page,
    showAllRows,
    searchQuery,
    activeProject,
  ]);

  // Enforce Viewer read-only stub capability (cannot enable QA mode)
  const caps = ROLE_CAPABILITIES[role];
  useEffect(() => {
    if (!caps.canSwitchQaMode && dataMode === "qa") {
      setDataMode("prod");
    }
  }, [caps.canSwitchQaMode, dataMode]);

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
    setPage(1);
    setSelectedScopes((prev) =>
      prev.includes(scope) ? prev.filter((s) => s !== scope) : [...prev, scope]
    );
  };

  const handleSort = (key: SortKey) => {
    setPage(1);
    if (sortKey === key) {
      setSortDir((prev) => (prev === "asc" ? "desc" : "asc"));
    } else {
      setSortKey(key);
      setSortDir(key === "project_id" ? "asc" : "desc");
    }
  };

  const activeAdvancedCount =
    selectedScopes.length +
    (excludeLandIdc ? 1 : 0) +
    (verifiedABOnly ? 1 : 0);

  const activeSectorMeta = SECTORS.find((s) => s.key === activeSector);
  const activeUnit = activeSectorMeta?.unit ?? null;

  const hasAnyFilter =
    activeSector !== "ALL" ||
    selectedRegion !== "ALL" ||
    selectedScopes.length > 0 ||
    excludeLandIdc ||
    verifiedABOnly ||
    searchQuery.trim().length > 0;

  const clearAllFilters = () => {
    setActiveSector("ALL");
    setSelectedRegion("ALL");
    setSelectedScopes([]);
    setExcludeLandIdc(false);
    setVerifiedABOnly(false);
    setSearchQuery("");
    setPage(1);
  };

  const visibleProjects = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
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
      if (q) {
        const hay = [
          p.project_id,
          p.project_name,
          p.client_agency,
          p.executing_agency,
          p.construction_methodology ?? "",
          p.city,
          p.state,
          p.sub_category,
        ]
          .join(" ")
          .toLowerCase();
        if (!hay.includes(q)) return false;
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
    searchQuery,
  ]);

  const sortedProjects = useMemo(() => {
    const arr = [...visibleProjects];
    const dir = sortDir === "asc" ? 1 : -1;
    arr.sort((a, b) => {
      if (sortKey === "project_id") {
        return a.project_id.localeCompare(b.project_id) * dir;
      }
      if (sortKey === "factor") {
        return (a.escalation_factor - b.escalation_factor) * dir;
      }
      if (sortKey === "qty") {
        return (a.primary_quantity - b.primary_quantity) * dir;
      }
      const da = getDisplayCost(a, costBasis, excludeLandIdc);
      const db = getDisplayCost(b, costBasis, excludeLandIdc);
      return sortKey === "totalCr"
        ? (da.totalCr - db.totalCr) * dir
        : (da.unitCr - db.unitCr) * dir;
    });
    return arr;
  }, [visibleProjects, sortKey, sortDir, costBasis, excludeLandIdc]);

  const totalPages = showAllRows
    ? 1
    : Math.max(1, Math.ceil(sortedProjects.length / PAGE_SIZE));
  const safePage = Math.min(page, totalPages);
  const pagedProjects = showAllRows
    ? sortedProjects
    : sortedProjects.slice((safePage - 1) * PAGE_SIZE, safePage * PAGE_SIZE);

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

  const showQaBanner = dataMode === "qa";

  return (
    <div className="min-h-screen bg-[#0B0F17] text-[#F1F5F9]">
      {/* Two-Tier Sticky Dark Precision Header */}
      <header className="sticky top-0 z-30 bg-[#0B0F17]/95 backdrop-blur-sm border-b border-[#243044] no-print">
        <div className="max-w-[1600px] mx-auto px-4 sm:px-6 lg:px-8">
          {/* Tier 1: Brand + Cost Basis Toggle + Download Excel */}
          <div className="flex flex-wrap items-center justify-between gap-3 py-3 border-b border-[#1E293B]">
            <div className="flex items-center gap-3 min-w-0">
              <div
                className="w-2.5 h-7 rounded-sm bg-[#38BDF8] shrink-0"
                aria-hidden="true"
              />
              <div className="min-w-0">
                <h1 className="text-base font-semibold tracking-tight text-[#F1F5F9] leading-none">
                  TenderIndex
                </h1>
                <p className="text-[11px] text-[#94A3B8] mt-1 leading-none truncate">
                  Normalized to April 2026 (Latest Official Base 2011-12 WPI)
                </p>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <div className="inline-flex rounded-md border border-[#334155] bg-[#111827] p-0.5">
                <button
                  type="button"
                  onClick={() => setCostBasis("original")}
                  className={`px-2.5 sm:px-3 py-1 rounded text-[11px] font-medium transition-colors ${
                    costBasis === "original"
                      ? "bg-[#334155] text-[#F1F5F9]"
                      : "text-[#94A3B8] hover:text-[#F1F5F9]"
                  }`}
                >
                  Original Reported
                </button>
                <button
                  type="button"
                  onClick={() => setCostBasis("jan2027")}
                  className={`px-2.5 sm:px-3 py-1 rounded text-[11px] font-medium transition-colors ${
                    costBasis === "jan2027"
                      ? "bg-[#2563EB] text-white"
                      : "text-[#94A3B8] hover:text-[#F1F5F9]"
                  }`}
                >
                  Normalized Apr 2026
                </button>
              </div>

              <a
                href="/api/export"
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md text-[11px] font-semibold bg-[#38BDF8] text-[#0B0F17] hover:bg-[#7DD3FC] transition-colors"
              >
                <Download className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">Download Excel</span>
                <span className="sm:hidden">Excel</span>
              </a>
            </div>
          </div>

          {/* Tier 2: Sector Tabs + Region Dropdown + Filters & Mode Popover */}
          <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-2 py-1">
            <nav
              className="flex items-center gap-1 overflow-x-auto -mb-px pb-1 md:pb-0"
              aria-label="Sector tabs"
            >
              {SECTORS.map((sec) => {
                const active = activeSector === sec.key;
                return (
                  <button
                    key={sec.key}
                    type="button"
                    onClick={() => {
                      setActiveSector(sec.key);
                      setPage(1);
                    }}
                    className={`whitespace-nowrap px-3 py-2 text-xs font-medium border-b-2 transition-colors ${
                      active
                        ? "border-[#38BDF8] text-[#38BDF8]"
                        : "border-transparent text-[#94A3B8] hover:text-[#F1F5F9]"
                    }`}
                  >
                    {sec.label}
                  </button>
                );
              })}
            </nav>

            <div className="flex items-center justify-between md:justify-end gap-2 py-1.5">
              <label className="inline-flex items-center gap-2 text-[11px] text-[#94A3B8]">
                <span className="uppercase tracking-wider font-medium">
                  Region
                </span>
                <select
                  value={selectedRegion}
                  onChange={(e) => {
                    setSelectedRegion(e.target.value);
                    setPage(1);
                  }}
                  className="rounded-md border border-[#334155] bg-[#111827] px-2.5 py-1 text-xs text-[#F1F5F9] focus:outline-none focus:border-[#38BDF8]"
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
                  className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md text-xs font-medium border transition-colors ${
                    filtersOpen || activeAdvancedCount > 0
                      ? "border-[#38BDF8] bg-[#38BDF8]/15 text-[#38BDF8]"
                      : "border-[#334155] bg-[#111827] text-[#F1F5F9] hover:border-[#475569]"
                  }`}
                >
                  <SlidersHorizontal className="w-3.5 h-3.5" />
                  <span>Filters & Mode</span>
                  <span className="font-mono-num text-[10px] px-1.5 py-0.5 rounded bg-[#0B0F17] border border-[#334155] text-[#34D399]">
                    {dataMode.toUpperCase()}
                    {activeAdvancedCount > 0 ? ` · ${activeAdvancedCount}` : ""}
                  </span>
                </button>

                {filtersOpen && (
                  <div className="absolute right-0 mt-2 w-72 sm:w-80 rounded-lg bg-[#111827] border border-[#334155] p-4 z-40 space-y-3.5 shadow-xl shadow-black/50">
                    {/* Role Guard Stub */}
                    <div>
                      <div className="flex items-center justify-between mb-1.5">
                        <span className="text-[10px] font-semibold uppercase tracking-wider text-[#94A3B8]">
                          Role Guard (Stub)
                        </span>
                        <span className="inline-flex items-center gap-1 text-[10px] text-[#FBBF24]">
                          <ShieldAlert className="w-3 h-3" /> NON-PROD
                        </span>
                      </div>
                      <div className="grid grid-cols-3 rounded-md border border-[#334155] bg-[#0B0F17] p-0.5">
                        {ROLES.map((r) => (
                          <button
                            key={r}
                            type="button"
                            onClick={() => setRole(r)}
                            className={`py-1 rounded text-[11px] font-medium transition-colors ${
                              role === r
                                ? "bg-[#38BDF8]/20 text-[#38BDF8]"
                                : "text-[#94A3B8] hover:text-[#F1F5F9]"
                            }`}
                          >
                            {r}
                          </button>
                        ))}
                      </div>
                      <p className="text-[10px] text-[#64748B] mt-1">
                        {caps.description}
                      </p>
                    </div>

                    {/* Dataset Mode */}
                    <div className="pt-3 border-t border-[#243044]">
                      <div className="text-[10px] font-semibold uppercase tracking-wider text-[#94A3B8] mb-2">
                        Dataset Mode
                      </div>
                      <div className="grid grid-cols-2 rounded-md border border-[#334155] bg-[#0B0F17] p-0.5">
                        <button
                          type="button"
                          onClick={() => {
                            setDataMode("prod");
                            setPage(1);
                          }}
                          className={`py-1.5 rounded text-[11px] font-mono-num font-medium transition-colors ${
                            dataMode === "prod"
                              ? "bg-[#34D399]/20 text-[#34D399]"
                              : "text-[#94A3B8] hover:text-[#F1F5F9]"
                          }`}
                        >
                          PROD (Verified)
                        </button>
                        <button
                          type="button"
                          disabled={!caps.canSwitchQaMode}
                          onClick={() => {
                            setDataMode("qa");
                            setPage(1);
                          }}
                          className={`py-1.5 rounded text-[11px] font-mono-num font-medium transition-colors disabled:opacity-40 disabled:cursor-not-allowed ${
                            dataMode === "qa"
                              ? "bg-[#FBBF24]/20 text-[#FCD34D]"
                              : "text-[#94A3B8] hover:text-[#F1F5F9]"
                          }`}
                        >
                          QA (Incl. Dummy)
                        </button>
                      </div>
                    </div>

                    {/* Verification Gate */}
                    <div className="pt-3 border-t border-[#243044]">
                      <label className="flex items-center justify-between gap-2 text-xs text-[#F1F5F9] cursor-pointer">
                        <span>Verified A/B Sources Only</span>
                        <input
                          type="checkbox"
                          checked={verifiedABOnly}
                          onChange={(e) => {
                            setVerifiedABOnly(e.target.checked);
                            setPage(1);
                          }}
                          className="accent-[#38BDF8] w-4 h-4"
                        />
                      </label>
                    </div>

                    {/* Scope Compatibility Pills */}
                    <div className="pt-3 border-t border-[#243044]">
                      <div className="text-[10px] font-semibold uppercase tracking-wider text-[#94A3B8] mb-2">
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
                              className={`px-2.5 py-1 rounded text-[11px] border transition-colors ${
                                selected
                                  ? "bg-[#2563EB] text-white border-[#38BDF8]"
                                  : "bg-[#0B0F17] text-[#94A3B8] border-[#334155] hover:text-[#F1F5F9]"
                              }`}
                            >
                              {scope}
                            </button>
                          );
                        })}
                        <button
                          type="button"
                          onClick={() => {
                            setExcludeLandIdc((prev) => !prev);
                            setPage(1);
                          }}
                          className={`px-2.5 py-1 rounded text-[11px] border transition-colors ${
                            excludeLandIdc
                              ? "bg-[#38BDF8] text-[#0B0F17] border-[#38BDF8] font-medium"
                              : "bg-[#0B0F17] text-[#94A3B8] border-[#334155] hover:text-[#F1F5F9]"
                          }`}
                        >
                          Exclude Land/IDC
                        </button>
                      </div>
                    </div>

                    {/* Footer actions */}
                    <div className="pt-3 border-t border-[#243044] flex items-center justify-between">
                      <button
                        type="button"
                        onClick={() => {
                          setSelectedScopes([]);
                          setExcludeLandIdc(false);
                          setVerifiedABOnly(false);
                          setPage(1);
                        }}
                        className="text-[11px] text-[#94A3B8] hover:text-[#F1F5F9] underline"
                      >
                        Reset filters
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setFiltersOpen(false);
                          window.print();
                        }}
                        className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded text-[11px] font-medium border border-[#334155] bg-[#161F2E] text-[#F1F5F9] hover:border-[#38BDF8]"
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
      <main className="max-w-[1600px] mx-auto px-4 sm:px-6 lg:px-8 py-5 space-y-5">
        {showQaBanner && (
          <div className="rounded-lg px-4 py-2.5 bg-[#78350F]/30 border border-[#FBBF24]/35 text-xs text-[#FCD34D]">
            <strong>QA Mode Active:</strong> Showing synthetic seed records (
            <span className="font-mono-num">is_dummy=1</span>) alongside verified
            real records. Switch back to{" "}
            <span className="font-mono-num font-semibold">PROD</span> inside
            Filters & Mode for live benchmarking.
          </div>
        )}

        {/* Compact How-to-read strip */}
        <div className="rounded-lg px-4 py-2 bg-[#111827] border border-[#243044] text-xs text-[#94A3B8]">
          <span className="font-semibold text-[#F1F5F9] mr-2">
            How to read this:
          </span>
          Click any project row or map pin to open its full 18-field dossier →
          switch to a Sector tab for apples-to-apples rates → export the
          13-sheet Excel workbook.
        </div>

        {/* KPI Strip */}
        <KpiStrip
          activeSector={activeSector}
          activeUnit={activeUnit}
          costBasis={costBasis}
          visibleProjects={visibleProjects}
          eligibleProjects={eligibleProjects}
          stats={activeStats}
          excludeLandIdc={excludeLandIdc}
        />

        {/* Project Benchmark Register / Toggleable Corridor Map */}
        <section className="bg-[#111827] border border-[#243044] rounded-lg overflow-hidden">
          <div className="flex flex-wrap items-center justify-between gap-3 px-4 sm:px-5 py-3.5 border-b border-[#243044]">
            <div>
              <h2 className="text-xs font-semibold uppercase tracking-wider text-[#F1F5F9]">
                Project Benchmark Register ({sortedProjects.length})
              </h2>
              <span className="text-[11px] text-[#94A3B8]">
                Active filters, search, sort & shareable ?project=&lt;id&gt; sync to URL
              </span>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <div className="relative">
                <Search className="w-3.5 h-3.5 text-[#64748B] absolute left-2.5 top-1/2 -translate-y-1/2" />
                <input
                  type="search"
                  value={searchQuery}
                  onChange={(e) => {
                    setSearchQuery(e.target.value);
                    setPage(1);
                  }}
                  placeholder="Search project, agency, city, method…"
                  className="w-56 sm:w-64 rounded-md border border-[#334155] bg-[#0B0F17] pl-8 pr-3 py-1 text-xs text-[#F1F5F9] placeholder:text-[#64748B] focus:outline-none focus:border-[#38BDF8]"
                />
              </div>

              {hasAnyFilter && (
                <button
                  type="button"
                  onClick={clearAllFilters}
                  className="inline-flex items-center gap-1 px-2 py-1 rounded-md border border-[#334155] bg-[#161F2E] text-[11px] text-[#F1F5F9] hover:border-[#FBBF24] hover:text-[#FBBF24]"
                >
                  <X className="w-3 h-3" />
                  Clear
                </button>
              )}

              <div className="inline-flex rounded-md border border-[#334155] bg-[#0B0F17] p-0.5">
                <button
                  type="button"
                  onClick={() => setViewMode("table")}
                  className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded text-[11px] font-medium transition-colors ${
                    viewMode === "table"
                      ? "bg-[#2563EB] text-white"
                      : "text-[#94A3B8] hover:text-[#F1F5F9]"
                  }`}
                >
                  <Table2 className="w-3.5 h-3.5" />
                  Table
                </button>
                <button
                  type="button"
                  onClick={() => setViewMode("map")}
                  className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded text-[11px] font-medium transition-colors ${
                    viewMode === "map"
                      ? "bg-[#2563EB] text-white"
                      : "text-[#94A3B8] hover:text-[#F1F5F9]"
                  }`}
                >
                  <MapIcon className="w-3.5 h-3.5" />
                  Corridor Map
                </button>
              </div>
            </div>
          </div>

          {viewMode === "map" ? (
            <CorridorMap
              projects={sortedProjects}
              costBasis={costBasis}
              excludeLandIdc={excludeLandIdc}
              onSelectProject={setActiveProject}
            />
          ) : (
            <>
              {/* Mobile Card List (< md) */}
              <div className="md:hidden divide-y divide-[#243044]">
                {pagedProjects.length === 0 ? (
                  <div className="px-4 py-10 text-center text-xs text-[#94A3B8]">
                    No records match the current filters.
                  </div>
                ) : (
                  pagedProjects.map((p) => {
                    const display = getDisplayCost(p, costBasis, excludeLandIdc);
                    const amber =
                      p.reliability_grade === "D" || p.verified_by_reviewer === 0;
                    return (
                      <button
                        key={p.project_id}
                        type="button"
                        onClick={() => setActiveProject(p)}
                        className={`w-full text-left px-4 py-3.5 transition-colors ${
                          amber
                            ? "bg-[#78350F]/15 active:bg-[#78350F]/25"
                            : "active:bg-[#161F2E]"
                        }`}
                      >
                        <div className="flex items-start justify-between gap-2">
                          <div className="min-w-0">
                            <div className="flex flex-wrap items-center gap-1.5 mb-1">
                              <span className="font-mono-num text-[11px] font-semibold text-[#38BDF8]">
                                {p.project_id}
                              </span>
                              <span
                                className={`px-1.5 py-0.5 rounded text-[10px] font-mono-num font-semibold border ${tierBadgeClasses(
                                  p.confidence_tier
                                )}`}
                              >
                                {p.reliability_grade} · {p.confidence_tier}
                              </span>
                            </div>
                            <div className="text-sm font-medium text-[#F1F5F9] leading-snug">
                              {p.project_name}
                            </div>
                            <div className="text-[11px] text-[#94A3B8] mt-0.5">
                              {p.category} · {p.region} · {p.verification_stage}
                            </div>
                          </div>
                          <ChevronRight className="w-4 h-4 text-[#64748B] shrink-0 mt-1" />
                        </div>
                        <div className="mt-3 grid grid-cols-3 gap-2 pt-2.5 border-t border-[#243044]/70">
                          <div>
                            <div className="text-[10px] uppercase text-[#64748B]">
                              Total (₹ Cr)
                            </div>
                            <div className="font-mono-num text-xs text-[#F1F5F9] font-medium">
                              {formatInrCr(display.totalCr)}
                            </div>
                          </div>
                          <div>
                            <div className="text-[10px] uppercase text-[#64748B]">
                              Qty ({p.index_type})
                            </div>
                            <div className="font-mono-num text-xs text-[#CBD5E1]">
                              {formatNumber(p.primary_quantity)}
                            </div>
                          </div>
                          <div className="text-right">
                            <div className="text-[10px] uppercase text-[#64748B]">
                              Unit Rate
                            </div>
                            <div className="font-mono-num text-xs text-[#34D399] font-semibold">
                              {formatInrCr(display.unitCr)}
                            </div>
                          </div>
                        </div>
                      </button>
                    );
                  })
                )}
              </div>

              {/* Desktop Sortable Table (>= md) */}
              <div className="hidden md:block overflow-x-auto">
                <table className="w-full text-xs border-collapse">
                  <thead className="bg-[#161F2E] border-b border-[#243044]">
                    <tr>
                      <th className="text-left px-4 py-3 font-semibold text-[#94A3B8] uppercase text-[10px] tracking-wider">
                        <button
                          type="button"
                          onClick={() => handleSort("project_id")}
                          className="inline-flex items-center gap-1 hover:text-[#F1F5F9]"
                        >
                          Project ID
                          <ArrowUpDown className="w-3 h-3" />
                        </button>
                      </th>
                      <th className="text-left px-4 py-3 font-semibold text-[#94A3B8] uppercase text-[10px] tracking-wider">
                        Project Name
                      </th>
                      <th className="text-left px-3 py-3 font-semibold text-[#94A3B8] uppercase text-[10px] tracking-wider">
                        Category
                      </th>
                      <th className="text-left px-3 py-3 font-semibold text-[#94A3B8] uppercase text-[10px] tracking-wider">
                        Region
                      </th>
                      <th className="text-left px-3 py-3 font-semibold text-[#94A3B8] uppercase text-[10px] tracking-wider">
                        Stage
                      </th>
                      <th className="text-center px-3 py-3 font-semibold text-[#94A3B8] uppercase text-[10px] tracking-wider">
                        Index
                      </th>
                      <th className="text-right px-3 py-3 font-semibold text-[#94A3B8] uppercase text-[10px] tracking-wider">
                        <button
                          type="button"
                          onClick={() => handleSort("factor")}
                          className="inline-flex items-center gap-1 hover:text-[#F1F5F9]"
                        >
                          Factor
                          <ArrowUpDown className="w-3 h-3" />
                        </button>
                      </th>
                      <th className="text-right px-3 py-3 font-semibold text-[#94A3B8] uppercase text-[10px] tracking-wider">
                        <button
                          type="button"
                          onClick={() => handleSort("totalCr")}
                          className="inline-flex items-center gap-1 hover:text-[#F1F5F9]"
                        >
                          {costBasis === "jan2027"
                            ? "Apr 2026 Cost"
                            : "Reported Cost"}
                          <ArrowUpDown className="w-3 h-3" />
                        </button>
                      </th>
                      <th className="text-right px-3 py-3 font-semibold text-[#94A3B8] uppercase text-[10px] tracking-wider">
                        <button
                          type="button"
                          onClick={() => handleSort("qty")}
                          className="inline-flex items-center gap-1 hover:text-[#F1F5F9]"
                        >
                          Qty
                          <ArrowUpDown className="w-3 h-3" />
                        </button>
                      </th>
                      <th className="text-right px-3 py-3 font-semibold text-[#94A3B8] uppercase text-[10px] tracking-wider">
                        <button
                          type="button"
                          onClick={() => handleSort("unitCr")}
                          className="inline-flex items-center gap-1 hover:text-[#F1F5F9]"
                        >
                          Unit Rate
                          <ArrowUpDown className="w-3 h-3" />
                        </button>
                      </th>
                      <th className="text-center px-4 py-3 font-semibold text-[#94A3B8] uppercase text-[10px] tracking-wider">
                        Grade / Confidence
                      </th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#1E293B]">
                    {pagedProjects.length === 0 ? (
                      <tr>
                        <td
                          colSpan={11}
                          className="px-4 py-12 text-center text-xs text-[#94A3B8]"
                        >
                          No records match the current filters.
                        </td>
                      </tr>
                    ) : (
                      pagedProjects.map((p) => {
                        const amber =
                          p.reliability_grade === "D" ||
                          p.verified_by_reviewer === 0;
                        const display = getDisplayCost(
                          p,
                          costBasis,
                          excludeLandIdc
                        );
                        return (
                          <tr
                            key={p.project_id}
                            onClick={() => setActiveProject(p)}
                            className={`cursor-pointer transition-colors ${
                              amber
                                ? "bg-[#78350F]/15 hover:bg-[#78350F]/25"
                                : "bg-transparent hover:bg-[#161F2E]"
                            }`}
                          >
                            <td className="px-4 py-3 font-mono-num font-semibold text-[#38BDF8] whitespace-nowrap">
                              {p.project_id}
                            </td>
                            <td className="px-4 py-3 text-[#F1F5F9] min-w-[260px]">
                              <div className="font-medium leading-snug">
                                {p.project_name}
                              </div>
                              <div className="text-[11px] text-[#94A3B8] mt-0.5">
                                {p.city}, {p.state} · {p.project_stage}
                              </div>
                            </td>
                            <td className="px-3 py-3 text-[#CBD5E1] whitespace-nowrap">
                              <div>{p.category}</div>
                              <div className="text-[11px] text-[#94A3B8]">
                                {p.benchmark_unit}
                              </div>
                            </td>
                            <td className="px-3 py-3 text-[#F1F5F9] whitespace-nowrap">
                              {p.region}
                            </td>
                            <td className="px-3 py-3 text-[#94A3B8] whitespace-nowrap">
                              {p.verification_stage}
                            </td>
                            <td className="px-3 py-3 text-center font-mono-num text-[#94A3B8] whitespace-nowrap">
                              <div className="text-[#E2E8F0]">
                                {p.index_type}
                              </div>
                              <div className="text-[10px]">
                                {p.price_level_date}
                              </div>
                            </td>
                            <td className="px-3 py-3 text-right font-mono-num text-[#CBD5E1] whitespace-nowrap">
                              {formatFactor(p.escalation_factor)}
                            </td>
                            <td className="px-3 py-3 text-right font-mono-num font-medium text-[#F1F5F9] whitespace-nowrap">
                              {formatInrCr(display.totalCr)}
                            </td>
                            <td className="px-3 py-3 text-right font-mono-num text-[#94A3B8] whitespace-nowrap">
                              {formatNumber(p.primary_quantity)}
                            </td>
                            <td className="px-3 py-3 text-right font-mono-num font-semibold text-[#34D399] whitespace-nowrap">
                              {formatInrCr(display.unitCr)}
                            </td>
                            <td className="px-4 py-3 text-center whitespace-nowrap">
                              <span
                                className={`inline-block px-2 py-0.5 rounded text-[10px] font-mono-num font-semibold border ${tierBadgeClasses(
                                  p.confidence_tier
                                )}`}
                              >
                                {p.reliability_grade} · {p.confidence_tier}
                              </span>
                            </td>
                          </tr>
                        );
                      })
                    )}
                  </tbody>
                </table>
              </div>

              {/* Pagination Bar */}
              {sortedProjects.length > 0 && (
                <div className="flex flex-wrap items-center justify-between gap-2 px-4 sm:px-5 py-2.5 border-t border-[#243044] bg-[#0B0F17] text-[11px] text-[#94A3B8]">
                  <span className="font-mono-num">
                    Showing{" "}
                    {showAllRows
                      ? `1–${sortedProjects.length}`
                      : `${(safePage - 1) * PAGE_SIZE + 1}–${Math.min(
                          safePage * PAGE_SIZE,
                          sortedProjects.length
                        )}`}{" "}
                    of {sortedProjects.length} · Sorted by {sortKey} ({sortDir})
                  </span>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        setShowAllRows((prev) => !prev);
                        setPage(1);
                      }}
                      className="px-2 py-1 rounded border border-[#334155] bg-[#111827] text-[#F1F5F9] hover:border-[#38BDF8]"
                    >
                      {showAllRows ? `Paginate (${PAGE_SIZE}/pg)` : "Show All"}
                    </button>
                    {!showAllRows && totalPages > 1 && (
                      <div className="inline-flex items-center gap-1">
                        <button
                          type="button"
                          disabled={safePage <= 1}
                          onClick={() => setPage((p) => Math.max(1, p - 1))}
                          className="p-1 rounded border border-[#334155] bg-[#111827] disabled:opacity-40 hover:border-[#38BDF8]"
                          aria-label="Previous page"
                        >
                          <ChevronLeft className="w-3.5 h-3.5" />
                        </button>
                        <span className="font-mono-num px-2">
                          {safePage} / {totalPages}
                        </span>
                        <button
                          type="button"
                          disabled={safePage >= totalPages}
                          onClick={() =>
                            setPage((p) => Math.min(totalPages, p + 1))
                          }
                          className="p-1 rounded border border-[#334155] bg-[#111827] disabled:opacity-40 hover:border-[#38BDF8]"
                          aria-label="Next page"
                        >
                          <ChevronRight className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    )}
                  </div>
                </div>
              )}
            </>
          )}
        </section>

        {/* Regional Range Chart (click any region label to drill down) */}
        <RegionalRangeChart
          eligibleProjects={eligibleProjects}
          activeSector={activeSector}
          activeUnit={activeUnit}
          costBasis={costBasis}
          excludeLandIdc={excludeLandIdc}
          onSelectProject={setActiveProject}
          onSelectRegion={(reg) => {
            setSelectedRegion((prev) => (prev === reg ? "ALL" : reg));
            setPage(1);
          }}
        />

        {/* Year-Wise Normalized Rate Trend View */}
        <RateTrendChart
          eligibleProjects={eligibleProjects}
          activeSector={activeSector}
          activeUnit={activeUnit}
          costBasis={costBasis}
          excludeLandIdc={excludeLandIdc}
        />

        {/* Collapsible Bid Sanity Check Calculator */}
        <BidSanityCalc
          activeSector={activeSector}
          activeUnit={activeUnit}
          stats={activeStats}
        />

        <footer className="pb-6 flex flex-wrap items-center justify-between gap-2 text-[11px] text-[#64748B]">
          <span>
            Source of truth:{" "}
            <span className="font-mono-num text-[#94A3B8]">
              data/infra_costs.db
            </span>{" "}
            · Workbook:{" "}
            <span className="font-mono-num text-[#94A3B8]">
              exports/India_Infra_Cost_Benchmarks_Jan2027.xlsx
            </span>
          </span>
          <span className="font-mono-num text-[#94A3B8]">
            {payload.projects.length} total records · {payload.indices.length}{" "}
            index entries · Role: {role} (stub)
          </span>
        </footer>
      </main>

      <ProjectDossierDrawer
        project={activeProject}
        costBasis={costBasis}
        onClose={() => setActiveProject(null)}
        onSelectProjectId={(pid) => {
          const target = payload.projects.find((p) => p.project_id === pid);
          if (target) setActiveProject(target);
        }}
      />
    </div>
  );
}
