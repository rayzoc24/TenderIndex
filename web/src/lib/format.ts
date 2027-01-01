import type {
  BenchmarkStats,
  CostBasisMode,
  ProjectRecord,
} from "@/types/database";

export function formatInrCr(value: number | null | undefined, digits = 2): string {
  if (value === null || value === undefined || Number.isNaN(value)) return "—";
  return `₹ ${value.toLocaleString("en-IN", {
    minimumFractionDigits: digits,
    maximumFractionDigits: digits,
  })}`;
}

export function formatNumber(value: number | null | undefined, digits = 2): string {
  if (value === null || value === undefined || Number.isNaN(value)) return "—";
  return value.toLocaleString("en-IN", {
    minimumFractionDigits: digits,
    maximumFractionDigits: digits,
  });
}

export function formatFactor(value: number | null | undefined): string {
  if (value === null || value === undefined || Number.isNaN(value)) return "—";
  return `${value.toFixed(4)}×`;
}

export function formatPct(value: number | null | undefined, digits = 1): string {
  if (value === null || value === undefined || Number.isNaN(value)) return "—";
  return `${value >= 0 ? "+" : ""}${(value * 100).toFixed(digits)}%`;
}

export function getDisplayCost(
  p: ProjectRecord,
  costBasis: CostBasisMode,
  excludeLandIdc: boolean
): { totalCr: number; unitCr: number } {
  const excludedCategories = new Set(["Land Acquisition", "IDC"]);

  if (excludeLandIdc && p.components.length > 0) {
    const filteredSum = p.components
      .filter((c) => !excludedCategories.has(c.component_category))
      .reduce(
        (acc, c) =>
          acc +
          (costBasis === "jan2027"
            ? c.normalized_component_cost_cr
            : c.component_cost_cr),
        0
      );
    return {
      totalCr: filteredSum,
      unitCr: p.primary_quantity > 0 ? filteredSum / p.primary_quantity : 0,
    };
  }

  if (costBasis === "jan2027") {
    return {
      totalCr: p.normalized_jan2027_cost_cr,
      unitCr: p.unit_cost_jan2027,
    };
  }

  return {
    totalCr: p.base_cost_cr,
    unitCr: p.unit_cost_original,
  };
}

function linearPercentile(sorted: number[], p: number): number {
  if (sorted.length === 0) return 0;
  if (sorted.length === 1) return sorted[0];
  const idx = (sorted.length - 1) * p;
  const lo = Math.floor(idx);
  const hi = Math.ceil(idx);
  if (lo === hi) return sorted[lo];
  return sorted[lo] + (sorted[hi] - sorted[lo]) * (idx - lo);
}

export function computeStats(values: number[]): BenchmarkStats {
  if (values.length === 0) {
    return {
      n: 0,
      min: null,
      p25: null,
      median: null,
      mean: null,
      p75: null,
      max: null,
    };
  }
  const sorted = [...values].sort((a, b) => a - b);
  const sum = sorted.reduce((acc, v) => acc + v, 0);
  return {
    n: sorted.length,
    min: sorted[0],
    p25: linearPercentile(sorted, 0.25),
    median: linearPercentile(sorted, 0.5),
    mean: sum / sorted.length,
    p75: linearPercentile(sorted, 0.75),
    max: sorted[sorted.length - 1],
  };
}

export const REGIONS = [
  "North",
  "West",
  "South",
  "East",
  "Central",
  "North-East",
] as const;

export const SECTORS = [
  { key: "ALL", label: "All Sectors", unit: null },
  { key: "Metro Rail", label: "Metro Rail", unit: "₹ crore/route km" },
  { key: "Hydropower", label: "Hydropower", unit: "₹ crore/MW" },
  { key: "Pumped Storage", label: "Pumped Storage", unit: "₹ crore/MW" },
  { key: "Water Infrastructure", label: "Water Infra", unit: "₹ crore/MLD" },
  { key: "Tunnelling & Underground", label: "Tunnelling", unit: "₹ crore/km" },
  { key: "Other Infrastructure", label: "Bridges & Other", unit: "₹ crore/km" },
] as const;
