import type { NextConfig } from "next";

// kalebkim.com rewrites /among-us to this app
const nextConfig: NextConfig = {
  basePath: "/among-us",
  reactStrictMode: false, // a double mount would open two rooms
  devIndicators: false,
  distDir: process.env.NEXT_DIST_DIR || ".next",
};

export default nextConfig;
