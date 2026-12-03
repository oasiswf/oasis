"use client";

import Link from "next/link";
import { usePoolsOnchain } from "@/components/pools/use-pool-onchain";
import { cn } from "@/lib/cn";
import { ELYSIUM_CHAIN_ID } from "@/lib/chains/elysium";
import { formatTokenAmount } from "@/lib/formatters";
import { poolFigures } from "@/lib/pools/figures";
import { derivePoolStatus, STATUS_META } from "@/lib/pools/status";
import type { PublicPool } from "@/lib/pools/types";
import { usePublicPools } from "./data";
import { ElysiumMark } from "@/components/brand/elysium-mark";

/**
 * Terminal-style market strip. Every value comes from the pool contracts or the catalog;
 * anything unknown renders as "—".
 */
export function MarketTicker() {
  const { data: pools = [], isLoading } = usePublicPools();
  const chain = usePoolsOnchain(pools);

  const rows = pools.map((pool) => {
    const snapshot = chain.byPoolId.get(pool.id)?.snapshot;
    return { pool, snapshot, derived: derivePoolStatus(pool, snapshot, { loading: chain.isLoading && Boolean(pool.contractAddress) }) };
  });
  const live = rows.filter((r) => r.derived.status === "LIVE").length;
  const committed = rows.reduce((sum, r) => sum + (r.snapshot?.totalContributed ?? 0n), 0n);
  const anyChain = rows.some((r) => r.snapshot);

  const items: React.ReactNode[] = [
    <Cell key="brand" label="Oasis" value="Market" accent />,
    <Cell key="live" label="Live pools" value={isLoading ? "—" : String(live)} />,
    <Cell key="genesis" label="Genesis" value={isLoading ? "—" : String(pools.length)} />,
    <Cell key="committed" label="Committed" value={anyChain ? `${formatTokenAmount(committed, 18, { maxFractionDigits: 2 })} HYPE` : "—"} />,
    ...rows.map(({ pool, derived }) => <PoolCell key={pool.id} pool={pool} derived={derived} snapshot={chain.byPoolId.get(pool.id)?.snapshot} />),
    <Cell key="network" label="Network" value="Elysium" accent mark />,
    <Cell key="chain" label="Chain" value={String(ELYSIUM_CHAIN_ID)} />,
    <Cell key="gas" label="Gas" value="HYPE" />,
  ];

  return (
    <div className="relative h-8 overflow-hidden border-b border-line bg-[#050605]" aria-label="Oasis market ticker">
      <div className="pointer-events-none absolute inset-y-0 left-0 z-10 w-10 bg-gradient-to-r from-[#050605] to-transparent" />
      <div className="pointer-events-none absolute inset-y-0 right-0 z-10 w-10 bg-gradient-to-l from-[#050605] to-transparent" />
      {/* Desktop: slow marquee (paused on hover / reduced motion). Mobile: swipeable. */}
      <div className="no-scrollbar h-full overflow-x-auto md:overflow-hidden">
        <div className="ticker-track flex h-full w-max items-center">
          <ul className="flex h-full items-center">{items}</ul>
          <ul className="hidden h-full items-center md:flex" aria-hidden>
            {items}
          </ul>
        </div>
      </div>
    </div>
  );
}

function Cell({ label, value, accent, mark }: { label: string; value: string; accent?: boolean; mark?: boolean }) {
  return (
    <li className="terminal flex h-full items-center gap-2 border-r border-line px-4 whitespace-nowrap">
      {mark && <ElysiumMark size={12} />}
      <span className="text-muted uppercase">{label}</span>
      <span className={cn("uppercase", accent ? "text-elysium" : "text-foreground-soft")}>{value}</span>
    </li>
  );
}

function PoolCell({
  pool,
  derived,
  snapshot,
}: {
  pool: PublicPool;
  derived: ReturnType<typeof derivePoolStatus>;
  snapshot?: Parameters<typeof poolFigures>[1];
}) {
  const f = poolFigures(pool, snapshot);
  const live = derived.status === "LIVE";
  return (
    <li className="h-full border-r border-line">
      <Link href={`/drops/${pool.slug}`} className="terminal flex h-full items-center gap-2.5 px-4 whitespace-nowrap hover:bg-white/[0.03]">
        <span className="text-foreground-soft uppercase">{pool.asset.name}</span>
        {derived.source === "loading" ? (
          <span className="text-muted">—</span>
        ) : f.bps !== null ? (
          <>
            <span className="relative h-[3px] w-12 overflow-hidden rounded-full bg-white/10" aria-hidden>
              <span className="absolute inset-y-0 left-0 bg-elysium" style={{ width: `${f.bps / 100}%` }} />
            </span>
            <span className={live ? "text-elysium" : "text-foreground-soft"}>{f.committedPercent}</span>
          </>
        ) : (
          <span className={cn("uppercase", derived.status === "UPCOMING" ? "text-luxury" : "text-muted")}>{STATUS_META[derived.status].label}</span>
        )}
      </Link>
    </li>
  );
}
