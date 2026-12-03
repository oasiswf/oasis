"use client";

import { usePoolsOnchain } from "@/components/pools/use-pool-onchain";
import type { PublicPool } from "@/lib/pools/types";
import { AssetCard } from "./asset-card";

/** Drops catalogue: one featured lot spanning two columns, upcoming lots stacked alongside. */
export function CatalogueGrid({ pools }: { pools: PublicPool[] }) {
  const chain = usePoolsOnchain(pools);
  const [lead, ...rest] = [...pools].sort((a, b) => Number(b.featured) - Number(a.featured) || Number(a.locked) - Number(b.locked));
  if (!lead) return null;
  return (
    <section aria-label="Featured and upcoming lots" className="mt-10 grid gap-3 lg:grid-cols-3 lg:grid-rows-3">
      <AssetCard pool={lead} snapshot={chain.byPoolId.get(lead.id)?.snapshot} loading={chain.isLoading} index={0} priority size="lg" className="lg:col-span-2 lg:row-span-3" />
      {rest.slice(0, 3).map((p, i) => (
        <AssetCard
          key={p.id}
          pool={p}
          snapshot={chain.byPoolId.get(p.id)?.snapshot}
          loading={chain.isLoading}
          index={i + 1}
          compactVeil
          className="[&>div:first-child]:aspect-[16/9] lg:min-h-[200px] lg:[&>div:first-child]:aspect-auto lg:[&>div:first-child]:h-full"
        />
      ))}
    </section>
  );
}
