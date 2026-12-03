import type { Metadata } from "next";
import { CatalogueGrid } from "@/components/market/catalogue-grid";
import { PoolMarketTable } from "@/components/market/pool-market-table";
import { SectionIntro } from "@/components/market/primitives";
import { getPublicPools } from "@/lib/server/catalog";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Drops",
  description: "Rare assets entering the Oasis market — curated watches, sneakers, bags and collectibles on Elysium.",
  alternates: { canonical: "/drops" },
};

export default async function DropsPage() {
  const pools = await getPublicPools();
  const locked = pools.filter((p) => p.locked).length;

  return (
    <div className="container-oasis pt-14 sm:pt-20">
      <div className="flex flex-col justify-between gap-8 border-b border-line pb-10 lg:flex-row lg:items-end">
        <div>
          <div className="eyebrow">Catalogue · Genesis</div>
          <h1 className="mt-4 font-display text-[64px] leading-[0.9] tracking-[-0.02em] sm:text-[96px]">Drops</h1>
          <p className="mt-5 max-w-md text-[15px] text-muted-strong">Rare assets entering the Oasis market.</p>
        </div>
        <dl className="terminal grid grid-cols-3 gap-8 text-muted">
          {[
            ["LOTS", String(pools.length).padStart(2, "0")],
            ["UNLOCKED", String(pools.length - locked).padStart(2, "0")],
            ["LOCKED", String(locked).padStart(2, "0")],
          ].map(([k, v]) => (
            <div key={k} className="flex flex-col-reverse">
              <dt>{k}</dt>
              <dd className="font-display text-[40px] leading-none text-foreground">{v}</dd>
            </div>
          ))}
        </dl>
      </div>

      <CatalogueGrid pools={pools} />

      <section aria-labelledby="all-lots" className="mt-28">
        <SectionIntro eyebrow="Full catalogue" id="all-lots" title="Every lot, as market data." />
        <div className="mt-10">
          <PoolMarketTable pools={pools} />
        </div>
      </section>
    </div>
  );
}
