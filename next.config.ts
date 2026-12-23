import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Database drivers run as-is on the server instead of being bundled.
  serverExternalPackages: ["postgres", "@electric-sql/pglite", "mammoth", "unpdf"],
};

export default nextConfig;
