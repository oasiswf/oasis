import "server-only";
import { cache } from "react";
import { toPublicPool } from "@/lib/pools/redact";
import type { PublicPool } from "@/lib/pools/types";
import { getStore } from "@/lib/server/store";

/** Published pools, redacted for the browser. Deduplicated per request. */
export const getPublicPools = cache(async (): Promise<PublicPool[]> => {
  const now = new Date();
  try {
    const pools = await getStore().listPools();
    return pools.map((p) => toPublicPool(p, now));
  } catch (error) {
    console.error("[oasis:catalog] failed to load pools", error);
    return [];
  }
});

export const getPublicPool = cache(async (slug: string): Promise<PublicPool | null> => {
  if (!/^[a-z0-9-]{1,96}$/.test(slug)) return null;
  const pool = await getStore().getPool(slug);
  return pool ? toPublicPool(pool) : null;
});

export function storeCapabilities() {
  const store = getStore();
  return { kind: store.kind, writable: store.writable };
}
