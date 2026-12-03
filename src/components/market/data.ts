"use client";

import { useQuery } from "@tanstack/react-query";
import type { PublicPool } from "@/lib/pools/types";

/** Published pools (redacted for locked drops) — for global surfaces such as the ticker and search. */
export function usePublicPools() {
  return useQuery({
    queryKey: ["public-pools"],
    queryFn: async (): Promise<PublicPool[]> => {
      const res = await fetch("/api/pools");
      if (!res.ok) throw new Error("Pools unavailable");
      return ((await res.json()) as { pools: PublicPool[] }).pools;
    },
    staleTime: 30_000,
  });
}

export interface MarketEvent {
  id: string;
  poolId: string;
  poolSlug: string;
  poolName: string;
  eventName: "Contribution" | "PoolFinalized" | "PoolCancelled" | "RefundClaimed" | "PositionMigrated" | "QuantumKeyRegistered";
  wallet?: `0x${string}`;
  counterparty?: `0x${string}`;
  amount?: string;
  txHash: string;
  blockNumber: string;
  timestamp?: string;
}

/** Real onchain events across the market (or one pool). */
export function useMarketEvents(opts: { slug?: string; limit?: number } = {}) {
  const params = new URLSearchParams();
  if (opts.slug) params.set("pool", opts.slug);
  params.set("limit", String(opts.limit ?? 12));
  return useQuery({
    queryKey: ["market-events", opts.slug ?? "all", opts.limit ?? 12],
    queryFn: async (): Promise<MarketEvent[]> => {
      const res = await fetch(`/api/activity/recent?${params}`);
      if (!res.ok) throw new Error("Activity unavailable");
      return ((await res.json()) as { items: MarketEvent[] }).items;
    },
    refetchInterval: 20_000,
  });
}

export function relativeTime(iso?: string, now = Date.now()): string {
  if (!iso) return "—";
  const diff = Math.max(0, now - new Date(iso).getTime());
  const s = Math.floor(diff / 1000);
  if (s < 60) return `${s}s`;
  const m = Math.floor(s / 60);
  if (m < 60) return `${m}m`;
  const h = Math.floor(m / 60);
  if (h < 24) return `${h}h`;
  return `${Math.floor(h / 24)}d`;
}
