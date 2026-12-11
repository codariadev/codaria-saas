import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  outputFileTracingIncludes: {
    "/*": ["./drizzle/**/*"],
  },
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
  experimental: {
    staleTimes: {
      dynamic: 30,
    },
    serverActions: {
      allowedOrigins: ["localhost:3000", "vigilant-barnacle-9q67qgr67g4c7wvr-3000.app.github.dev", "codariasaas.vercel.app"],
    },
  },
};

export default nextConfig;
