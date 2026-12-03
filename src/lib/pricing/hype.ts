import "server-only";
import { z } from "zod";
import { serverEnv } from "@/lib/server/env";

/**
 * HYPE/USD from a real price source, cached for 60s. Returns null whenever the price cannot be
 * verified as fresh — the UI then hides USD estimates instead of showing a stale or invented value.
 */

export interface HypePrice {
  usd: number;
  updatedAt: number; // unix seconds, as reported by the source
  source: string;
}

const COINGECKO_URL =
  "https://api.coingecko.com/api/v3/simple/price?ids=hyperliquid&vs_currencies=usd&include_last_updated_at=true";
const CACHE_MS = 60_000;
const MAX_AGE_SECONDS = 15 * 60;

const coingeckoShape = z.object({
  hyperliquid: z.object({ usd: z.number().positive(), last_updated_at: z.number().int().positive() }),
});
const customShape = z.object({ usd: z.number().positive(), updatedAt: z.number().int().positive() });

let cache: { value: HypePrice | null; fetchedAt: number } | null = null;

async function fetchPrice(): Promise<HypePrice | null> {
  const configured = serverEnv.priceApiUrl;
  if (configured === "disabled") return null;
  const url = configured || COINGECKO_URL;
  const response = await fetch(url, {
    headers: { accept: "application/json" },
    signal: AbortSignal.timeout(5_000),
    cache: "no-store",
  });
  if (!response.ok) return null;
  const body: unknown = await response.json();

  const cg = coingeckoShape.safeParse(body);
  if (cg.success) {
    return { usd: cg.data.hyperliquid.usd, updatedAt: cg.data.hyperliquid.last_updated_at, source: new URL(url).host };
  }
  const custom = customShape.safeParse(body);
  if (custom.success) return { ...custom.data, source: new URL(url).host };
  return null;
}

export async function getHypeUsdPrice(): Promise<HypePrice | null> {
  const now = Date.now();
  if (cache && now - cache.fetchedAt < CACHE_MS) return fresh(cache.value);
  try {
    const value = await fetchPrice();
    cache = { value, fetchedAt: now };
  } catch (error) {
    if (!serverEnv.isProduction) console.warn("[oasis:price] HYPE price unavailable", error);
    // Keep the previous value only if it is still fresh.
    cache = { value: fresh(cache?.value ?? null), fetchedAt: now };
  }
  return fresh(cache.value);
}

function fresh(value: HypePrice | null): HypePrice | null {
  if (!value) return null;
  const age = Math.floor(Date.now() / 1000) - value.updatedAt;
  return age <= MAX_AGE_SECONDS ? value : null;
}
