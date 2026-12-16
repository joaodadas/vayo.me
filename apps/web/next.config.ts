import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  typedRoutes: true,
  async redirects() {
    if (!process.env.VAYO_VERCEL_ORIGIN) return [];
    return [{ source: "/", destination: "/bookmarks", permanent: false }];
  },
  outputFileTracingIncludes: {
    "/bookmarks/[folderId]/opengraph-image": ["./assets/**/*"],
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
};

export default nextConfig;
