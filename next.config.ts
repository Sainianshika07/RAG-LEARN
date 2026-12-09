import type { NextConfig } from "next";

const backendUrl =
  process.env.BACKEND_URL ||
  (process.env.VERCEL === "1" ? "https://rag-learn-kuer.onrender.com" : "");

const nextConfig: NextConfig = {
  serverExternalPackages: ["pdf-parse", "@pinecone-database/pinecone"],
  experimental: {
    serverActions: {
      bodySizeLimit: "10mb",
    },
  },
  async rewrites() {
    if (!backendUrl) return [];
    const normalizedBackend = backendUrl.replace(/\/$/, "");
    return {
      beforeFiles: [
        {
          source: "/api/:path*",
          destination: `${normalizedBackend}/api/:path*`,
        },
      ],
    };
  },
};

export default nextConfig;
