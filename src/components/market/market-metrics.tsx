"use client";

import { usePoolsOnchain } from "@/components/pools/use-pool-onchain";
import { cn } from "@/lib/cn";
import { ELYSIUM_CHAIN_ID } from "@/lib/chains/elysium";
import { formatTokenAmount } from "@/lib/formatters";
import { derivePoolStatus } from "@/lib/pools/status";
import type { PublicPool } from "@/lib/pools/types";
import { Metric } from "./primitives";

const pad = (n: number) => String(n).padStart(2, "0");

/**
 * Market figures backed by real data only: catalogue counts and contract reads.
 * "Committed" and "Positions" appear only once at least one pool contract responds.
 */
export function MarketMetrics({
  pools,
  variant = "row",
  className,
}: {
  pools: PublicPool[];
  variant?: "row" | "editorial";
  className?: string;
}) {
  const chain = usePoolsOnchain(pools);
  const rows = pools.map((p) => ({ p, s: chain.byPoolId.get(p.id)?.snapshot }));
  const statuses = rows.map(({ p, s }) => derivePoolStatus(p, s).status);
  const live = statuses.filter((s) => s === "LIVE").length;
  const locked = statuses.filter((s) => s === "LOCKED").length;
  const funded = statuses.filter((s) => ["FUNDED", "SETTLING", "ACTIVE", "EXITED"].includes(s)).length;
  const exited = statuses.filter((s) => s === "EXITED").length;
  const withChain = rows.filter((r) => r.s);
  const committed = withChain.reduce((sum, r) => sum + r.s!.totalContributed, 0n);
  const positions = withChain.reduce((sum, r) => sum + r.s!.contributorCount, 0n);
  const pending = chain.isLoading;
  const dash = "—";

  const items =
    variant === "row"
      ? [
          { label: "Genesis assets", value: pad(pools.length) },
          { label: "Live pools", value: pending ? dash : pad(live) },
          { label: "Locked", value: pad(locked) },
          { label: "Elysium", value: String(ELYSIUM_CHAIN_ID) },
          { label: "Settlement asset", value: "HYPE" },
        ]
      : [
          { label: "Total pools", value: pad(pools.length) },
          { label: "Live", value: pending ? dash : pad(live) },
          { label: "Funded", value: pending ? dash : pad(funded) },
          {
            label: "Committed (HYPE)",
            value: withChain.length ? formatTokenAmount(committed, 18, { maxFractionDigits: 2 }) : dash,
          },
          { label: "Pool positions", value: withChain.length ? positions.toString() : dash, hint: "Contributors summed per pool" },
          { label: "Completed exits", value: pending ? dash : pad(exited) },
        ];

  return (
    <dl
      className={cn(
        "grid divide-line border-y border-line",
        variant === "row" ? "grid-cols-2 sm:grid-cols-5 sm:divide-x" : "grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 lg:divide-x",
        className,
      )}
    >
      {items.map((m) => (
        <Metric
          key={m.label}
          label={m.label}
          value={m.value}
          hint={"hint" in m ? m.hint : undefined}
          size={variant === "row" ? "sm" : "md"}
          className="border-b border-line px-1 py-5 sm:border-b-0 sm:px-6 first:sm:pl-0"
        />
      ))}
    </dl>
  );
}
