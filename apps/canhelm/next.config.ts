import type { NextConfig } from "next";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { securityHeaders } from "./src/lib/http/security-headers";

const root = path.dirname(fileURLToPath(import.meta.url));

const nextConfig: NextConfig = {
  poweredByHeader: false,
  reactStrictMode: true,
  outputFileTracingRoot: root,
  turbopack: {
    root,
  },
  async headers() {
    return [{ source: "/(.*)", headers: securityHeaders() }];
  },
};

export default nextConfig;
