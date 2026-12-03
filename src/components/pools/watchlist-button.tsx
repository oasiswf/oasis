"use client";

import { useState } from "react";
import { useAccount } from "wagmi";
import { BookmarkIcon } from "@/components/ui/icons";
import { useWatchlist } from "@/components/wallet/hooks";
import { useConnectModal } from "@/components/wallet/wallet-modal";
import { cn } from "@/lib/cn";

/** Wallet-specific watchlist toggle. First use asks for a one-time signature (no gas). */
export function WatchlistButton({ poolId, dark, className }: { poolId: string; dark?: boolean; className?: string }) {
  const { isConnected } = useAccount();
  const { openConnect } = useConnectModal();
  const watchlist = useWatchlist();
  const [error, setError] = useState<string | null>(null);
  const watching = watchlist.poolIds.has(poolId);

  if (watchlist.status === "unavailable") return null;

  return (
    <div className={className}>
      <button
        type="button"
        aria-pressed={watching}
        disabled={watchlist.isUpdating}
        onClick={async () => {
          setError(null);
          if (!isConnected) return openConnect();
          try {
            await watchlist.toggle(poolId, !watching);
          } catch (e) {
            setError(e instanceof Error ? e.message : "Could not update watchlist.");
          }
        }}
        className={cn(
          "inline-flex items-center gap-1.5 text-[12.5px] font-medium transition-colors disabled:opacity-60",
          dark ? "text-white hover:text-elysium" : "text-foreground hover:text-elysium-ink",
        )}
      >
        <BookmarkIcon size={15} filled={watching} className={watching ? (dark ? "text-elysium" : "text-elysium-ink") : undefined} />
        {watchlist.isUpdating ? "Saving…" : watching ? "On your watchlist" : "Add to Watchlist"}
      </button>
      {error && (
        <p role="alert" className={cn("mt-1 text-[11.5px]", dark ? "text-[#f6b3ab]" : "text-danger")}>
          {/rejected/i.test(error) ? "Signature rejected — watchlist not updated." : error}
        </p>
      )}
    </div>
  );
}
