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
    const gradeABVerified = eligibleProjects.filter(
      (p) =>
        (p.reliability_grade === "A" || p.reliability_grade === "B") &&
        p.verified_by_reviewer === 1
    ).length;
    const amberCount = visibleProjects.filter(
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
        sub: `${eligibleProjects.length} eligible for stats`,
        accent: false,
      },
      {
        label: "Grade A / B Verified",
        value: `${gradeABVerified}`,
        sub: "Primary official sources",
        accent: false,
      },
      {
        label: "Amber / Excluded",
        value: `${amberCount}`,
        sub: "Grade D or unverified",
        accent: amberCount > 0,
      },
      {
        label: "Distinct Units",
        value: `${distinctUnits}`,
        sub: "No blended avg shown",
        accent: false,
      },
      {
        label: "Avg Escalation Factor",
        value: formatFactor(avgFactor),
        sub: "To Apr 2026 (Base 2011-12)",
        accent: false,
      },
    ];

    return (
      <section className="grid grid-cols-2 lg:grid-cols-5 gap-px bg-[#E2E8F0] border border-[#E2E8F0]">
        {cards.map((card) => (
          <div key={card.label} className="bg-white px-4 py-3">
            <div className="text-[11px] font-medium uppercase tracking-wider text-[#475569]">
              {card.label}
            </div>
            <div
              className={`mt-1 text-xl font-semibold font-mono-num ${
                card.accent ? "text-[#D97706]" : "text-[#0F172A]"
              }`}
            >
              {card.value}
            </div>
            <div className="mt-0.5 text-[11px] text-[#475569]">{card.sub}</div>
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
      sub: `${basisLabel} · ${scopeNote}`,
    },
    {
      label: "Min Unit Cost",
      value: formatInrCr(stats.min),
      sub: unitLabel,
    },
    {
      label: "Median Unit Cost",
      value: formatInrCr(stats.median),
      sub: unitLabel,
    },
    {
      label: "P25 – P75 Band",
      value:
        stats.p25 !== null && stats.p75 !== null
          ? `${formatInrCr(stats.p25)} – ${formatInrCr(stats.p75)}`
          : "—",
      sub: `Typical middle 50% range · ${unitLabel}`,
    },
    {
      label: "Max Unit Cost",
      value: formatInrCr(stats.max),
      sub: unitLabel,
    },
  ];

  return (
    <section className="grid grid-cols-2 lg:grid-cols-5 gap-px bg-[#E2E8F0] border border-[#E2E8F0]">
      {sectorCards.map((card, i) => (
        <div key={card.label} className="bg-white px-4 py-3">
          <div className="text-[11px] font-medium uppercase tracking-wider text-[#475569]">
            {card.label}
          </div>
          <div
            className={`mt-1 font-semibold font-mono-num ${
              i === 3 ? "text-sm leading-7" : "text-xl"
            } ${i === 2 ? "text-[#1D4ED8]" : "text-[#0F172A]"}`}
          >
            {card.value}
          </div>
          <div className="mt-0.5 text-[11px] text-[#475569]">{card.sub}</div>
        </div>
      ))}
    </section>
  );
}
