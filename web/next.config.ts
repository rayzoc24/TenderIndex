import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Ensure server routes resolve node:sqlite natively on Node 24+
  serverExternalPackages: ["node:sqlite"],
};

export default nextConfig;
