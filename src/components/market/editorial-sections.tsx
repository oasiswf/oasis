"use client";

import Image from "next/image";
import Link from "next/link";
import { useState } from "react";
import { AssetImage, StatusBadge, categoryLabel } from "@/components/pools/pool-visuals";
import { usePoolOnchain, usePoolsOnchain } from "@/components/pools/use-pool-onchain";
import { WatchlistButton } from "@/components/pools/watchlist-button";
import { ButtonLink } from "@/components/ui/button";
import { ActivityIcon, ArrowRight, BoltIcon, LayersIcon, WalletIcon } from "@/components/ui/icons";
import { cn } from "@/lib/cn";
import { ELYSIUM_CHAIN_ID, explorer } from "@/lib/chains/elysium";
import { formatDate } from "@/lib/formatters";
import { poolFigures } from "@/lib/pools/figures";
import { derivePoolStatus } from "@/lib/pools/status";
import type { PublicPool } from "@/lib/pools/types";
import { PoolProgress, SectionIntro } from "./primitives";
import { ElysiumMark } from "@/components/brand/elysium-mark";

// ── Asset spotlight ──────────────────────────────────────────────────────────

/** Auction-house campaign for the current live (or featured) lot. */
export function AssetSpotlight({ pool }: { pool: PublicPool }) {
  const { snapshot, derived } = usePoolOnchain(pool);
  const f = poolFigures(pool, snapshot);
  return (
    <section aria-labelledby="spotlight-heading" className="border-y border-line bg-surface-2">
      <div className="grid lg:grid-cols-2">
        <div className="relative">
          <AssetImage
            media={pool.asset.media[1] ?? pool.asset.media[0]}
            sizes="(min-width:1024px) 50vw, 100vw"
            className="h-full min-h-[420px] lg:min-h-[640px]"
          />
          <div aria-hidden className="pointer-events-none absolute inset-0 bg-gradient-to-r from-transparent via-transparent to-surface-2/70" />
        </div>
        <div className="flex flex-col justify-center px-6 py-14 sm:px-12 lg:px-16">
          <div className="flex items-center gap-3">
            <span className="eyebrow">Current lot</span>
            <StatusBadge derived={derived} />
          </div>
          <h2 id="spotlight-heading" className="mt-6 font-display text-[48px] leading-[0.98] sm:text-[64px]">
            {pool.asset.name}
          </h2>
          <p className="mt-6 max-w-md font-display text-[22px] leading-snug text-foreground-soft">
            {pool.asset.teaser}
            <span className="mt-2 block text-muted-strong">Now accessible through an Oasis pool.</span>
          </p>
          <dl className="mt-10 grid max-w-md grid-cols-3 gap-6 border-t border-line pt-6">
            {[
              ["Target", f.target],
              ["Minimum", f.minimum],
              ["Committed", f.committedPercent],
            ].map(([k, v]) => (
              <div key={k}>
                <dd className="tabular font-display text-[24px] leading-none">{v}</dd>
                <dt className="eyebrow mt-2">{k}</dt>
              </div>
            ))}
          </dl>
          <PoolProgress bps={f.bps} label="Current lot funding progress" live={derived.status === "LIVE"} className="mt-6 max-w-md" />
          <div className="mt-10 flex flex-wrap items-center gap-5">
            <ButtonLink href={`/drops/${pool.slug}`} size="lg">
              View pool <ArrowRight size={15} />
            </ButtonLink>
            <WatchlistButton poolId={pool.id} dark />
          </div>
        </div>
      </div>
    </section>
  );
}

// ── Why Oasis ────────────────────────────────────────────────────────────────

const STATEMENTS = [
  { n: "01", title: "Curated", body: "We start with collector-grade physical assets, not endless listings." },
  { n: "02", title: "Fractional", body: "Pools let you participate without buying the entire underlying asset." },
  { n: "03", title: "Transparent", body: "Every contribution and pool event can be followed on Elysium." },
];

export function WhyOasis() {
  return (
    <section aria-labelledby="why-heading" className="container-oasis mt-32">
      <SectionIntro index="03" eyebrow="Why Oasis" id="why-heading" title={<>Own less than the whole. <em className="text-muted-strong">Still own the position.</em></>} />
      <ol className="mt-14 border-t border-line">
        {STATEMENTS.map((s) => (
          <li key={s.n} className="group grid gap-3 border-b border-line py-8 transition-colors sm:grid-cols-[80px_1fr_1.2fr] sm:items-baseline sm:gap-8">
            <span className="terminal text-elysium">{s.n}</span>
            <h3 className="font-display text-[40px] leading-none transition-transform duration-[var(--dur)] group-hover:translate-x-1 sm:text-[52px]">{s.title}</h3>
            <p className="max-w-md text-[15px] leading-relaxed text-muted-strong">{s.body}</p>
          </li>
        ))}
      </ol>
    </section>
  );
}

