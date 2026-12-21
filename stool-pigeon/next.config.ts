import type { NextConfig } from "next";

// kalebkim.com rewrites /stool-pigeon to this app
const nextConfig: NextConfig = {
  basePath: "/stool-pigeon",
  devIndicators: false,
  distDir: process.env.NEXT_DIST_DIR || ".next",
};

export default nextConfig;
