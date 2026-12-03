import "server-only";
import { getAddress, isAddress, type Address } from "viem";
import { publicEnv } from "@/lib/env";

function parseWallets(value: string | undefined): Address[] {
  if (!value) return [];
  return value
    .split(",")
    .map((v) => v.trim())
    .filter((v) => isAddress(v))
    .map((v) => getAddress(v));
}

const isProduction = process.env.NODE_ENV === "production";

function sessionSecret(): string | undefined {
  const secret = process.env.SESSION_SECRET;
  if (secret && secret.length >= 32) return secret;
  if (!isProduction) {
    // Development only: deterministic secret so sessions survive hot reloads.
    return "oasis-development-session-secret-not-for-production";
  }
  return undefined;
}

export const serverEnv = {
  isProduction,
  supabaseUrl: publicEnv.supabaseUrl,
  supabaseServiceRoleKey: process.env.SUPABASE_SERVICE_ROLE_KEY || undefined,
  mediaBucket: process.env.SUPABASE_MEDIA_BUCKET || "asset-media",
  adminWallets: parseWallets(process.env.ADMIN_WALLETS),
  sessionSecret: sessionSecret(),
  // Vercel Cron sends `Authorization: Bearer $CRON_SECRET`; either variable works.
  indexerSecret: process.env.INDEXER_SECRET || process.env.CRON_SECRET || undefined,
  indexerBlockRange: BigInt(process.env.INDEXER_BLOCK_RANGE || 5000),
  indexerConfirmations: BigInt(process.env.INDEXER_CONFIRMATIONS || 2),
  priceApiUrl: process.env.HYPE_PRICE_API_URL || undefined,
  eligibilityConfig: process.env.OASIS_ELIGIBILITY_CONFIG || undefined,
  /** Server-side RPC (may be a private provider). Falls back to the public RPC. */
  rpcUrl: process.env.ELYSIUM_RPC_URL_SERVER || publicEnv.rpcUrl,
  localStore: process.env.OASIS_LOCAL_STORE === "true" || (!isProduction && process.env.OASIS_LOCAL_STORE !== "false"),
  localStorePath: process.env.OASIS_LOCAL_STORE_PATH || ".data/oasis-local.json",
} as const;

export function isAdminWallet(address: string | undefined | null): boolean {
  if (!address || !isAddress(address)) return false;
  const normalized = getAddress(address);
  return serverEnv.adminWallets.includes(normalized);
}
