import type { Metadata } from "next";
import { ElysiumMark } from "@/components/brand/elysium-mark";
import { ContentSection, PageHero } from "@/components/content/page-hero";
import { ButtonLink } from "@/components/ui/button";
import { ActivityIcon, ArrowRight, BoltIcon, LayersIcon, WalletIcon } from "@/components/ui/icons";
import { ElysiumBadge } from "@/components/ui/primitives";
import { ELYSIUM_CHAIN_ID, ELYSIUM_CHAIN_ID_HEX, elysium, explorer } from "@/lib/chains/elysium";
import { ELYSIUM_DEFAULT_RPC } from "@/lib/env";

export const metadata: Metadata = {
  title: "Built on Elysium",
  description: "Why Oasis pools run on Elysium: EVM compatibility, HYPE-native transactions and transparent onchain activity.",
  alternates: { canonical: "/elysium" },
};

const POINTS = [
  { icon: <LayersIcon size={20} />, title: "EVM compatibility", body: "Standard Solidity contracts and familiar wallets such as MetaMask and Rabby." },
  { icon: <BoltIcon size={20} />, title: "HYPE-native transactions", body: "Contributions and gas both use HYPE, the network's native asset." },
  { icon: <WalletIcon size={20} />, title: "Wallet-native access", body: "Your wallet is your account. No separate sign-up." },
  { icon: <ActivityIcon size={20} />, title: "Transparent pool activity", body: "Every contribution, refund and finalization is an inspectable onchain event." },
];

export default function ElysiumPage() {
  const network = [
    ["Network", "Elysium"],
    ["Chain ID", `${ELYSIUM_CHAIN_ID} (${ELYSIUM_CHAIN_ID_HEX})`],
    ["Gas token", "HYPE · 18 decimals"],
    ["Architecture", "EVM · Arbitrum Orbit / Nitro, settling to HyperEVM"],
    ["Public RPC", ELYSIUM_DEFAULT_RPC],
  ];
  return (
    <>
      <PageHero
        dark
        eyebrow={
          <span className="flex items-center gap-4">
            <ElysiumMark variant="color" size={44} label="Elysium" />
            <ElysiumBadge dark />
          </span>
        }
        title="Built on Elysium"
        description="Oasis uses Elysium's high-performance EVM infrastructure to make rare-asset pool participation fast, wallet-native and transparent."
      >
        <div className="flex flex-wrap gap-3">
          <ButtonLink href="/drops" size="lg">
            Explore Pools <ArrowRight size={16} />
          </ButtonLink>
          <ButtonLink href={explorer.home()} external variant="darkOutline" size="lg">
            Elysium Explorer
          </ButtonLink>
        </div>
      </PageHero>

      <ContentSection title="Why Elysium">
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {POINTS.map((p) => (
            <div key={p.title} className="card p-6">
              <span className="grid size-10 place-items-center rounded-2xl bg-elysium-soft text-elysium-ink">{p.icon}</span>
              <h3 className="mt-5 text-[16px] font-semibold">{p.title}</h3>
              <p className="mt-1.5 text-[13.5px] leading-relaxed text-muted-strong">{p.body}</p>
            </div>
          ))}
        </div>
      </ContentSection>

      <ContentSection title="Network details">
        <div className="on-dark overflow-hidden rounded-[28px] bg-ink text-on-ink">
          <dl className="divide-y divide-dark-line">
            {network.map(([k, v]) => (
              <div key={k} className="grid gap-1 px-6 py-4 sm:grid-cols-[200px_1fr]">
                <dt className="text-[12px] font-semibold tracking-[0.12em] text-dark-muted uppercase">{k}</dt>
                <dd className="font-mono text-[14px] break-all">{v}</dd>
              </div>
            ))}
            <div className="grid gap-1 px-6 py-4 sm:grid-cols-[200px_1fr]">
              <dt className="text-[12px] font-semibold tracking-[0.12em] text-dark-muted uppercase">Explorer</dt>
              <dd>
                <a href={explorer.home()} target="_blank" rel="noopener noreferrer" className="font-mono text-[14px] text-elysium hover:underline">
                  {elysium.blockExplorers.default.url}
                </a>
              </dd>
            </div>
          </dl>
        </div>
        <p className="mt-5 text-[13px] leading-relaxed text-muted">
          Not to be confused with an older, unrelated chain also named Elysium (chain IDs 1338/1339, LAVA token). Oasis
          only operates on chain ID 99901. Oasis is built on Elysium and is not an official Elysium or Kinetiq product or
          partner.
        </p>
      </ContentSection>
    </>
  );
}
