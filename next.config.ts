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
  // Short link of the event (WhatsApp, posters, QR): a real HTTP 307 before any rendering, so crawlers and link previews
  // reach the event page. A page-level `redirect()` would only become a client-side redirect once streaming started.
  async redirects() {
    return [{ source: "/e/:slug([a-z0-9-]{3,80})", destination: "/evenements/:slug", permanent: false }];
  },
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
