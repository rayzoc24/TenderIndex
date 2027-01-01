"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import L from "leaflet";
import "leaflet/dist/leaflet.css";
import type {
  ConfidenceTier,
  CostBasisMode,
  ProjectRecord,
} from "@/types/database";
import { formatInrCr, getDisplayCost } from "@/lib/format";

interface CorridorMapProps {
  projects: ProjectRecord[];
  costBasis: CostBasisMode;
  excludeLandIdc: boolean;
  onSelectProject: (p: ProjectRecord) => void;
}

type ColorMode = "tier" | "rate";

const TIER_COLORS: Record<ConfidenceTier, string> = {
  HUMAN_VERIFIED: "#34D399",
  AUTO_VERIFIED: "#38BDF8",
  NEEDS_REVIEW: "#FBBF24",
  QUARANTINED: "#F87171",
};

const ALL_TIERS: ConfidenceTier[] = [
  "AUTO_VERIFIED",
  "HUMAN_VERIFIED",
  "NEEDS_REVIEW",
  "QUARANTINED",
];

function rateColor(val: number, min: number, max: number): string {
  if (max <= min) return "#38BDF8";
  const t = (val - min) / (max - min);
  if (t <= 0.25) return "#34D399"; // low quartile
  if (t <= 0.5) return "#38BDF8";  // mid-low
  if (t <= 0.75) return "#FBBF24"; // mid-high
  return "#F87171";                // top quartile
}

