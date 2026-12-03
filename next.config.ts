import { existsSync } from "node:fs";
import { join } from "node:path";
import type { NextConfig } from "next";

// The official Elysium logomark is only used if the real file has been added to /public.
const ELYSIUM_LOGO_PATH = "/brand/elysium/elysium-logomark.svg";
const ELYSIUM_LOGO_COLOR_PATH = "/brand/elysium/elysium-logomark-colorized.svg";
const hasLogo = (path: string) => existsSync(join(process.cwd(), "public", path));

const isDev = process.env.NODE_ENV !== "production";

function origin(url: string | undefined): string | null {
  if (!url) return null;
  try {
    return new URL(url).origin;
  } catch {
    return null;
  }
}

const rpcOrigin = origin(process.env.NEXT_PUBLIC_ELYSIUM_RPC_URL) ?? "https://rpc.elysium.kinetiq.xyz";
const supabaseOrigin = origin(process.env.NEXT_PUBLIC_SUPABASE_URL);
const supabaseHost = supabaseOrigin ? new URL(supabaseOrigin).hostname : null;

const connectSrc = [
  "'self'",
  rpcOrigin,
  "https://rpc.elysium.kinetiq.xyz",
  supabaseOrigin,
  // WalletConnect / Reown relay + verify
  "https://*.walletconnect.com",
  "https://*.walletconnect.org",
  "wss://*.walletconnect.com",
  "wss://*.walletconnect.org",
  "https://*.reown.com",
  "wss://*.reown.com",
  // Coinbase Wallet SDK
  "https://*.coinbase.com",
  "wss://*.coinbase.com",
  isDev ? "ws://localhost:*" : null,
  isDev ? "http://127.0.0.1:*" : null,
]
  .filter(Boolean)
  .join(" ");

const csp = [
  "default-src 'self'",
  `script-src 'self' 'unsafe-inline'${isDev ? " 'unsafe-eval'" : ""}`,
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' data: blob: https:",
  "font-src 'self' data:",
  `connect-src ${connectSrc}`,
  "frame-src https://verify.walletconnect.com https://verify.walletconnect.org https://*.coinbase.com",
  "frame-ancestors 'none'",
  "base-uri 'self'",
  "form-action 'self'",
  "object-src 'none'",
  // Only upgrade when the site itself is served over HTTPS (keeps local production builds working).
  !isDev && (process.env.NEXT_PUBLIC_APP_URL ?? "").startsWith("https://") ? "upgrade-insecure-requests" : "",
]
  .filter(Boolean)
  .join("; ");

const securityHeaders = [
  { key: "Content-Security-Policy", value: csp },
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "X-Frame-Options", value: "DENY" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=(), payment=()" },
  { key: "Cross-Origin-Opener-Policy", value: "same-origin-allow-popups" },
  ...(isDev ? [] : [{ key: "Strict-Transport-Security", value: "max-age=63072000; includeSubDomains; preload" }]),
];

const nextConfig: NextConfig = {
  // Lets the e2e server build into its own folder alongside a running dev server.
  distDir: process.env.NEXT_DIST_DIR || ".next",
  reactStrictMode: true,
  env: {
    NEXT_PUBLIC_ELYSIUM_LOGO: hasLogo(ELYSIUM_LOGO_PATH) ? ELYSIUM_LOGO_PATH : "",
    NEXT_PUBLIC_ELYSIUM_LOGO_COLOR: hasLogo(ELYSIUM_LOGO_COLOR_PATH) ? ELYSIUM_LOGO_COLOR_PATH : "",
  },
  poweredByHeader: false,
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
  images: {
    remotePatterns: supabaseHost
      ? [{ protocol: "https", hostname: supabaseHost, pathname: "/storage/v1/object/public/**" }]
      : [],
  },
  // WalletConnect pulls optional node-only deps; keep them out of the client bundle.
  serverExternalPackages: ["pino-pretty", "lokijs", "encoding"],
  async headers() {
    return [{ source: "/:path*", headers: securityHeaders }];
  },
};

export default nextConfig;
