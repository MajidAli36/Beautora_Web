import type { NextConfig } from "next";
import { BEAUTORA_PRODUCTION_HOSTS } from "./lib/platform/production-hosts";

const securityHeaders = [
  { key: "X-DNS-Prefetch-Control", value: "on" },
  { key: "X-Frame-Options", value: "SAMEORIGIN" },
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  {
    key: "Permissions-Policy",
    value: "camera=(), microphone=(), geolocation=(), loopback-network=(self), local-network=(self)",
  },
];

function hostnameFromUrl(raw: string | undefined): string | null {
  if (!raw) return null;
  try {
    return new URL(raw).hostname;
  } catch {
    return null;
  }
}

const r2Host = hostnameFromUrl(process.env.R2_ENDPOINT);

const nextConfig: NextConfig = {
  // Standalone output for Contabo/Docker self-hosting. Vercel ignores this and
  // continues to use its own build pipeline — keep both deployments compatible.
  output: "standalone",
  poweredByHeader: false,
  compress: true,
  allowedDevOrigins: [...BEAUTORA_PRODUCTION_HOSTS],
  serverActions: {
    bodySizeLimit: "6mb",
    allowedOrigins: [...BEAUTORA_PRODUCTION_HOSTS],
  },
  experimental: {
    /** Tree-shake icon/chart barrels so pages don't pull the full packages. */
    optimizePackageImports: ["lucide-react", "recharts", "date-fns"],
    // Middleware/proxy body clone limit (headroom for 100 MB reel videos + multipart).
    proxyClientMaxBodySize: "110mb",
    serverActions: {
<<<<<<< HEAD
      // Images ≤5MB; reel videos ≤100MB (FormData overhead needs spare capacity).
      bodySizeLimit: "110mb",
=======
      bodySizeLimit: "6mb",
      allowedOrigins: [...BEAUTORA_PRODUCTION_HOSTS],
>>>>>>> e4e5129 (Your commit message)
    },
  },
  images: {
    formats: ["image/avif", "image/webp"],
    minimumCacheTTL: 60 * 60 * 24 * 30,
    remotePatterns: [
      {
        protocol: "https",
        hostname: "images.unsplash.com",
        pathname: "/**",
      },
      {
        protocol: "https",
        hostname: "res.cloudinary.com",
        pathname: "/**",
      },
      ...(r2Host
        ? [
            {
              protocol: "https" as const,
              hostname: r2Host,
              pathname: "/**",
            },
          ]
        : []),
    ],
  },
  // Host redirects are owned by Vercel:
  // beautora.app → www.beautora.app. Do NOT redirect www → apex here (causes a loop).
  async redirects() {
    return [
      {
        source: "/salon-software",
        destination: "/salon-management-software",
        permanent: true,
      },
      {
        source: "/salon-platform",
        destination: "/salon-management-software",
        permanent: true,
      },
    ];
  },
  async headers() {
    return [{ source: "/(.*)", headers: securityHeaders }];
  },
};

export default nextConfig;
