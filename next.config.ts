import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Database drivers run as-is on the server instead of being bundled.
  serverExternalPackages: ["postgres", "@electric-sql/pglite", "mammoth", "unpdf"],
  // The sample listings (lib/samples.ts) cut their photos out of this picture on the server.
  outputFileTracingIncludes: { "/api/samples": ["./public/login-penthouse-wide.jpg"] },
};

export default nextConfig;
