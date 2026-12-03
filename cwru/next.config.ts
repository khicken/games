import type { NextConfig } from "next";

// kalebkim.com rewrites /cwru (and /case) to this app
const nextConfig: NextConfig = {
  basePath: "/cwru",
  devIndicators: false,
  // parallel agents: each dev server gets its own build dir (NEXT_DIST_DIR=.next-3110)
  distDir: process.env.NEXT_DIST_DIR || ".next",
};

export default nextConfig;