// ── Lifecycle ────────────────────────────────────────────────────────────────

const STEPS = [
  { key: "source", title: "Source", body: "A collector-grade asset is identified and secured." },
  { key: "verify", title: "Verify", body: "Authentication, condition and provenance are documented." },
  { key: "pool", title: "Pool", body: "A dedicated pool contract opens on Elysium." },
  { key: "participate", title: "Participate", body: "Wallets contribute HYPE; positions are recorded onchain." },
  { key: "hold", title: "Hold", body: "The asset sits in documented custody once funded." },
  { key: "exit", title: "Exit / resale", body: "A possible future sale. Timing and price are never guaranteed." },
];

/** Horizontal flow joined by a thin mint line. Steps expand on hover / focus. */
export function AssetLifecycle({ activeIndex, compact }: { activeIndex?: number; compact?: boolean }) {
  const [open, setOpen] = useState<number | null>(null);
  return (
    <div className="relative">
      <div aria-hidden className="mint-line absolute top-[15px] right-0 left-0 hidden opacity-60 md:block" />
      <ol className={cn("grid gap-6 md:gap-4", compact ? "grid-cols-2 md:grid-cols-6" : "grid-cols-1 sm:grid-cols-2 md:grid-cols-6")}>
        {STEPS.map((s, i) => {
          const done = activeIndex !== undefined && i < activeIndex;
          const now = activeIndex === i;
          const expanded = open === i;
          return (
            <li key={s.key} aria-current={now ? "step" : undefined}>
              <button
                type="button"
                onMouseEnter={() => setOpen(i)}
                onMouseLeave={() => setOpen(null)}
                onFocus={() => setOpen(i)}
                onBlur={() => setOpen(null)}
                className="w-full text-left"
              >
                <span className="relative z-10 flex items-center gap-3 md:block">
                  <span
                    className={cn(
                      "grid size-[31px] place-items-center rounded-full border bg-background text-[10px] tabular transition-colors",
                      now ? "border-elysium text-elysium shadow-[0_0_14px_-2px_var(--accent-glow)]" : done ? "border-elysium/50 text-elysium/80" : "border-line-strong text-muted-strong",
                    )}
                  >
                    {String(i + 1).padStart(2, "0")}
                  </span>
                  <span className={cn("terminal tracking-[0.18em] md:mt-4 md:block", now ? "text-elysium" : "text-foreground-soft")}>{s.title.toUpperCase()}</span>
                </span>
                <span
                  className={cn(
                    "mt-2 block text-[12.5px] leading-relaxed text-muted transition-[opacity,max-height] duration-[var(--dur)] md:max-h-0 md:overflow-hidden md:opacity-0",
                    (expanded || now || compact) && "md:max-h-24 md:opacity-100",
                  )}
                >
                  {s.body}
                </span>
              </button>
            </li>
          );
        })}
      </ol>
    </div>
  );
}

// ── Built for Elysium ────────────────────────────────────────────────────────

export function NetworkPanel({ className }: { className?: string }) {
  const rows = [
    ["NETWORK", "ELYSIUM"],
    ["CHAIN ID", String(ELYSIUM_CHAIN_ID)],
    ["GAS", "HYPE"],
    ["VM", "EVM"],
    ["STACK", "ARBITRUM ORBIT"],
    ["SETTLEMENT", "HYPEREVM"],
  ];
  return (
    <div className={cn("panel overflow-hidden", className)}>
      <div className="flex items-center justify-between border-b border-line px-4 py-2.5">
        <span className="terminal flex items-center gap-2 text-muted">
          <ElysiumMark size={14} />
          oasis@elysium:~$ network
        </span>
        <span className="terminal flex items-center gap-1.5 text-elysium">
          <span className="size-1.5 rounded-full bg-elysium" aria-hidden /> MAINNET
        </span>
      </div>
      <dl className="divide-y divide-line">
        {rows.map(([k, v]) => (
          <div key={k} className="terminal flex justify-between px-4 py-3">
            <dt className="text-muted">{k}</dt>
            <dd className="text-foreground-soft">{v}</dd>
          </div>
        ))}
      </dl>
      <a href={explorer.home()} target="_blank" rel="noopener noreferrer" className="terminal flex items-center justify-between border-t border-line px-4 py-3 text-muted hover:text-foreground">
        ELYSIUM.KINETIQ.XYZ <ArrowRight size={11} />
      </a>
    </div>
  );
}

