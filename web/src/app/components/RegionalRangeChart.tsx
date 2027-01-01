"use client";

import { useState } from "react";
import type { CostBasisMode, ProjectRecord } from "@/types/database";
import { computeStats, formatInrCr, getDisplayCost, REGIONS } from "@/lib/format";

interface RegionalRangeChartProps {
  eligibleProjects: ProjectRecord[];
  activeSector: string;
  activeUnit: string | null;
  costBasis: CostBasisMode;
  excludeLandIdc: boolean;
  onSelectProject: (p: ProjectRecord) => void;
}

export function RegionalRangeChart({
  eligibleProjects,
  activeSector,
  activeUnit,
  costBasis,
  excludeLandIdc,
  onSelectProject,
}: RegionalRangeChartProps) {
  const [hovered, setHovered] = useState<{
    project: ProjectRecord;
    unitCr: number;
    x: number;
    y: number;
  } | null>(null);
  const [showEmptyRegions, setShowEmptyRegions] = useState(false);

  const points = eligibleProjects.map((p) => ({
    project: p,
    unitCr: getDisplayCost(p, costBasis, excludeLandIdc).unitCr,
  }));

  const visibleRegions = showEmptyRegions
    ? [...REGIONS]
    : REGIONS.filter((reg) =>
        points.some((pt) => pt.project.region === reg)
      );
  const hiddenCount = REGIONS.length - visibleRegions.length;

  const globalMax = Math.max(1, ...points.map((pt) => pt.unitCr));
  const axisMax = globalMax * 1.12;
  const ticks = [0, 0.25, 0.5, 0.75, 1].map((t) => axisMax * t);

  const svgWidth = 760;
  const leftPad = 108;
  const rightPad = 128;
  const plotWidth = svgWidth - leftPad - rightPad;
  const rowHeight = 36;
  const topPad = 24;
  const bottomPad = 30;
  const svgHeight =
    topPad + Math.max(1, visibleRegions.length) * rowHeight + bottomPad;

  const scaleX = (val: number) => leftPad + (val / axisMax) * plotWidth;

  const distinctUnits = new Set(eligibleProjects.map((p) => p.benchmark_unit));

  return (
    <section className="bg-white border border-[#E2E8F0]">
      <div className="flex flex-wrap items-center justify-between gap-2 px-4 py-2.5 border-b border-[#E2E8F0]">
        <div>
          <h2 className="text-xs font-semibold uppercase tracking-wider text-[#0F172A]">
            Regional Range Comparison (Min · P25–P75 · Median · Max)
          </h2>
          <p className="text-[11px] text-[#475569] mt-0.5">
            {activeSector === "ALL"
              ? "Typical middle 50% range (P25–P75) by region — select a single Sector tab for apples-to-apples comparison."
              : `${activeSector} unit costs in ${activeUnit ?? "₹ Cr/unit"} · Typical middle 50% range (${
                  costBasis === "jan2027" ? "Normalized Apr 2026" : "Original Reported"
                })`}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-3 text-[11px] text-[#475569]">
          <span className="inline-flex items-center gap-1.5">
            <span className="w-3 h-2 bg-[#1D4ED8]/20 border border-[#1D4ED8]/50 inline-block" />
            Middle 50% (P25–P75)
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="w-0.5 h-3 bg-[#1D4ED8] inline-block" />
            Median
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="w-2 h-2 rounded-full bg-[#0F172A] inline-block" />
            Project
          </span>
          {(hiddenCount > 0 || showEmptyRegions) && (
            <button
              type="button"
              onClick={() => setShowEmptyRegions((prev) => !prev)}
              className="px-2 py-0.5 border border-[#CBD5E1] bg-[#F8F9FA] text-[#0F172A] hover:bg-[#F1F5F9] font-medium"
            >
              {showEmptyRegions
                ? "Hide empty regions"
                : `Show empty regions (${hiddenCount})`}
            </button>
          )}
        </div>
      </div>

      {distinctUnits.size > 1 && (
        <div className="px-4 py-1.5 bg-[#FFFBEB] border-b border-[#FDE68A] text-[11px] text-[#92400E]">
          Mixed benchmark units detected ({Array.from(distinctUnits).join(" · ")}). Select a specific sector tab above before interpreting cross-regional spread.
        </div>
      )}

      <div className="relative px-4 py-3 overflow-x-auto">
        {eligibleProjects.length === 0 ? (
          <div className="py-10 text-center text-xs text-[#475569] border border-dashed border-[#E2E8F0] bg-[#F8F9FA]">
            No eligible records match the current filters. Toggle QA Mode or widen filters to view regional spread.
          </div>
        ) : (
          <svg
            viewBox={`0 0 ${svgWidth} ${svgHeight}`}
            className="w-full min-w-[620px] h-auto select-none"
            role="img"
            aria-label="Regional infrastructure unit cost range chart"
          >
            {/* Vertical grid lines */}
            {ticks.map((tick, idx) => {
              const x = scaleX(tick);
              return (
                <g key={idx}>
                  <line
                    x1={x}
                    y1={topPad - 6}
                    x2={x}
                    y2={svgHeight - bottomPad}
                    stroke="#E2E8F0"
                    strokeWidth={1}
                    strokeDasharray={idx === 0 ? undefined : "3 3"}
                  />
                  <text
                    x={x}
                    y={svgHeight - 10}
                    textAnchor="middle"
                    fill="#475569"
                    fontSize={10}
                    className="font-mono-num"
                  >
                    {tick.toFixed(0)}
                  </text>
                </g>
              );
            })}

            {/* Region rows */}
            {visibleRegions.map((reg, idx) => {
              const y = topPad + idx * rowHeight + rowHeight / 2;
              const regPoints = points.filter((pt) => pt.project.region === reg);
              const stats = computeStats(regPoints.map((pt) => pt.unitCr));

              return (
                <g key={reg}>
                  {/* Horizontal drafting guide */}
                  <line
                    x1={leftPad}
                    y1={y + rowHeight / 2}
                    x2={svgWidth - rightPad}
                    y2={y + rowHeight / 2}
                    stroke="#F1F5F9"
                    strokeWidth={1}
                  />
                  {/* Region label */}
                  <text
                    x={leftPad - 12}
                    y={y + 4}
                    textAnchor="end"
                    fill="#0F172A"
                    fontSize={11}
                    fontWeight={600}
                  >
                    {reg}
                  </text>

                  {/* Whisker & P25-P75 band */}
                  {stats.n > 0 &&
                    stats.min !== null &&
                    stats.max !== null &&
                    stats.p25 !== null &&
                    stats.p75 !== null &&
                    stats.median !== null && (
                      <>
                        {/* Min-Max whisker */}
                        <line
                          x1={scaleX(stats.min)}
                          y1={y}
                          x2={scaleX(stats.max)}
                          y2={y}
                          stroke="#64748B"
                          strokeWidth={1.5}
                        />
                        <line
                          x1={scaleX(stats.min)}
                          y1={y - 5}
                          x2={scaleX(stats.min)}
                          y2={y + 5}
                          stroke="#64748B"
                          strokeWidth={1.5}
                        />
                        <line
                          x1={scaleX(stats.max)}
                          y1={y - 5}
                          x2={scaleX(stats.max)}
                          y2={y + 5}
                          stroke="#64748B"
                          strokeWidth={1.5}
                        />
                        {/* P25-P75 box */}
                        {stats.p75 > stats.p25 && (
                          <rect
                            x={scaleX(stats.p25)}
                            y={y - 8}
                            width={Math.max(2, scaleX(stats.p75) - scaleX(stats.p25))}
                            height={16}
                            fill="#1D4ED8"
                            fillOpacity={0.16}
                            stroke="#1D4ED8"
                            strokeOpacity={0.6}
                            strokeWidth={1}
                          />
                        )}
                        {/* Median tick */}
                        <line
                          x1={scaleX(stats.median)}
                          y1={y - 10}
                          x2={scaleX(stats.median)}
                          y2={y + 10}
                          stroke="#1D4ED8"
                          strokeWidth={2.5}
                        />
                      </>
                    )}

                  {/* Individual project points */}
                  {regPoints.map((pt) => {
                    const cx = scaleX(pt.unitCr);
                    return (
                      <circle
                        key={pt.project.project_id}
                        cx={cx}
                        cy={y}
                        r={4.5}
                        fill="#0F172A"
                        stroke="#FFFFFF"
                        strokeWidth={1.5}
                        className="cursor-pointer hover:fill-[#1D4ED8]"
                        onMouseEnter={() =>
                          setHovered({
                            project: pt.project,
                            unitCr: pt.unitCr,
                            x: cx,
                            y,
                          })
                        }
                        onMouseLeave={() => setHovered(null)}
                        onClick={() => onSelectProject(pt.project)}
                      />
                    );
                  })}

                  {/* Sample size & median readout */}
                  <text
                    x={svgWidth - rightPad + 12}
                    y={y + 4}
                    fill={stats.n > 0 ? "#0F172A" : "#94A3B8"}
                    fontSize={10.5}
                    className="font-mono-num"
                  >
                    {stats.n > 0
                      ? `n=${stats.n} · ${formatInrCr(stats.median)}`
                      : "n=0"}
                  </text>
                </g>
              );
            })}
          </svg>
        )}

        {hovered && (
          <div
            className="pointer-events-none absolute z-10 bg-[#0F172A] text-white px-2.5 py-1.5 text-[11px] border border-[#0F172A]"
            style={{
              left: `min(calc(100% - 220px), ${Math.max(12, (hovered.x / svgWidth) * 100)}%)`,
              top: Math.max(8, hovered.y - 36),
            }}
          >
            <div className="font-mono-num font-semibold">
              {hovered.project.project_id}
            </div>
            <div className="text-[#CBD5E1] truncate max-w-[200px]">
              {hovered.project.project_name}
            </div>
            <div className="font-mono-num text-[#93C5FD]">
              {formatInrCr(hovered.unitCr)} · {hovered.project.benchmark_unit}
            </div>
          </div>
        )}
      </div>
    </section>
  );
}
