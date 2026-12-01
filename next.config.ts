import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Fonts for the PDF report are read from disk at runtime; make sure they ship with the function.
  outputFileTracingIncludes: {
    "/api/report": ["./src/lib/report/fonts/**/*"],
  },
  cacheComponents: true,
  partialPrefetching: true,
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
