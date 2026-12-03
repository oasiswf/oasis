import type { Metadata } from "next";
import Image from "next/image";
import { NetworkPanel } from "@/components/market/editorial-sections";
import { ButtonLink } from "@/components/ui/button";
import { ArrowRight } from "@/components/ui/icons";
import { publicEnv } from "@/lib/env";

export const metadata: Metadata = {
  title: "About",
  description: "Rare ownership was built for the few. Oasis turns curated real-world collectibles into transparent onchain pools on Elysium.",
  alternates: { canonical: "/about" },
};

const CHAPTERS = [
  {
    n: "I",
    title: "Why rare assets",
    body: [
      "The objects collectors care about most — certain watches, certain bags, certain pairs of sneakers — are scarce by design and recognised worldwide.",
      "That scarcity is what makes them interesting. It is also what keeps most people out.",
    ],
  },
  {
    n: "II",
    title: "Why fractional ownership",
    body: [
      "A pool lets many people participate in one asset without any single person buying the whole.",
      "Each contribution is recorded against your wallet, so your position is something you can see and verify — not a promise in a spreadsheet.",
    ],
  },
  {
    n: "III",
    title: "Why Elysium",
    body: [
      "Elysium is a high-performance EVM network. Pools are ordinary, inspectable smart contracts; contributions and gas are both HYPE.",
      "Wallet-native means no Oasis account: your wallet is the account.",
    ],
  },
  {
    n: "IV",
    title: "How we think about curation",
    body: [
      "Few lots, chosen carefully. Each is documented — authentication, condition, custody — before it settles.",
      "We would rather list four things well than four hundred badly.",
    ],
  },
];

export default function AboutPage() {
  return (
    <>
      <section className="relative isolate overflow-hidden border-b border-line">
        <div aria-hidden className="absolute inset-0 -z-10">
          <Image src="/assets/atmosphere/vault.svg" alt="" fill priority sizes="100vw" unoptimized className="object-cover" />
          <div className="absolute inset-0 bg-gradient-to-b from-background/20 via-background/40 to-background" />
        </div>
        <div className="container-oasis py-24 sm:py-36">
          <div className="eyebrow">About Oasis</div>
          <h1 className="mt-6 max-w-5xl font-display text-[52px] leading-[0.95] tracking-[-0.02em] sm:text-[92px]">
            Rare ownership was built for the few. <em className="text-muted-strong">Oasis is changing the structure.</em>
          </h1>
          <p className="mt-8 max-w-xl text-[16px] leading-relaxed text-muted-strong">
            Oasis turns curated real-world collectibles into transparent onchain pools on Elysium. The asset comes first. The pool gives it
            structure. Your wallet gives you access.
          </p>
          <div className="mt-10 flex flex-wrap gap-3">
            <ButtonLink href="/pools" size="lg">
              Explore the market <ArrowRight size={15} />
            </ButtonLink>
            <ButtonLink href="/how-it-works" variant="outline" size="lg">
              How it works
            </ButtonLink>
          </div>
        </div>
      </section>

      <div className="container-oasis">
        {CHAPTERS.map((c) => (
          <section key={c.n} className="grid gap-6 border-b border-line py-16 md:grid-cols-[120px_1fr_1.2fr] md:gap-10 md:py-20">
            <span className="font-display text-[28px] text-elysium">{c.n}</span>
            <h2 className="font-display text-[40px] leading-[1] sm:text-[52px]">{c.title}</h2>
            <div className="space-y-4 text-[15.5px] leading-relaxed text-muted-strong">
              {c.body.map((p) => (
                <p key={p}>{p}</p>
              ))}
            </div>
          </section>
        ))}

        <section className="grid gap-10 py-20 lg:grid-cols-[1.2fr_1fr] lg:items-end">
          <div>
            <h2 className="font-display text-[40px] leading-[1.02] sm:text-[52px]">
              What Oasis is <em className="text-muted-strong">— and is not.</em>
            </h2>
            <dl className="mt-10 grid gap-8 sm:grid-cols-2">
              <div>
                <dt className="eyebrow text-elysium">Is</dt>
                <dd className="mt-3 space-y-2 text-[14.5px] text-muted-strong">
                  <p>A market for curated physical assets.</p>
                  <p>One contract per pool, on Elysium.</p>
                  <p>Contributions, refunds and positions you can verify.</p>
                </dd>
              </div>
              <div>
                <dt className="eyebrow text-luxury">Is not</dt>
                <dd className="mt-3 space-y-2 text-[14.5px] text-muted-strong">
                  <p>A launchpad, casino or yield product.</p>
                  <p>A promise of returns, liquidity or resale value.</p>
                  <p>An official Elysium or Kinetiq product or partner.</p>
                </dd>
              </div>
            </dl>
          </div>
          <NetworkPanel />
        </section>

        {publicEnv.oasisTokenAddress && (
          <section className="border-t border-line py-16">
            <h2 className="font-display text-[34px]">$OASIS utility (planned)</h2>
            <p className="mt-4 max-w-2xl text-[14.5px] leading-relaxed text-muted-strong">
              A token contract is configured for this deployment. Potential utility modules — exclusive pool allowlists, priority access, collector tiers and
              reduced platform fees — are planned and are not live until shown as active in the product. Oasis does not offer yield or guaranteed staking
              returns.
            </p>
          </section>
        )}
      </div>
    </>
  );
}
