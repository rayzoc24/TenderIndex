"use client";

import type { BenchmarkStats, CostBasisMode, ProjectRecord } from "@/types/database";
import { formatFactor, formatInrCr } from "@/lib/format";

interface KpiStripProps {
  activeSector: string;
  activeUnit: string | null;
  costBasis: CostBasisMode;
  visibleProjects: ProjectRecord[];
  eligibleProjects: ProjectRecord[];
  stats: BenchmarkStats;
  excludeLandIdc: boolean;
}

export function KpiStrip({
  activeSector,
  activeUnit,
  costBasis,
  visibleProjects,
  eligibleProjects,
  stats,
  excludeLandIdc,
}: KpiStripProps) {
  const basisLabel =
    costBasis === "jan2027" ? "April 2026 Normalized" : "Original Reported";

  if (activeSector === "ALL") {
    const autoVerified = eligibleProjects.filter(
      (p) => p.confidence_tier === "AUTO_VERIFIED" || p.confidence_tier === "HUMAN_VERIFIED"
    ).length;
    const gradeABVerified = eligibleProjects.filter(
      (p) =>
        (p.reliability_grade === "A" || p.reliability_grade === "B") &&
        p.verified_by_reviewer === 1
    ).length;
    const flaggedCount = visibleProjects.filter(
      (p) => p.reliability_grade === "D" || p.verified_by_reviewer === 0
    ).length;
    const avgFactor =
      eligibleProjects.length > 0
        ? eligibleProjects.reduce((s, p) => s + p.escalation_factor, 0) /
          eligibleProjects.length
        : null;
    const distinctUnits = new Set(eligibleProjects.map((p) => p.benchmark_unit)).size;

    const cards = [
      {
        label: "Filtered Records",
        value: `${visibleProjects.length}`,
        sub: `${eligibleProjects.length} eligible · ${autoVerified} verified`,
        tone: "default" as const,
      },
      {
        label: "Grade A / B Verified",
        value: `${gradeABVerified}`,
        sub: "Primary official sources",
        tone: "emerald" as const,
      },
      {
        label: "Amber / Excluded",
        value: `${flaggedCount}`,
        sub: "Grade D or unverified",
        tone: flaggedCount > 0 ? ("amber" as const) : ("default" as const),
      },
      {
        label: "Distinct Units",
        value: `${distinctUnits}`,
        sub: "No blended cross-unit avg",
        tone: "sky" as const,
      },
      {
        label: "Avg Escalation Factor",
        value: formatFactor(avgFactor),
        sub: "To Apr 2026 (Base 2011-12)",
        tone: "default" as const,
      },
    ];

    return (
      <section className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-5 gap-3">
        {cards.map((card, i) => (
          <div
            key={card.label}
            className={`bg-[#111827] border border-[#243044] rounded-lg px-4 py-3.5 transition-colors hover:border-[#334155] ${
              i === 4 ? "col-span-2 md:col-span-1" : ""
            }`}
          >
            <div className="text-[11px] font-medium uppercase tracking-wider text-[#94A3B8]">
              {card.label}
            </div>
            <div
              className={`mt-1.5 text-2xl font-semibold font-mono-num tracking-tight ${
                card.tone === "emerald"
                  ? "text-[#34D399]"
                  : card.tone === "amber"
                    ? "text-[#FBBF24]"
                    : card.tone === "sky"
                      ? "text-[#38BDF8]"
                      : "text-[#F1F5F9]"
              }`}
            >
              {card.value}
            </div>
            <div className="mt-1 text-[11px] text-[#94A3B8]">{card.sub}</div>
          </div>
        ))}
      </section>
    );
  }

  const unitLabel = activeUnit ?? "₹ Cr/unit";
  const scopeNote = excludeLandIdc ? "Excl. Land/IDC" : "Full Reported Scope";

  const sectorCards = [
    {
      label: `Sample Size (${activeSector})`,
      value: `n=${stats.n}`,
      sub:
        stats.n > 0 && stats.n < 3
          ? `⚠ Small sample (n<3) · ${basisLabel}`
          : `${basisLabel} · ${scopeNote}`,
      tone: stats.n > 0 && stats.n < 3 ? ("amber" as const) : ("emerald" as const),
    },
    {
      label: "Min Unit Cost",
      value: formatInrCr(stats.min),
      sub: unitLabel,
      tone: "default" as const,
    },
    {
      label: "Median Unit Cost",
      value: formatInrCr(stats.median),
      sub: unitLabel,
      tone: "sky" as const,
    },
    {
      label: "P25 – P75 Band",
      value:
        stats.p25 !== null && stats.p75 !== null
          ? `${formatInrCr(stats.p25)} – ${formatInrCr(stats.p75)}`
          : "—",
      sub: `Typical middle 50% range · ${unitLabel}`,
      tone: "default" as const,
    },
    {
      label: "Max Unit Cost",
      value: formatInrCr(stats.max),
      sub: unitLabel,
      tone: "amber" as const,
    },
  ];

  return (
    <section className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-5 gap-3">
      {sectorCards.map((card, i) => (
        <div
          key={card.label}
          className={`bg-[#111827] border border-[#243044] rounded-lg px-4 py-3.5 transition-colors hover:border-[#334155] ${
            i === 4 ? "col-span-2 md:col-span-1" : ""
          }`}
        >
          <div className="text-[11px] font-medium uppercase tracking-wider text-[#94A3B8]">
            {card.label}
          </div>
          <div
            className={`mt-1.5 font-semibold font-mono-num tracking-tight ${
              i === 3 ? "text-base leading-8" : "text-2xl"
            } ${
              card.tone === "emerald"
                ? "text-[#34D399]"
                : card.tone === "sky"
                  ? "text-[#38BDF8]"
                  : card.tone === "amber"
                    ? "text-[#FBBF24]"
                    : "text-[#F1F5F9]"
            }`}
          >
            {card.value}
          </div>
          <div className="mt-1 text-[11px] text-[#94A3B8]">{card.sub}</div>
        </div>
      ))}
    </section>
  );
}
