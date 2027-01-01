"use client";

import type { CostBasisMode, ProjectRecord } from "@/types/database";
import { computeStats, formatInrCr, getDisplayCost } from "@/lib/format";

interface RateTrendChartProps {
  eligibleProjects: ProjectRecord[];
  activeSector: string;
  activeUnit: string | null;
  costBasis: CostBasisMode;
  excludeLandIdc: boolean;
}

export function RateTrendChart({
  eligibleProjects,
  activeSector,
  activeUnit,
  costBasis,
  excludeLandIdc,
}: RateTrendChartProps) {
  const byYear = new Map<number, number[]>();
  for (const p of eligibleProjects) {
    const year = Number.parseInt(p.price_level_date.slice(0, 4), 10);
    if (!Number.isFinite(year)) continue;
    const rate = getDisplayCost(p, costBasis, excludeLandIdc).unitCr;
    const list = byYear.get(year) ?? [];
    list.push(rate);
    byYear.set(year, list);
  }

  const series = Array.from(byYear.entries())
    .sort((a, b) => a[0] - b[0])
    .map(([year, values]) => ({ year, stats: computeStats(values) }));

  const distinctUnits = new Set(eligibleProjects.map((p) => p.benchmark_unit));
  const maxVal = Math.max(
    1,
    ...series.map((s) => s.stats.max ?? 0)
  );
  const axisMax = maxVal * 1.15;

  const width = 860;
  const height = 220;
  const padL = 62;
  const padR = 26;
  const padT = 22;
  const padB = 42;
  const plotW = width - padL - padR;
  const plotH = height - padT - padB;

  const xFor = (i: number) =>
    series.length <= 1 ? padL + plotW / 2 : padL + (i / (series.length - 1)) * plotW;
  const yFor = (val: number) => padT + plotH - (val / axisMax) * plotH;

  const linePath = series
    .map((s, i) => `${i === 0 ? "M" : "L"} ${xFor(i)} ${yFor(s.stats.median ?? 0)}`)
    .join(" ");

  return (
    <section className="bg-[#111827] border border-[#243044] rounded-lg overflow-hidden">
      <div className="flex flex-wrap items-center justify-between gap-2 px-4 sm:px-5 py-3 border-b border-[#243044]">
        <div>
          <h2 className="text-xs font-semibold uppercase tracking-wider text-[#F1F5F9]">
            Year-Wise Rate Trend ({costBasis === "jan2027" ? "Normalized Apr 2026" : "Original Reported"})
          </h2>
          <p className="text-xs text-[#94A3B8] mt-0.5">
            {activeSector === "ALL"
              ? "Median unit cost grouped by price-level year — select a single Sector tab for pure unit trends."
              : `${activeSector} median & min–max spread in ${activeUnit ?? "₹ Cr/u"}`}
          </p>
        </div>
        <span className="text-[11px] font-mono-num text-[#94A3B8]">
          {series.length} active {series.length === 1 ? "year" : "years"} · {eligibleProjects.length} projects
        </span>
      </div>

      {distinctUnits.size > 1 && (
        <div className="px-4 sm:px-5 py-1.5 bg-[#78350F]/30 border-b border-[#FBBF24]/30 text-[11px] text-[#FCD34D]">
          Mixed benchmark units across years — choose a specific sector tab above for an apples-to-apples trend.
        </div>
      )}

      <div className="px-3 sm:px-5 py-3 overflow-x-auto">
        {series.length === 0 ? (
          <div className="py-8 text-center text-xs text-[#94A3B8]">
            No eligible records to plot trend.
          </div>
        ) : (
          <svg
            viewBox={`0 0 ${width} ${height}`}
            className="w-full min-w-[600px] h-auto select-none"
            role="img"
            aria-label="Year-wise normalized unit rate trend chart"
          >
            {[0, 0.25, 0.5, 0.75, 1].map((t) => {
              const val = axisMax * t;
              const y = yFor(val);
              return (
                <g key={t}>
                  <line
                    x1={padL}
                    y1={y}
                    x2={width - padR}
                    y2={y}
                    stroke="#1E293B"
                    strokeWidth={1}
                    strokeDasharray={t === 0 ? undefined : "4 4"}
                  />
                  <text
                    x={padL - 8}
                    y={y + 4}
                    textAnchor="end"
                    fill="#94A3B8"
                    fontSize={10}
                    className="font-mono-num"
                  >
                    {val.toFixed(0)}
                  </text>
                </g>
              );
            })}

            {/* Min-Max vertical whiskers per year */}
            {series.map((s, i) => {
              const x = xFor(i);
              return (
                <g key={s.year}>
                  <line
                    x1={x}
                    y1={yFor(s.stats.min ?? 0)}
                    x2={x}
                    y2={yFor(s.stats.max ?? 0)}
                    stroke="#475569"
                    strokeWidth={2}
                  />
                  <circle
                    cx={x}
                    cy={yFor(s.stats.min ?? 0)}
                    r={2.5}
                    fill="#94A3B8"
                  />
                  <circle
                    cx={x}
                    cy={yFor(s.stats.max ?? 0)}
                    r={2.5}
                    fill="#94A3B8"
                  />
                </g>
              );
            })}

            {/* Median connecting trend line */}
            {series.length > 1 && (
              <path
                d={linePath}
                fill="none"
                stroke="#38BDF8"
                strokeWidth={2.25}
              />
            )}

            {/* Median points + labels */}
            {series.map((s, i) => {
              const x = xFor(i);
              const y = yFor(s.stats.median ?? 0);
              const small = s.stats.n < 3;
              return (
                <g key={`pt-${s.year}`}>
                  <circle
                    cx={x}
                    cy={y}
                    r={5}
                    fill={small ? "#FBBF24" : "#34D399"}
                    stroke="#0B0F17"
                    strokeWidth={1.75}
                  />
                  <title>{`${s.year}: Median ${formatInrCr(s.stats.median)} (n=${s.stats.n})`}</title>
                  <text
                    x={x}
                    y={height - 20}
                    textAnchor="middle"
                    fill="#F1F5F9"
                    fontSize={11}
                    className="font-mono-num"
                    fontWeight={600}
                  >
                    {s.year}
                  </text>
                  <text
                    x={x}
                    y={height - 6}
                    textAnchor="middle"
                    fill={small ? "#FBBF24" : "#34D399"}
                    fontSize={9.5}
                    className="font-mono-num"
                  >
                    n={s.stats.n}
                    {small ? "*" : ""}
                  </text>
                </g>
              );
            })}
          </svg>
        )}
      </div>
    </section>
  );
}
