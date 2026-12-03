"use client";

import { useRef } from "react";
import { usePoolsOnchain } from "@/components/pools/use-pool-onchain";
import { ArrowRight } from "@/components/ui/icons";
import type { PublicPool } from "@/lib/pools/types";
import { AssetCard } from "./asset-card";

/** Horizontally scrolling catalogue of Genesis lots. */
export function GenesisCarousel({ pools }: { pools: PublicPool[] }) {
  const chain = usePoolsOnchain(pools);
  const track = useRef<HTMLDivElement>(null);
  const scroll = (dir: 1 | -1) => track.current?.scrollBy({ left: dir * (track.current.clientWidth * 0.8), behavior: "smooth" });

  return (
    <div>
      <div className="mb-5 flex justify-end gap-1.5">
        <button type="button" onClick={() => scroll(-1)} aria-label="Previous lots" className="grid size-9 place-items-center rounded-full border border-line text-muted-strong hover:border-line-strong hover:text-foreground">
          <ArrowRight size={14} className="rotate-180" />
        </button>
        <button type="button" onClick={() => scroll(1)} aria-label="Next lots" className="grid size-9 place-items-center rounded-full border border-line text-muted-strong hover:border-line-strong hover:text-foreground">
          <ArrowRight size={14} />
        </button>
      </div>
      <div ref={track} className="no-scrollbar -mx-4 flex snap-x snap-mandatory gap-3 overflow-x-auto px-4 pb-2 sm:-mx-6 sm:px-6 lg:mx-0 lg:px-0" role="list" aria-label="Genesis lots">
        {pools.map((pool, i) => (
          <div key={pool.id} role="listitem" className="w-[78%] shrink-0 snap-start sm:w-[44%] lg:w-[calc((100%-36px)/4)]">
            <AssetCard pool={pool} snapshot={chain.byPoolId.get(pool.id)?.snapshot} loading={chain.isLoading} index={i} priority={i < 2} />
          </div>
        ))}
      </div>
    </div>
  );
}
