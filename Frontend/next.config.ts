import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Quick Tunnel hostnames rotate on restart; this applies only to next dev.
  allowedDevOrigins: ["*.trycloudflare.com"],
  async headers() {
    return [
      {
        source: "/scanner-sw.js",
        headers: [{ key: "Cache-Control", value: "no-store" }, { key: "Content-Type", value: "application/javascript; charset=utf-8" }],
      },
      {
        source: "/patient-sw.js",
        headers: [
          { key: "Cache-Control", value: "no-cache, no-store, must-revalidate" },
          { key: "Content-Type", value: "application/javascript; charset=utf-8" },
          { key: "X-Content-Type-Options", value: "nosniff" },
        ],
      },
    ];
  },
};

export default nextConfig;
