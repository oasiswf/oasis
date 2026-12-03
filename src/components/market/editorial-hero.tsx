"use client";

import Image from "next/image";
import Link from "next/link";
import { motion, useReducedMotion, useScroll, useTransform } from "motion/react";
import { useRef } from "react";
import { ButtonLink } from "@/components/ui/button";
import { ArrowRight, ShieldIcon } from "@/components/ui/icons";
import type { PublicPool } from "@/lib/pools/types";
import { FeaturedLot } from "./featured-lot";
import { MarketMetrics } from "./market-metrics";

/** Full-bleed vault environment, editorial statement, featured lot and live market figures. */
export function EditorialHero({ featured, pools }: { featured: PublicPool | null; pools: PublicPool[] }) {
  const ref = useRef<HTMLElement>(null);
  const reduce = useReducedMotion();
  const { scrollYProgress } = useScroll({ target: ref, offset: ["start start", "end start"] });
  const y = useTransform(scrollYProgress, [0, 1], reduce ? ["0%", "0%"] : ["0%", "14%"]);
  const fade = useTransform(scrollYProgress, [0, 0.8], [1, reduce ? 1 : 0.35]);

  return (
    <section ref={ref} aria-labelledby="hero-heading" className="relative isolate -mt-px overflow-hidden border-b border-line">
      <motion.div aria-hidden style={{ y, opacity: fade }} className="absolute inset-0 -z-10">
        <Image src="/assets/atmosphere/vault.svg" alt="" fill priority sizes="100vw" unoptimized className="object-cover" />
        <div className="absolute inset-0 bg-gradient-to-b from-background/30 via-background/10 to-background" />
        <div className="absolute inset-0 bg-gradient-to-r from-background via-background/60 to-transparent" />
      </motion.div>

      <div className="container-oasis pt-14 pb-10 sm:pt-20 lg:pt-24">
        <div className="grid items-center gap-12 lg:grid-cols-[1.05fr_1fr] lg:gap-16">
          <div>
            <div className="eyebrow flex items-center gap-3">
              <span className="text-foreground-soft">Oasis</span>
              <span className="h-px w-6 bg-line-strong" aria-hidden />
              <span className="text-elysium">Elysium</span>
            </div>
            <h1
              id="hero-heading"
              className="reveal-up mt-6 font-display text-[54px] leading-[0.95] tracking-[-0.02em] text-foreground sm:text-[76px] lg:text-[88px]"
            >
              The market for <em className="text-foreground-soft">rare</em> ownership.
            </h1>
            <p className="mt-6 max-w-md text-[15px] leading-relaxed text-muted-strong">
              Oasis turns curated watches, sneakers, bags and collectibles into transparent fractional pools on Elysium.
            </p>
            <div className="mt-8 flex flex-wrap items-center gap-3">
              <ButtonLink href="/pools" size="lg">
                Explore pools <ArrowRight size={15} />
              </ButtonLink>
              <ButtonLink href="/how-it-works" variant="outline" size="lg">
                How Oasis works
              </ButtonLink>
            </div>
            <Link href="/quantum" className="group mt-8 inline-flex items-center gap-2.5 text-[12px] text-muted-strong hover:text-foreground">
              <span className="inline-flex h-5 items-center gap-1 rounded-full border border-elysium/30 px-2 text-[9.5px] tracking-[0.16em] text-elysium uppercase">
                <ShieldIcon size={10} /> New
              </span>
              Quantum Shield — post-quantum protection for positions
              <ArrowRight size={12} className="transition-transform group-hover:translate-x-0.5" />
            </Link>
          </div>
          {featured && <FeaturedLot pool={featured} />}
        </div>
        <MarketMetrics pools={pools} className="mt-16" />
      </div>
    </section>
  );
}
