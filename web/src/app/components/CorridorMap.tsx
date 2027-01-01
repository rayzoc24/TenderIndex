"use client";

import { useEffect, useRef } from "react";
import L from "leaflet";
import "leaflet/dist/leaflet.css";
import type { CostBasisMode, ProjectRecord } from "@/types/database";
import { formatInrCr, getDisplayCost } from "@/lib/format";

interface CorridorMapProps {
  projects: ProjectRecord[];
  costBasis: CostBasisMode;
  excludeLandIdc: boolean;
  onSelectProject: (p: ProjectRecord) => void;
}

function markerColor(p: ProjectRecord): string {
  if (p.confidence_tier === "HUMAN_VERIFIED") return "#34D399";
  if (p.confidence_tier === "AUTO_VERIFIED") return "#38BDF8";
  if (p.confidence_tier === "NEEDS_REVIEW") return "#FBBF24";
  return "#F87171";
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

  const mappedProjects = projects.filter(
    (p) => p.lat !== null && p.lon !== null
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
      // Small deterministic jitter for identical city centroids (e.g. multiple Pune/Mumbai projects)
      const hash = p.project_id
        .split("")
        .reduce((acc, ch) => acc + ch.charCodeAt(0), 0);
      const jitterLat = ((hash % 7) - 3) * 0.04;
      const jitterLon = (((hash * 3) % 7) - 3) * 0.04;
      const lat = p.lat + jitterLat;
      const lon = p.lon + jitterLon;
      bounds.push([lat, lon]);

      const color = markerColor(p);
      const display = getDisplayCost(p, costBasis, excludeLandIdc);

      const marker = L.circleMarker([lat, lon], {
        radius: 7,
        fillColor: color,
        color: "#0B0F17",
        weight: 2,
        opacity: 1,
        fillOpacity: 0.9,
      });

      marker.bindTooltip(
        `<div style="font-family:monospace;font-size:11px;line-height:1.35">
          <strong>${p.project_id}</strong><br/>
          <span>${p.project_name}</span><br/>
          <span>${formatInrCr(display.unitCr)} ${p.benchmark_unit}</span><br/>
          <span style="opacity:0.75">Precision: ${p.location_precision ?? "city_centroid"} · Click for dossier</span>
        </div>`,
        { direction: "top", offset: [0, -6] }
      );

      marker.on("click", () => onSelectProject(p));
      marker.addTo(layer);
    }

    if (bounds.length > 0) {
      map.fitBounds(bounds, { padding: [40, 40], maxZoom: 7 });
    }
  }, [mappedProjects, costBasis, excludeLandIdc, onSelectProject]);

  return (
    <div className="space-y-2.5">
      <div className="flex flex-wrap items-center justify-between gap-2 px-4 sm:px-5 pt-3 text-[11px] text-[#94A3B8]">
        <span>
          Showing <strong className="text-[#F1F5F9] font-mono-num">{mappedProjects.length}</strong>{" "}
          of {projects.length} filtered projects with coordinates (approximate{" "}
          <span className="font-mono-num text-[#38BDF8]">city_centroid</span> pins; click any marker to open its dossier).
        </span>
        <div className="flex flex-wrap items-center gap-3">
          {[
            ["AUTO_VERIFIED", "#38BDF8"],
            ["HUMAN_VERIFIED", "#34D399"],
            ["NEEDS_REVIEW", "#FBBF24"],
            ["QUARANTINED", "#F87171"],
          ].map(([label, hex]) => (
            <span key={label} className="inline-flex items-center gap-1.5">
              <span
                className="w-2.5 h-2.5 rounded-full inline-block"
                style={{ backgroundColor: hex }}
              />
              {label}
            </span>
          ))}
        </div>
      </div>
      <div
        ref={containerRef}
        className="w-full h-[460px] border-t border-[#243044] bg-[#0B0F17] z-0"
      />
    </div>
  );
}
