import type { NextConfig } from "next";

const release =
  process.env.VERCEL_GIT_COMMIT_SHA?.slice(0, 7) ??
  process.env.KAFE_RELEASE ??
  "dev-local";

const nextConfig: NextConfig = {
  env: {
    NEXT_PUBLIC_KAFE_RELEASE: release,
    NEXT_PUBLIC_KAFE_ENV: process.env.VERCEL_ENV ?? process.env.NODE_ENV ?? "development",
  },
  serverExternalPackages: ["postgres"],
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;
