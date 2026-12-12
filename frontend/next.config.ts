import type { NextConfig } from "next";

// /api/* is forwarded to the backend by src/app/api/[...path]/route.ts, which reads
// CARBONBOQ_API_URL at request time (no build-time backend URL needed).
const nextConfig: NextConfig = {
  output: process.env.NEXT_STANDALONE === "1" ? "standalone" : undefined,
};

export default nextConfig;
