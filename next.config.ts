import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Native / Node-only packages: load from node_modules at runtime instead of bundling.
  serverExternalPackages: ["@contentauth/c2pa-node", "exifr"],
  // c2pa-node loads its Rust binary with a dynamic require(), which file tracing can't follow.
  // Ship it explicitly with the routes that read Content Credentials.
  outputFileTracingIncludes: {
    "/api/analyze": ["./node_modules/@contentauth/c2pa-node/dist/index.node"],
  },
};

export default nextConfig;