const NETWORK_FEATURES = [
  { icon: <BoltIcon size={15} />, title: "Pool contributions", body: "Contribute HYPE straight to a pool contract." },
  { icon: <WalletIcon size={15} />, title: "Wallet-native access", body: "Your wallet is your account. Nothing to sign up for." },
  { icon: <ActivityIcon size={15} />, title: "Onchain activity", body: "Contributions, refunds and settlement are inspectable." },
  { icon: <LayersIcon size={15} />, title: "Ownership tracking", body: "Your proportional position, read from the contract." },
];

export function ElysiumSection() {
  return (
    <section aria-labelledby="elysium-heading" className="relative mt-32 overflow-hidden border-y border-line">
      <div aria-hidden className="absolute inset-0 -z-10 brushed-metal opacity-70" />
      <div aria-hidden className="absolute inset-0 -z-10 orbit-bg opacity-80" />
      <div className="container-oasis grid gap-12 py-20 lg:grid-cols-[1.1fr_1fr] lg:py-28">
        <div>
          <ElysiumMark variant="color" size={48} label="Elysium" className="mb-8" />
          <SectionIntro
            index="05"
            eyebrow="Network"
            id="elysium-heading"
            title={<>Built for <em className="text-elysium">Elysium.</em></>}
            description="Oasis uses Elysium's high-performance EVM infrastructure to make rare-asset participation wallet-native and transparent."
          />
          <ul className="mt-12 grid gap-px overflow-hidden rounded-[var(--radius-lg)] border border-line bg-line sm:grid-cols-2">
            {NETWORK_FEATURES.map((f) => (
              <li key={f.title} className="bg-background/90 p-5">
                <span className="text-elysium">{f.icon}</span>
                <h3 className="mt-4 text-[13.5px] font-medium">{f.title}</h3>
                <p className="mt-1 text-[12.5px] leading-relaxed text-muted">{f.body}</p>
              </li>
            ))}
          </ul>
        </div>
        <div className="flex flex-col justify-end gap-4">
          <NetworkPanel />
          <p className="text-[11.5px] text-muted">Built on Elysium. Oasis is not an official Elysium or Kinetiq product or partner.</p>
        </div>
      </div>
    </section>
  );
}

// ── Upcoming drops ───────────────────────────────────────────────────────────

export function UpcomingDrops({ pools }: { pools: PublicPool[] }) {
  const chain = usePoolsOnchain(pools);
  const upcoming = pools.filter((p) => {
    const s = derivePoolStatus(p, chain.byPoolId.get(p.id)?.snapshot).status;
    return s === "LOCKED" || s === "UPCOMING";
  });
  if (upcoming.length === 0) return null;
  return (
    <section aria-labelledby="upcoming-heading" className="container-oasis mt-32">
      <SectionIntro
        index="06"
        eyebrow="Upcoming"
        id="upcoming-heading"
        title="Entering the market."
        aside={
          <ButtonLink href="/drops" variant="outline">
            All drops <ArrowRight size={14} />
          </ButtonLink>
        }
      />
      <ul className="mt-12 border-t border-line">
        {upcoming.map((p, i) => (
          <li key={p.id}>
            <Link href={`/drops/${p.slug}`} className="group grid grid-cols-[56px_1fr_auto] items-center gap-4 border-b border-line py-4 sm:grid-cols-[48px_72px_1fr_160px_140px_24px]">
              <span className="terminal hidden text-muted sm:block">{String(i + 1).padStart(2, "0")}</span>
              <AssetImage media={p.asset.media[0]} locked={p.locked} compactVeil sizes="72px" className="size-14 rounded-lg sm:size-[72px]" />
              <div className="min-w-0">
                <div className="truncate font-display text-[24px] leading-tight transition-transform duration-[var(--dur)] group-hover:translate-x-1">{p.asset.name}</div>
                <div className="truncate text-[12px] text-muted">{p.asset.teaser}</div>
              </div>
              <span className="hidden text-[12.5px] text-muted-strong sm:block">
                {p.asset.brand} · {categoryLabel(p.asset.category)}
              </span>
              <span className="terminal hidden text-luxury sm:block">{p.unlockAt ? `REVEALS ${formatDate(p.unlockAt).toUpperCase()}` : "REVEALS AT LAUNCH"}</span>
              <ArrowRight size={14} className="text-muted transition-colors group-hover:text-elysium" />
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}

// ── Atmospheric band ─────────────────────────────────────────────────────────

export function AtmosphericSection({ children, className }: { children: React.ReactNode; className?: string }) {
  return (
    <section className={cn("relative isolate overflow-hidden", className)}>
      <div aria-hidden className="absolute inset-0 -z-10 opacity-60">
        <Image src="/assets/atmosphere/vault.svg" alt="" fill sizes="100vw" unoptimized className="object-cover" />
        <div className="absolute inset-0 bg-gradient-to-b from-background via-background/50 to-background" />
      </div>
      {children}
    </section>
  );
}
