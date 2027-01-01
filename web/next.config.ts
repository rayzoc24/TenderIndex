import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Keep node:sqlite external when running locally on Node 24+
  serverExternalPackages: ["node:sqlite"],
  // Ensure read-only snapshot & Excel workbook are traced into Vercel serverless functions
  outputFileTracingIncludes: {
    "/": ["./public/data/snapshot.json", "../data/infra_costs.db"],
    "/api/projects": ["./public/data/snapshot.json", "../data/infra_costs.db"],
    "/api/export": [
      "./public/exports/India_Infra_Cost_Benchmarks_Jan2027.xlsx",
      "../exports/India_Infra_Cost_Benchmarks_Jan2027.xlsx",
    ],
  },
};

export default nextConfig;
