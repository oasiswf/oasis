"use client";

import Link from "next/link";
import { AssetImage, StatusBadge, categoryLabel } from "@/components/pools/pool-visuals";
import { usePoolOnchain } from "@/components/pools/use-pool-onchain";
import { ArrowRight } from "@/components/ui/icons";
import { poolFigures } from "@/lib/pools/figures";
import type { PublicPool } from "@/lib/pools/types";
import { KeyValue, PoolProgress } from "./primitives";

/** The featured pool presented as an auction lot: object first, terms in thin-ruled rows. */
export function FeaturedLot({ pool }: { pool: PublicPool }) {
  const { snapshot, derived } = usePoolOnchain(pool);
  const f = poolFigures(pool, snapshot);

  return (
    <article className="relative" aria-label={`Featured lot: ${pool.asset.name}`}>
      <div className="grid gap-0 overflow-hidden rounded-[var(--radius-xl)] border border-line bg-black/40 backdrop-blur-sm sm:grid-cols-[1.1fr_1fr]">
        <AssetImage
          media={pool.asset.media[0]}
          locked={pool.locked}
          priority
          sizes="(min-width:1024px) 360px, 100vw"
          className="aspect-square sm:aspect-auto sm:min-h-[420px]"
          imageClassName="hover:scale-[1.02]"
        />
        <div className="flex flex-col p-6">
          <div className="flex items-center justify-between">
            <span className="terminal text-muted">FEATURED LOT</span>
            <StatusBadge derived={derived} />
          </div>
          <div className="mt-6 eyebrow text-muted-strong">{pool.asset.brand}</div>
          <h2 className="mt-2 font-display text-[34px] leading-[1.02] text-foreground">{pool.asset.name}</h2>
          <div className="mt-1 text-[12px] text-muted">
            {categoryLabel(pool.asset.category)}
            {pool.asset.reference ? ` · Ref. ${pool.asset.reference}` : ""}
          </div>
          <dl className="mt-5">
            <KeyValue label="Pool target" value={f.target} />
            <KeyValue label="Minimum" value={f.minimum} />
            <KeyValue label="Committed" value={f.committedPercent} />
            <KeyValue label="Chain" value="Elysium" />
          </dl>
          <PoolProgress bps={f.bps} label="Featured pool funding progress" size="sm" live={derived.status === "LIVE"} className="mt-5" />
          <Link
            href={`/drops/${pool.slug}`}
            className="group mt-auto inline-flex items-center justify-between pt-6 text-[13px] text-foreground"
          >
            <span className="border-b border-transparent transition-colors group-hover:border-foreground">View pool</span>
            <ArrowRight size={14} className="transition-transform duration-[var(--dur)] group-hover:translate-x-1" />
          </Link>
        </div>
      </div>
      {derived.note && <p className="mt-3 text-[11.5px] text-muted">{derived.note}</p>}
    </article>
  );
}
