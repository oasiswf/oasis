"use client";

import Link from "next/link";
import { useSyncExternalStore } from "react";
import { ActivityIcon, ExternalIcon } from "@/components/ui/icons";
import { cn } from "@/lib/cn";
import { explorer } from "@/lib/chains/elysium";
import { formatTokenAmount, shortenAddress } from "@/lib/formatters";
import { relativeTime, useMarketEvents, type MarketEvent } from "./data";

const VERB: Record<MarketEvent["eventName"], string> = {
  Contribution: "contributed",
  RefundClaimed: "claimed a refund",
  PoolFinalized: "Pool finalized",
  PoolCancelled: "Pool cancelled",
  PositionMigrated: "moved a position",
  QuantumKeyRegistered: "enabled Quantum Shield",
};

// Re-render relative times once a minute without impure calls during render.
function subscribeMinute(cb: () => void) {
  const t = window.setInterval(cb, 60_000);
  return () => window.clearInterval(t);
}
const useNow = () =>
  useSyncExternalStore(
    subscribeMinute,
    () => Math.floor(Date.now() / 60_000) * 60_000,
    () => 0,
  );

/** Real onchain market activity. Empty states are designed, never filled with samples. */
export function MarketActivity({ slug, limit = 10, title = "Activity", className }: { slug?: string; limit?: number; title?: string; className?: string }) {
  const { data, isLoading, isError } = useMarketEvents({ slug, limit });
  const now = useNow();

  return (
    <section aria-label={title} className={cn("panel flex flex-col", className)}>
      <div className="flex items-center justify-between border-b border-line px-4 py-3">
        <h3 className="flex items-center gap-2 text-[13px] font-medium">
          <ActivityIcon size={14} className="text-elysium" /> {title}
        </h3>
        <span className="terminal flex items-center gap-1.5 text-muted">
          <span className="live-dot size-1.5 rounded-full bg-elysium" aria-hidden /> ONCHAIN
        </span>
      </div>
      {isLoading ? (
        <ul className="space-y-3 p-4">
          {Array.from({ length: 4 }).map((_, i) => (
            <li key={i} className="skeleton h-9" />
          ))}
        </ul>
      ) : isError ? (
        <p className="p-6 text-[12.5px] text-muted">Activity is temporarily unavailable.</p>
      ) : !data || data.length === 0 ? (
        <EmptyActivity />
      ) : (
        <ul className="divide-y divide-line" data-testid="market-activity">
          {data.map((e) => (
            <li key={e.id} className="group flex items-start justify-between gap-3 px-4 py-3">
              <div className="min-w-0">
                <div className="text-[12.5px]">
                  {e.wallet && e.eventName !== "PoolFinalized" && e.eventName !== "PoolCancelled" ? (
                    <>
                      <span className="font-mono text-foreground-soft">{shortenAddress(e.wallet)}</span>{" "}
                      <span className="text-muted-strong">{VERB[e.eventName]}</span>
                    </>
                  ) : (
                    <span className="text-foreground-soft">{VERB[e.eventName]}</span>
                  )}
                </div>
                {!slug && (
                  <Link href={`/drops/${e.poolSlug}`} className="mt-0.5 block truncate text-[11.5px] text-muted hover:text-foreground">
                    {e.poolName}
                  </Link>
                )}
              </div>
              <div className="shrink-0 text-right">
                {e.amount && e.eventName !== "QuantumKeyRegistered" && (
                  <div className={cn("tabular text-[12.5px]", e.eventName === "Contribution" ? "text-elysium" : "text-foreground-soft")}>
                    {e.eventName === "RefundClaimed" ? "−" : ""}
                    {formatTokenAmount(BigInt(e.amount), 18, { maxFractionDigits: 3 })} HYPE
                  </div>
                )}
                <a
                  href={explorer.tx(e.txHash)}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="terminal mt-0.5 inline-flex items-center gap-1 text-muted hover:text-foreground"
                  aria-label="View transaction on Elysium Explorer"
                >
                  {now ? relativeTime(e.timestamp, now) : "—"} <ExternalIcon size={10} />
                </a>
              </div>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

function EmptyActivity() {
  return (
    <div className="flex flex-1 flex-col items-center justify-center px-6 py-12 text-center">
      <svg width="120" height="40" viewBox="0 0 120 40" aria-hidden className="text-elysium">
        <line x1="0" y1="20" x2="120" y2="20" stroke="currentColor" strokeOpacity="0.15" />
        <path d="M0 20 H44 L50 12 L56 28 L62 20 H120" fill="none" stroke="currentColor" strokeOpacity="0.55" strokeWidth="1.2" className="draw-line" />
      </svg>
      <p className="mt-4 font-display text-[20px] text-foreground">Waiting for the market to move.</p>
      <p className="mt-1 text-[12px] text-muted">Contributions and pool events appear here as they settle on Elysium.</p>
    </div>
  );
}
