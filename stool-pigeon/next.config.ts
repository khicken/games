import type { NextConfig } from "next";

// kalebkim.com rewrites /stool-pigeon to this app
const nextConfig: NextConfig = {
  basePath: "/stool-pigeon",
  reactStrictMode: false, // a double mount would open two rooms
  devIndicators: false,
  distDir: process.env.NEXT_DIST_DIR || ".next",
};

export default nextConfig;
