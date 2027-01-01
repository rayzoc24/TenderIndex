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
  onSelectRegion?: (region: string) => void;
}

export function RegionalRangeChart({
  eligibleProjects,
  activeSector,
  activeUnit,
  costBasis,
  excludeLandIdc,
  onSelectProject,
  onSelectRegion,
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

  const svgWidth = 860;
  const leftPad = 112;
  const rightPad = 152;
  const plotWidth = svgWidth - leftPad - rightPad;
  const rowHeight = 48;
  const topPad = 26;
  const bottomPad = 34;
  const svgHeight =
    topPad + Math.max(1, visibleRegions.length) * rowHeight + bottomPad;

  const scaleX = (val: number) => leftPad + (val / axisMax) * plotWidth;

  const distinctUnits = new Set(eligibleProjects.map((p) => p.benchmark_unit));

  return (
    <section className="bg-[#111827] border border-[#243044] rounded-lg overflow-hidden">
      <div className="flex flex-wrap items-center justify-between gap-3 px-4 sm:px-5 py-3.5 border-b border-[#243044]">
        <div>
          <h2 className="text-xs font-semibold uppercase tracking-wider text-[#F1F5F9]">
            Regional Range Comparison
          </h2>
          <p className="text-xs text-[#94A3B8] mt-0.5">
            {activeSector === "ALL"
              ? "Typical middle 50% range (P25–P75) by region — select a single Sector tab for apples-to-apples rates."
              : `${activeSector} unit costs in ${activeUnit ?? "₹ Cr/unit"} · Middle 50% range (${
                  costBasis === "jan2027" ? "Normalized Apr 2026" : "Original Reported"
                })`}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3 text-[11px] text-[#94A3B8]">
          <span className="inline-flex items-center gap-1.5">
            <span className="w-3.5 h-2.5 rounded-[2px] bg-[#38BDF8]/25 border border-[#38BDF8]/70 inline-block" />
            Middle 50% (P25–P75)
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="w-0.5 h-3.5 bg-[#38BDF8] inline-block" />
            Median
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="w-2.5 h-2.5 rounded-full bg-[#34D399] border border-[#0B0F17] inline-block" />
            Project (click)
          </span>
          {(hiddenCount > 0 || showEmptyRegions) && (
            <button
              type="button"
              onClick={() => setShowEmptyRegions((prev) => !prev)}
              className="px-2.5 py-1 rounded border border-[#334155] bg-[#161F2E] text-[#F1F5F9] hover:border-[#38BDF8] hover:text-[#38BDF8] font-medium transition-colors"
            >
              {showEmptyRegions
                ? "Hide empty regions"
                : `Show empty regions (${hiddenCount})`}
            </button>
          )}
        </div>
      </div>

      {distinctUnits.size > 1 && (
        <div className="px-4 sm:px-5 py-2 bg-[#78350F]/30 border-b border-[#FBBF24]/30 text-xs text-[#FCD34D]">
          Mixed benchmark units detected ({Array.from(distinctUnits).join(" · ")}). Select a specific sector tab above before comparing cross-regional spread.
        </div>
      )}

      <div className="relative px-3 sm:px-5 py-4 overflow-x-auto">
        {eligibleProjects.length === 0 ? (
          <div className="py-12 text-center text-xs text-[#94A3B8] border border-dashed border-[#243044] rounded-md bg-[#0B0F17]">
            No eligible records match the current filters. Adjust filters or switch to QA Mode.
          </div>
        ) : (
          <svg
            viewBox={`0 0 ${svgWidth} ${svgHeight}`}
            className="w-full min-w-[640px] h-auto select-none"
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
                    y1={topPad - 8}
                    x2={x}
                    y2={svgHeight - bottomPad}
                    stroke="#1E293B"
                    strokeWidth={1}
                    strokeDasharray={idx === 0 ? undefined : "4 4"}
                  />
                  <text
                    x={x}
                    y={svgHeight - 12}
                    textAnchor="middle"
                    fill="#94A3B8"
                    fontSize={11}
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
                  {/* Subtle alternating lane tint */}
                  <rect
                    x={leftPad}
                    y={y - rowHeight / 2 + 2}
                    width={plotWidth}
                    height={rowHeight - 4}
                    fill={idx % 2 === 0 ? "#161F2E" : "transparent"}
                    fillOpacity={0.55}
                    rx={4}
                  />

                  {/* Region label (click to drill down) */}
                  <text
                    x={leftPad - 14}
                    y={y + 4}
                    textAnchor="end"
                    fill="#F1F5F9"
                    fontSize={12}
                    fontWeight={600}
                    className={onSelectRegion && stats.n > 0 ? "cursor-pointer hover:fill-[#38BDF8]" : undefined}
                    onClick={() => {
                      if (onSelectRegion && stats.n > 0) onSelectRegion(reg);
                    }}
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
                          strokeWidth={2}
                        />
                        <line
                          x1={scaleX(stats.min)}
                          y1={y - 7}
                          x2={scaleX(stats.min)}
                          y2={y + 7}
                          stroke="#94A3B8"
                          strokeWidth={2}
                        />
                        <line
                          x1={scaleX(stats.max)}
                          y1={y - 7}
                          x2={scaleX(stats.max)}
                          y2={y + 7}
                          stroke="#94A3B8"
                          strokeWidth={2}
                        />
                        {/* P25-P75 interquartile band */}
                        {stats.p75 > stats.p25 && (
                          <rect
                            x={scaleX(stats.p25)}
                            y={y - 10}
                            width={Math.max(3, scaleX(stats.p75) - scaleX(stats.p25))}
                            height={20}
                            fill="#38BDF8"
                            fillOpacity={0.22}
                            stroke="#38BDF8"
                            strokeOpacity={0.75}
                            strokeWidth={1.25}
                            rx={3}
                          />
                        )}
                        {/* Median tick */}
                        <line
                          x1={scaleX(stats.median)}
                          y1={y - 13}
                          x2={scaleX(stats.median)}
                          y2={y + 13}
                          stroke="#38BDF8"
                          strokeWidth={3}
                          strokeLinecap="round"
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
                        r={5}
                        fill="#34D399"
                        stroke="#0B0F17"
                        strokeWidth={1.75}
                        className="cursor-pointer transition-all hover:fill-[#FBBF24]"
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

                  {/* Sample size & median readout (amber badge for n < 3) */}
                  <text
                    x={svgWidth - rightPad + 14}
                    y={y + 4}
                    fill={
                      stats.n === 0
                        ? "#64748B"
                        : stats.n < 3
                          ? "#FBBF24"
                          : "#E2E8F0"
                    }
                    fontSize={11.5}
                    className="font-mono-num"
                  >
                    {stats.n > 0
                      ? `n=${stats.n}${stats.n < 3 ? "!" : ""} · ${formatInrCr(stats.median)}`
                      : "n=0"}
                  </text>
                </g>
              );
            })}
          </svg>
        )}

        {hovered && (
          <div
            className="pointer-events-none absolute z-20 rounded-md bg-[#0B0F17] border border-[#38BDF8]/60 text-[#F1F5F9] px-3 py-2 text-[11px]"
            style={{
              left: `min(calc(100% - 240px), ${Math.max(12, (hovered.x / svgWidth) * 100)}%)`,
              top: Math.max(8, hovered.y - 44),
            }}
          >
            <div className="font-mono-num font-semibold text-[#38BDF8]">
              {hovered.project.project_id}
            </div>
            <div className="text-[#CBD5E1] truncate max-w-[215px]">
              {hovered.project.project_name}
            </div>
            <div className="font-mono-num text-[#34D399] mt-0.5">
              {formatInrCr(hovered.unitCr)} · {hovered.project.benchmark_unit}
            </div>
          </div>
        )}
      </div>
    </section>
  );
}
