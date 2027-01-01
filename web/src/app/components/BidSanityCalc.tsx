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
  let zoneColor = "text-[#94A3B8]";
  let pctVsMedian: number | null = null;
  let markerPct = 50;

  if (
    hasRate &&
    hasBenchmark &&
    stats.min !== null &&
    stats.max !== null &&
    stats.median !== null &&
    stats.p25 !== null &&
    stats.p75 !== null
  ) {
    pctVsMedian = stats.median > 0 ? (rateVal - stats.median) / stats.median : null;
    if (rateVal < stats.min) {
      zoneLabel = "BELOW MIN — Aggressive / Scope Check Required";
      zoneColor = "text-[#FBBF24]";
    } else if (rateVal < stats.p25) {
      zoneLabel = "LOWER QUARTILE (Min–P25) — Competitive";
      zoneColor = "text-[#34D399]";
    } else if (rateVal <= stats.p75) {
      zoneLabel = "CORE BAND (P25–P75) — Within Typical Market Range";
      zoneColor = "text-[#38BDF8]";
    } else if (rateVal <= stats.max) {
      zoneLabel = "UPPER QUARTILE (P75–Max) — Review Risk Drivers";
      zoneColor = "text-[#FBBF24]";
    } else {
      zoneLabel = "ABOVE MAX — Outlier / Escalation Check";
      zoneColor = "text-[#F87171]";
    }

    const spanMin = Math.min(stats.min, rateVal) * 0.9;
    const spanMax = Math.max(stats.max, rateVal) * 1.1;
    markerPct =
      spanMax > spanMin
        ? Math.max(2, Math.min(98, ((rateVal - spanMin) / (spanMax - spanMin)) * 100))
        : 50;
  }

  return (
    <section className="bg-[#111827] border border-[#243044] rounded-lg overflow-hidden">
      <button
        type="button"
        onClick={() => setOpen((prev) => !prev)}
        className="w-full flex items-center justify-between px-4 sm:px-5 py-3.5 text-left hover:bg-[#161F2E] transition-colors"
      >
        <div className="flex flex-wrap items-center gap-2">
          <Calculator className="w-4 h-4 text-[#38BDF8]" strokeWidth={1.75} />
          <span className="text-xs font-semibold uppercase tracking-wider text-[#F1F5F9]">
            Bid Sanity Check Calculator
          </span>
          <span className="text-xs text-[#94A3B8]">
            (Plot candidate tender rate against active benchmark range)
          </span>
        </div>
        {open ? (
          <ChevronUp className="w-4 h-4 text-[#94A3B8] shrink-0" />
        ) : (
          <ChevronDown className="w-4 h-4 text-[#94A3B8] shrink-0" />
        )}
      </button>

      {open && (
        <div className="px-4 sm:px-5 py-4 border-t border-[#243044] space-y-3.5">
          {!hasBenchmark ? (
            <div className="text-xs text-[#FCD34D] bg-[#78350F]/30 border border-[#FBBF24]/30 rounded-md px-3.5 py-2.5">
              Select a specific Sector tab with at least 1 eligible benchmark project to run an apples-to-apples bid sanity check.
            </div>
          ) : (
            <>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                <label className="block">
                  <span className="text-[11px] uppercase tracking-wider text-[#94A3B8]">
                    Candidate Unit Rate ({activeUnit ?? "₹ Cr/u"})
                  </span>
                  <input
                    type="number"
                    step="0.01"
                    min="0"
                    placeholder={`e.g. ${stats.median?.toFixed(2) ?? "100.00"}`}
                    value={candidateRate}
                    onChange={(e) => setCandidateRate(e.target.value)}
                    className="mt-1.5 w-full rounded-md border border-[#334155] bg-[#0B0F17] px-3 py-2 text-sm font-mono-num text-[#F1F5F9] placeholder:text-[#64748B] focus:outline-none focus:border-[#38BDF8]"
                  />
                </label>

                <label className="block">
                  <span className="text-[11px] uppercase tracking-wider text-[#94A3B8]">
                    Package Qty (optional)
                  </span>
                  <input
                    type="number"
                    step="0.01"
                    min="0"
                    placeholder="e.g. 10.0"
                    value={candidateQty}
                    onChange={(e) => setCandidateQty(e.target.value)}
                    className="mt-1.5 w-full rounded-md border border-[#334155] bg-[#0B0F17] px-3 py-2 text-sm font-mono-num text-[#F1F5F9] placeholder:text-[#64748B] focus:outline-none focus:border-[#38BDF8]"
                  />
                </label>

                <div className="rounded-md bg-[#0B0F17] border border-[#243044] px-3.5 py-2">
                  <div className="text-[11px] uppercase tracking-wider text-[#94A3B8]">
                    Delta vs. Median
                  </div>
                  <div className="mt-1.5 text-base font-semibold font-mono-num text-[#38BDF8]">
                    {hasRate ? formatPct(pctVsMedian) : "—"}
                  </div>
                </div>

                <div className="rounded-md bg-[#0B0F17] border border-[#243044] px-3.5 py-2">
                  <div className="text-[11px] uppercase tracking-wider text-[#94A3B8]">
                    Implied Package Cost
                  </div>
                  <div className="mt-1.5 text-base font-semibold font-mono-num text-[#F1F5F9]">
                    {hasRate && Number.isFinite(qtyVal) && qtyVal > 0
                      ? `${formatInrCr(rateVal * qtyVal)} Cr`
                      : "—"}
                  </div>
                </div>
              </div>

              {hasRate && (
                <div className="rounded-md border border-[#243044] bg-[#0B0F17] px-4 py-3">
                  <div className="flex flex-wrap items-center justify-between gap-2 text-xs mb-2.5">
                    <span className={`font-semibold ${zoneColor}`}>
                      {zoneLabel}
                    </span>
                    <span className="font-mono-num text-[#94A3B8]">
                      Min {formatInrCr(stats.min)} · Med {formatInrCr(stats.median)} · Max{" "}
                      {formatInrCr(stats.max)}
                    </span>
                  </div>
                  <div className="relative h-6 rounded bg-[#111827] border border-[#334155]">
                    <div
                      className="absolute top-0 bottom-0 bg-[#38BDF8]/20 border-x border-[#38BDF8]/50"
                      style={{ left: "25%", width: "50%" }}
                    />
                    <div
                      className="absolute top-0 bottom-0 w-0.5 bg-[#38BDF8]"
                      style={{ left: "50%" }}
                      title="Median"
                    />
                    <div
                      className="absolute -top-1 -bottom-1 w-1.5 rounded-sm bg-[#FBBF24]"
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
