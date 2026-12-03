import type { Metadata } from "next";
import { MarketActivity } from "@/components/market/market-activity";
import { MarketMetrics } from "@/components/market/market-metrics";
import { PoolMarketTable } from "@/components/market/pool-market-table";
import { getPublicPools } from "@/lib/server/catalog";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Oasis Market",
  description: "Track active and upcoming real-world asset pools on Elysium — live from the pool contracts.",
  alternates: { canonical: "/pools" },
};

export default async function PoolsPage() {
  const pools = await getPublicPools();
  return (
    <div className="container-oasis pt-14 sm:pt-20">
      <div className="eyebrow">Market · Elysium</div>
      <h1 className="mt-4 font-display text-[56px] leading-[0.92] tracking-[-0.02em] sm:text-[84px]">
        Oasis <em className="text-muted-strong">Market</em>
      </h1>
      <p className="mt-5 max-w-lg text-[15px] text-muted-strong">Track active and upcoming real-world asset pools. Read live from the contracts.</p>
      <MarketMetrics pools={pools} variant="editorial" className="mt-12" />
      <div className="mt-12 grid gap-6 xl:grid-cols-[1fr_300px]">
        <PoolMarketTable pools={pools} />
        <MarketActivity className="xl:self-start" limit={15} />
      </div>
    </div>
  );
}