export default function CorridorMap({
  projects,
  costBasis,
  excludeLandIdc,
  onSelectProject,
}: CorridorMapProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<L.Map | null>(null);
  const layerRef = useRef<L.LayerGroup | null>(null);
  const [colorMode, setColorMode] = useState<ColorMode>("tier");
  const [hiddenTiers, setHiddenTiers] = useState<Set<ConfidenceTier>>(
    () => new Set()
  );

  const toggleTier = (tier: ConfidenceTier) => {
    setHiddenTiers((prev) => {
      const next = new Set(prev);
      if (next.has(tier)) next.delete(tier);
      else next.add(tier);
      return next;
    });
  };

  const mappedProjects = useMemo(
    () =>
      projects.filter(
        (p) =>
          p.lat !== null &&
          p.lon !== null &&
          !hiddenTiers.has(p.confidence_tier)
      ),
    [projects, hiddenTiers]
  );

  const rateBounds = useMemo(() => {
    const vals = mappedProjects.map(
      (p) => getDisplayCost(p, costBasis, excludeLandIdc).unitCr
    );
    if (vals.length === 0) return { min: 0, max: 1 };
    return { min: Math.min(...vals), max: Math.max(...vals) };
  }, [mappedProjects, costBasis, excludeLandIdc]);

  const distinctUnits = useMemo(
    () => new Set(mappedProjects.map((p) => p.benchmark_unit)).size,
    [mappedProjects]
  );

  useEffect(() => {
    if (!containerRef.current || mapRef.current) return;

    const map = L.map(containerRef.current, {
      center: [22.5, 79.0],
      zoom: 5,
      scrollWheelZoom: false,
      attributionControl: true,
    });

    L.tileLayer(
      "https://{s}.basemaps.cartocdn.com/dark_all/{z}/{x}/{y}{r}.png",
      {
        attribution:
          '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> &copy; CARTO',
        subdomains: "abcd",
        maxZoom: 18,
      }
    ).addTo(map);

    layerRef.current = L.layerGroup().addTo(map);
    mapRef.current = map;

    return () => {
      map.remove();
      mapRef.current = null;
      layerRef.current = null;
    };
  }, []);

  useEffect(() => {
    const map = mapRef.current;
    const layer = layerRef.current;
    if (!map || !layer) return;

    layer.clearLayers();
    const bounds: [number, number][] = [];

    for (const p of mappedProjects) {
      if (p.lat === null || p.lon === null) continue;
      // Deterministic jitter prevents pins sharing a city centroid from overlapping
      const hash = p.project_id
        .split("")
        .reduce((acc, ch) => acc + ch.charCodeAt(0), 0);
      const jitterLat = ((hash % 7) - 3) * 0.045;
      const jitterLon = (((hash * 3) % 7) - 3) * 0.045;
      const lat = p.lat + jitterLat;
      const lon = p.lon + jitterLon;
      bounds.push([lat, lon]);

      const display = getDisplayCost(p, costBasis, excludeLandIdc);
      const color =
        colorMode === "rate"
          ? rateColor(display.unitCr, rateBounds.min, rateBounds.max)
          : TIER_COLORS[p.confidence_tier];

      const marker = L.circleMarker([lat, lon], {
        radius: 7.5,
        fillColor: color,
        color: "#0B0F17",
        weight: 2,
        opacity: 1,
        fillOpacity: 0.92,
      });

      marker.bindTooltip(
        `<div style="font-family:monospace;font-size:11px;line-height:1.4">
          <strong>${p.project_id}</strong> · ${p.verification_stage}<br/>
          <span>${p.project_name}</span><br/>
          <span>${formatInrCr(display.unitCr)} ${p.benchmark_unit}</span><br/>
          <span style="opacity:0.75">Precision: ${p.location_precision ?? "city_centroid"} · ${p.confidence_tier}</span><br/>
          <span style="opacity:0.65">Click marker to open dossier</span>
        </div>`,
        { direction: "top", offset: [0, -6] }
      );

      marker.on("click", () => onSelectProject(p));
      marker.addTo(layer);
    }

    if (bounds.length > 0) {
      map.fitBounds(bounds, { padding: [44, 44], maxZoom: 7 });
    }
  }, [
    mappedProjects,
    costBasis,
    excludeLandIdc,
    colorMode,
    rateBounds,
    onSelectProject,
  ]);

  return (
    <div className="space-y-2.5">
      <div className="flex flex-wrap items-center justify-between gap-2.5 px-4 sm:px-5 pt-3 text-[11px] text-[#94A3B8]">
        <div className="flex flex-wrap items-center gap-2">
          <span>
            <strong className="text-[#F1F5F9] font-mono-num">
              {mappedProjects.length}
            </strong>{" "}
            / {projects.length} pins (
            <span className="font-mono-num text-[#38BDF8]">city_centroid</span>
            )
          </span>
          <div className="inline-flex rounded border border-[#334155] bg-[#0B0F17] p-0.5">
            <button
              type="button"
              onClick={() => setColorMode("tier")}
              className={`px-2 py-0.5 rounded text-[10px] font-medium transition-colors ${
                colorMode === "tier"
                  ? "bg-[#2563EB] text-white"
                  : "text-[#94A3B8] hover:text-[#F1F5F9]"
              }`}
            >
              Color by Tier
            </button>
            <button
              type="button"
              onClick={() => setColorMode("rate")}
              className={`px-2 py-0.5 rounded text-[10px] font-medium transition-colors ${
                colorMode === "rate"
                  ? "bg-[#2563EB] text-white"
                  : "text-[#94A3B8] hover:text-[#F1F5F9]"
              }`}
            >
              Color by Unit Rate
            </button>
          </div>
        </div>

        {/* Confidence Tier Filter Pills */}
        <div className="flex flex-wrap items-center gap-1.5">
          {ALL_TIERS.map((tier) => {
            const active = !hiddenTiers.has(tier);
            return (
              <button
                key={tier}
                type="button"
                onClick={() => toggleTier(tier)}
                className={`inline-flex items-center gap-1.5 px-2 py-0.5 rounded text-[10px] border transition-colors ${
                  active
                    ? "border-[#334155] bg-[#161F2E] text-[#F1F5F9]"
                    : "border-[#243044] bg-[#0B0F17] text-[#64748B] line-through"
                }`}
              >
                <span
                  className="w-2 h-2 rounded-full inline-block"
                  style={{ backgroundColor: TIER_COLORS[tier] }}
                />
                {tier}
              </button>
            );
          })}
        </div>
      </div>

      {colorMode === "rate" && distinctUnits > 1 && (
        <div className="mx-4 sm:mx-5 px-3 py-1.5 rounded bg-[#78350F]/30 border border-[#FBBF24]/30 text-[11px] text-[#FCD34D]">
          Unit-rate color ramp mixes different benchmark units. Select a single Sector tab for apples-to-apples rate coloring.
        </div>
      )}

      {colorMode === "rate" && mappedProjects.length > 0 && (
        <div className="flex items-center gap-2 px-4 sm:px-5 text-[10px] font-mono-num text-[#94A3B8]">
          <span>Low ({formatInrCr(rateBounds.min)})</span>
          <div className="flex h-2 w-40 rounded overflow-hidden border border-[#334155]">
            <div className="flex-1 bg-[#34D399]" />
            <div className="flex-1 bg-[#38BDF8]" />
            <div className="flex-1 bg-[#FBBF24]" />
            <div className="flex-1 bg-[#F87171]" />
          </div>
          <span>High ({formatInrCr(rateBounds.max)})</span>
        </div>
      )}

      <div
        ref={containerRef}
        className="w-full h-[460px] border-t border-[#243044] bg-[#0B0F17] z-0"
      />
    </div>
  );
}
