import type { NextConfig } from "next";

// kalebkim.com rewrites /shady-bird to this app
const nextConfig: NextConfig = {
  basePath: "/shady-bird",
  reactStrictMode: false, // a double mount would open two rooms
  devIndicators: false,
  distDir: process.env.NEXT_DIST_DIR || ".next",
};

export default nextConfig;
