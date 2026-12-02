import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Dev only: the local guide opens the site on 127.0.0.1. Without this, Next blocks its dev channel (HMR) for that
  // origin and the pages never hydrate: forms do nothing (D-051). `localhost` is always allowed.
  allowedDevOrigins: ["127.0.0.1"],
  // The floating "N" route badge only gets in the way of reviewing the design.
  devIndicators: false,
  cacheComponents: true,
  partialPrefetching: true,
  poweredByHeader: false,
  reactStrictMode: true,
  images: {
    formats: ["image/webp"],
  },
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
