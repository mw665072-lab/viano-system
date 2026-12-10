import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  typescript: {
    ignoreBuildErrors: true,
  },
  images: {
    remotePatterns: [
      {
        protocol: "https",
        hostname: "**",
      },
      {
        protocol: "http",
        hostname: "**",
      },
    ],
  },
  // Proxy backend calls through the Next dev server so the browser only talks to
  // its own origin. Next's own app/api routes still take precedence.
  async rewrites() {
    const backendUrl = process.env.BACKEND_URL ?? "http://localhost";
    return [{ source: "/api/:path*", destination: `${backendUrl}/api/:path*` }];
  },
};

export default nextConfig;
