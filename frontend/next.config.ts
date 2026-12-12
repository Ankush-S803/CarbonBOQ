import type { NextConfig } from "next";

import { apiBaseUrl } from "./src/lib/apiUrl";

// Rewrites are fixed at build time, so CARBONBOQ_API_URL must be set when building.
const API_URL = apiBaseUrl(process.env.CARBONBOQ_API_URL);

const nextConfig: NextConfig = {
  output: process.env.NEXT_STANDALONE === "1" ? "standalone" : undefined,
  async rewrites() {
    return [{ source: "/api/:path*", destination: `${API_URL}/api/:path*` }];
  },
};

export default nextConfig;
