import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Keep heavy / wasm packages out of the bundled serverless chunk when possible.
  serverExternalPackages: ["@electric-sql/pglite", "pdf-parse", "pg"],
  // Ensure PGlite wasm + pdf-parse assets are traced into serverless functions.
  outputFileTracingIncludes: {
    "/api/**/*": [
      "./node_modules/@electric-sql/pglite/**/*",
      "./node_modules/pdf-parse/**/*",
      "./migrations/**/*",
    ],
    "/*": ["./migrations/**/*"],
  },
};

export default nextConfig;
