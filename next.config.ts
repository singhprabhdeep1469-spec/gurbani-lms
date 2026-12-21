import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  /* config options here */
  cacheComponents: true,
  // Certificate PDFs read their fonts from disk; make sure hosts that trace files ship them.
  outputFileTracingIncludes: {
    "/api/certificates/*/pdf": ["./assets/fonts/**/*"],
    "/*/verify/*": ["./assets/fonts/**/*"],
  },
  partialPrefetching: true,
  async headers() {
    return [
      // The service worker must be re-checked on every visit so fixes reach devices quickly.
      { source: "/sw.js", headers: [{ key: "Cache-Control", value: "no-cache" }] },
      { source: "/offline.html", headers: [{ key: "Cache-Control", value: "no-cache" }] },
    ];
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
