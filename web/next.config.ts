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
  // Emit explicit X-Robots-Tag header on hidden admin routes and APIs
  async headers() {
    return [
      {
        source: "/admin/:path*",
        headers: [{ key: "X-Robots-Tag", value: "noindex, nofollow" }],
      },
      {
        source: "/api/admin/:path*",
        headers: [{ key: "X-Robots-Tag", value: "noindex, nofollow" }],
      },
    ];
  },
};

export default nextConfig;
