"use client";

import { useState } from "react";
import { Calculator, ChevronDown, ChevronUp } from "lucide-react";
import type { BenchmarkStats } from "@/types/database";
import { formatInrCr, formatPct } from "@/lib/format";

interface BidSanityCalcProps {
  activeSector: string;
  activeUnit: string | null;
  stats: BenchmarkStats;
}

export function BidSanityCalc({
  activeSector,
  activeUnit,
  stats,
}: BidSanityCalcProps) {
  const [open, setOpen] = useState(false);
  const [candidateRate, setCandidateRate] = useState("");
  const [candidateQty, setCandidateQty] = useState("");

  const rateVal = parseFloat(candidateRate);
  const qtyVal = parseFloat(candidateQty);
  const hasRate = Number.isFinite(rateVal) && rateVal > 0;
  const hasBenchmark =
    activeSector !== "ALL" &&
    stats.n > 0 &&
    stats.min !== null &&
    stats.max !== null &&
    stats.median !== null &&
    stats.p25 !== null &&
    stats.p75 !== null;

  let zoneLabel = "—";
  let zoneColor = "text-[#475569]";
  let pctVsMedian: number | null = null;
  let markerPct = 50;

  if (hasRate && hasBenchmark && stats.min !== null && stats.max !== null && stats.median !== null && stats.p25 !== null && stats.p75 !== null) {
    pctVsMedian = stats.median > 0 ? (rateVal - stats.median) / stats.median : null;
    if (rateVal < stats.min) {
      zoneLabel = "BELOW MIN — Aggressive / Scope Check Required";
      zoneColor = "text-[#D97706]";
    } else if (rateVal < stats.p25) {
      zoneLabel = "LOWER QUARTILE (Min–P25) — Competitive";
      zoneColor = "text-[#1D4ED8]";
    } else if (rateVal <= stats.p75) {
      zoneLabel = "CORE BAND (P25–P75) — Within Market Range";
      zoneColor = "text-[#0F172A]";
    } else if (rateVal <= stats.max) {
      zoneLabel = "UPPER QUARTILE (P75–Max) — Review Risk Drivers";
      zoneColor = "text-[#D97706]";
    } else {
      zoneLabel = "ABOVE MAX — Outlier / Escalation Check";
      zoneColor = "text-[#D97706]";
    }

    const spanMin = Math.min(stats.min, rateVal) * 0.9;
    const spanMax = Math.max(stats.max, rateVal) * 1.1;
    markerPct =
      spanMax > spanMin
        ? Math.max(2, Math.min(98, ((rateVal - spanMin) / (spanMax - spanMin)) * 100))
        : 50;
  }

  return (
    <section className="bg-white border border-[#E2E8F0]">
      <button
        type="button"
        onClick={() => setOpen((prev) => !prev)}
        className="w-full flex items-center justify-between px-4 py-2.5 text-left hover:bg-[#F8F9FA] transition-colors"
      >
        <div className="flex items-center gap-2">
          <Calculator className="w-4 h-4 text-[#1D4ED8]" strokeWidth={1.75} />
          <span className="text-xs font-semibold uppercase tracking-wider text-[#0F172A]">
            Bid Sanity Check Calculator
          </span>
          <span className="text-[11px] text-[#475569]">
            (Plot candidate tender rate against active benchmark range)
          </span>
        </div>
        {open ? (
          <ChevronUp className="w-4 h-4 text-[#475569]" />
        ) : (
          <ChevronDown className="w-4 h-4 text-[#475569]" />
        )}
      </button>

      {open && (
        <div className="px-4 py-3 border-t border-[#E2E8F0] space-y-3">
          {!hasBenchmark ? (
            <div className="text-xs text-[#92400E] bg-[#FFFBEB] border border-[#FDE68A] px-3 py-2">
              Select a specific Sector tab with at least 1 eligible benchmark project to run an apples-to-apples bid sanity check.
            </div>
          ) : (
            <>
              <div className="grid grid-cols-1 md:grid-cols-4 gap-3">
                <label className="block">
                  <span className="text-[11px] uppercase tracking-wider text-[#475569]">
                    Candidate Unit Rate ({activeUnit ?? "₹ Cr/u"})
                  </span>
                  <input
                    type="number"
                    step="0.01"
                    min="0"
                    placeholder={`e.g. ${stats.median?.toFixed(2) ?? "100.00"}`}
                    value={candidateRate}
                    onChange={(e) => setCandidateRate(e.target.value)}
                    className="mt-1 w-full border border-[#CBD5E1] bg-white px-2.5 py-1.5 text-sm font-mono-num text-[#0F172A] focus:outline-none focus:border-[#1D4ED8]"
                  />
                </label>

                <label className="block">
                  <span className="text-[11px] uppercase tracking-wider text-[#475569]">
                    Package Qty (optional)
                  </span>
                  <input
                    type="number"
                    step="0.01"
                    min="0"
                    placeholder="e.g. 10.0"
                    value={candidateQty}
                    onChange={(e) => setCandidateQty(e.target.value)}
                    className="mt-1 w-full border border-[#CBD5E1] bg-white px-2.5 py-1.5 text-sm font-mono-num text-[#0F172A] focus:outline-none focus:border-[#1D4ED8]"
                  />
                </label>

                <div className="bg-[#F8F9FA] border border-[#E2E8F0] px-3 py-1.5">
                  <div className="text-[11px] uppercase tracking-wider text-[#475569]">
                    Delta vs. Median
                  </div>
                  <div className="mt-1 text-sm font-semibold font-mono-num text-[#0F172A]">
                    {hasRate ? formatPct(pctVsMedian) : "—"}
                  </div>
                </div>

                <div className="bg-[#F8F9FA] border border-[#E2E8F0] px-3 py-1.5">
                  <div className="text-[11px] uppercase tracking-wider text-[#475569]">
                    Implied Package Cost
                  </div>
                  <div className="mt-1 text-sm font-semibold font-mono-num text-[#0F172A]">
                    {hasRate && Number.isFinite(qtyVal) && qtyVal > 0
                      ? `${formatInrCr(rateVal * qtyVal)} Cr`
                      : "—"}
                  </div>
                </div>
              </div>

              {hasRate && (
                <div className="border border-[#E2E8F0] bg-[#F8F9FA] px-3 py-2.5">
                  <div className="flex flex-wrap items-center justify-between gap-2 text-xs mb-2">
                    <span className={`font-semibold ${zoneColor}`}>
                      {zoneLabel}
                    </span>
                    <span className="font-mono-num text-[#475569]">
                      Benchmark: Min {formatInrCr(stats.min)} · Med{" "}
                      {formatInrCr(stats.median)} · Max {formatInrCr(stats.max)}
                    </span>
                  </div>
                  <div className="relative h-5 bg-white border border-[#CBD5E1]">
                    <div
                      className="absolute top-0 bottom-0 bg-[#1D4ED8]/15 border-x border-[#1D4ED8]/40"
                      style={{ left: "25%", width: "50%" }}
                    />
                    <div
                      className="absolute top-0 bottom-0 w-0.5 bg-[#1D4ED8]"
                      style={{ left: "50%" }}
                      title="Median"
                    />
                    <div
                      className="absolute -top-1 -bottom-1 w-1 bg-[#D97706]"
                      style={{ left: `${markerPct}%` }}
                      title={`Candidate: ${formatInrCr(rateVal)}`}
                    />
                  </div>
                </div>
              )}
            </>
          )}
        </div>
      )}
    </section>
  );
}
