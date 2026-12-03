"use client";

import Link from "next/link";
import { AssetImage, StatusBadge, categoryLabel } from "@/components/pools/pool-visuals";
import { cn } from "@/lib/cn";
import { poolFigures } from "@/lib/pools/figures";
import { derivePoolStatus, type OnchainPoolSnapshot } from "@/lib/pools/status";
import type { PublicPool } from "@/lib/pools/types";
import { PoolProgress } from "./primitives";

/**
 * Auction-catalogue entry: the image dominates; brand, name, category, status and progress sit
 * in a quiet overlay. Locked lots are veiled, never faked.
 */
export function AssetCard({
  pool,
  snapshot,
  loading,
  index,
  priority,
  className,
  size = "md",
  compactVeil,
}: {
  pool: PublicPool;
  snapshot?: OnchainPoolSnapshot;
  loading?: boolean;
  index?: number;
  priority?: boolean;
  className?: string;
  size?: "md" | "lg";
  compactVeil?: boolean;
}) {
  const derived = derivePoolStatus(pool, snapshot, { loading: loading && !snapshot && Boolean(pool.contractAddress) });
  const f = poolFigures(pool, snapshot);
  const locked = derived.status === "LOCKED";

  return (
    <article
      data-testid="asset-card"
      className={cn(
        "group interactive-border relative flex flex-col overflow-hidden rounded-[var(--radius-lg)] border border-line bg-surface-2",
        className,
      )}
    >
      <AssetImage
        media={pool.asset.media[0]}
        locked={locked}
        unlockAt={pool.unlockAt}
        compactVeil={compactVeil}
        hideVeilGlyph={compactVeil}
        priority={priority}
        sizes={size === "lg" ? "(min-width:1024px) 60vw, 100vw" : "(min-width:1280px) 300px, (min-width:768px) 40vw, 80vw"}
        className={size === "lg" ? "aspect-[4/3] sm:aspect-[16/11]" : "aspect-[4/5]"}
        imageClassName={!locked ? "group-hover:scale-[1.025]" : undefined}
      />
      <div className="pointer-events-none absolute inset-x-0 top-0 flex items-start justify-between p-3.5">
        <span className="terminal text-muted">{index !== undefined ? `LOT ${String(index + 1).padStart(2, "0")}` : ""}</span>
        <StatusBadge derived={derived} />
      </div>
      <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/90 via-black/60 to-transparent p-4 pt-16">
        <div className="eyebrow text-muted-strong">
          {pool.asset.brand} · {categoryLabel(pool.asset.category)}
        </div>
        <h3 className={cn("mt-1.5 font-display leading-[1.05] text-foreground", size === "lg" ? "text-[34px] sm:text-[44px]" : "text-[24px]")}>
          <Link href={`/drops/${pool.slug}`} className="after:absolute after:inset-0 after:content-['']">
            {pool.asset.name}
          </Link>
        </h3>
        {locked ? (
          <p className="mt-2 text-[12px] text-muted">{pool.asset.teaser}</p>
        ) : (
          <div className="mt-3">
            <PoolProgress bps={f.bps} label={`${pool.asset.name} funding progress`} size="xs" live={derived.status === "LIVE"} />
            <div className="terminal mt-2 flex justify-between text-muted-strong">
              <span>{f.committedPercent === "—" ? "— COMMITTED" : `${f.committedPercent} COMMITTED`}</span>
              <span>{f.target}</span>
            </div>
          </div>
        )}
      </div>
    </article>
  );
}
