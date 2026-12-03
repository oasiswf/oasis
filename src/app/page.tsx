import { EditorialHero } from "@/components/market/editorial-hero";
import { AssetLifecycle, AssetSpotlight, ElysiumSection, UpcomingDrops, WhyOasis } from "@/components/market/editorial-sections";
import { GenesisCarousel } from "@/components/market/genesis-carousel";
import { MarketActivity } from "@/components/market/market-activity";
import { PoolMarketTable } from "@/components/market/pool-market-table";
import { SectionIntro } from "@/components/market/primitives";
import { ButtonLink } from "@/components/ui/button";
import { ArrowRight } from "@/components/ui/icons";
import { getPublicPools } from "@/lib/server/catalog";

export const dynamic = "force-dynamic";

export default async function HomePage() {
  const pools = await getPublicPools();
  const featured = pools.find((p) => p.featured && !p.locked) ?? pools.find((p) => !p.locked) ?? null;

  return (
    <>
      <EditorialHero featured={featured} pools={pools} />

      <section aria-labelledby="genesis-heading" className="container-oasis mt-24">
        <SectionIntro
          index="01"
          eyebrow="Genesis collection"
          id="genesis-heading"
          title={<>On the <em className="text-muted-strong">market.</em></>}
          description="Four collector-grade lots open the Oasis market. Terms reveal as each drop unlocks."
        />
        <div className="mt-6">
          <GenesisCarousel pools={pools} />
        </div>
      </section>

      <section aria-labelledby="market-heading" className="container-oasis mt-32">
        <SectionIntro
          index="02"
          eyebrow="Market"
          id="market-heading"
          title="Oasis Market"
          description="Track active and upcoming real-world asset pools. Every figure is read from the pool contracts on Elysium."
          aside={
            <ButtonLink href="/pools" variant="outline">
              Full market <ArrowRight size={14} />
            </ButtonLink>
          }
        />
        <div className="mt-10 grid gap-6 xl:grid-cols-[1fr_300px]">
          <PoolMarketTable pools={pools} />
          <MarketActivity className="xl:self-start" />
        </div>
      </section>

      {featured && (
        <div className="mt-32">
          <AssetSpotlight pool={featured} />
        </div>
      )}

      <WhyOasis />

      <section aria-labelledby="process-heading" className="container-oasis mt-32">
        <div className="grid gap-10 lg:grid-cols-[0.9fr_2fr] lg:items-end">
          <div>
            <div className="eyebrow mb-4 flex items-center gap-3">
              <span className="text-elysium">04</span>
              <span className="h-px w-6 bg-line-strong" aria-hidden />
              Process
            </div>
            <h2 id="process-heading" className="font-display text-[40px] leading-[1.02] sm:text-[52px]">
              From physical asset <em className="text-muted-strong">to onchain position.</em>
            </h2>
          </div>
          <p className="max-w-lg text-[14.5px] leading-relaxed text-muted-strong lg:justify-self-end">
            Six stages, each with a checkpoint you can verify. The process is clear; outcomes are never promised.
          </p>
        </div>
        <div className="mt-14">
          <AssetLifecycle />
        </div>
      </section>

      <ElysiumSection />
      <UpcomingDrops pools={pools} />
    </>
  );
}
