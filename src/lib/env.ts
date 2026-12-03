import { isAddress, getAddress, type Address } from "viem";

/**
 * Public (browser-safe) configuration.
 * NEXT_PUBLIC_* variables must be referenced literally so Next.js can inline them.
 */

function optionalAddress(value: string | undefined): Address | undefined {
  if (!value) return undefined;
  return isAddress(value) ? getAddress(value) : undefined;
}

function optionalUrl(value: string | undefined): string | undefined {
  if (!value) return undefined;
  try {
    const url = new URL(value);
    return url.protocol === "https:" || url.protocol === "http:" ? url.toString().replace(/\/$/, "") : undefined;
  } catch {
    return undefined;
  }
}

export const ELYSIUM_DEFAULT_RPC = "https://rpc.elysium.kinetiq.xyz";
export const ELYSIUM_DEFAULT_EXPLORER = "https://elysium.kinetiq.xyz";

export const publicEnv = {
  appUrl: optionalUrl(process.env.NEXT_PUBLIC_APP_URL) ?? "http://localhost:3000",
  chainId: Number(process.env.NEXT_PUBLIC_CHAIN_ID || 99901),
  rpcUrl: optionalUrl(process.env.NEXT_PUBLIC_ELYSIUM_RPC_URL) ?? ELYSIUM_DEFAULT_RPC,
  explorerUrl: optionalUrl(process.env.NEXT_PUBLIC_ELYSIUM_EXPLORER) ?? ELYSIUM_DEFAULT_EXPLORER,
  walletConnectProjectId: process.env.NEXT_PUBLIC_WALLETCONNECT_PROJECT_ID || undefined,
  supabaseUrl: optionalUrl(process.env.NEXT_PUBLIC_SUPABASE_URL),
  supabaseAnonKey: process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY || undefined,
  /** Official Oasis X account; NEXT_PUBLIC_X_URL overrides it. */
  xUrl: optionalUrl(process.env.NEXT_PUBLIC_X_URL) ?? "https://x.com/oasiselysium",
  oasisTokenAddress: optionalAddress(process.env.NEXT_PUBLIC_OASIS_TOKEN_ADDRESS),
  /** Enables the deterministic mock wallet used by Playwright. Never set in production. */
  e2e: process.env.NEXT_PUBLIC_E2E === "1",
} as const;

if (publicEnv.chainId !== 99901) {
  // Oasis is Elysium-only. Fail loudly rather than silently pointing at another network.
  throw new Error(
    `NEXT_PUBLIC_CHAIN_ID must be 99901 (Elysium). Received ${publicEnv.chainId}. ` +
      "Do not use 1338/1339 — those belong to an unrelated chain.",
  );
}
