import Image from "next/image";
import Link from "next/link";
import { OasisLockup } from "@/components/brand/oasis-logo";
import { XLogo } from "@/components/ui/icons";
import { ElysiumBadge } from "@/components/ui/primitives";
import { ELYSIUM_CHAIN_ID, explorer } from "@/lib/chains/elysium";
import { publicEnv } from "@/lib/env";
import { ELYSIUM_LOGO, ElysiumMark } from "@/components/brand/elysium-mark";

type FooterLink = { href: string; label: string; external?: boolean };

const COLUMNS: { title: string; links: FooterLink[] }[] = [
  {
    title: "Product",
    links: [
      { href: "/pools", label: "Oasis Market" },
      { href: "/drops", label: "Drops" },
      { href: "/portfolio", label: "Portfolio" },
      { href: "/quantum", label: "Quantum Shield" },
    ],
  },
  {
    title: "Company",
    links: [
      { href: "/about", label: "About" },
      { href: "/how-it-works", label: "How it works" },
    ],
  },
  {
    title: "Resources",
    links: [
      { href: "/docs", label: "Docs" },
      { href: "/elysium", label: "Built on Elysium" },
    ],
  },
  {
    title: "Legal",
    links: [
      { href: "/terms", label: "Terms" },
      { href: "/privacy", label: "Privacy" },
      { href: "/risk", label: "Risk" },
    ],
  },
  {
    title: "Network",
    links: [
      { href: explorer.home(), label: "Elysium Explorer", external: true },
      { href: "/elysium", label: `Chain ${ELYSIUM_CHAIN_ID}` },
      ...(publicEnv.xUrl ? [{ href: publicEnv.xUrl, label: "X · @oasiselysium", external: true }] : []),
    ],
  },
];

export function Footer() {
  return (
    <footer className="relative mt-32 overflow-hidden border-t border-line bg-background">
      {/* Exhibition colonnade receding into mist — an original Oasis environment. */}
      <div aria-hidden className="pointer-events-none absolute inset-x-0 bottom-0 h-[520px] opacity-90">
        <Image src="/assets/atmosphere/colonnade.svg" alt="" fill sizes="100vw" unoptimized className="object-cover object-bottom" />
        <div className="absolute inset-0 bg-gradient-to-b from-background via-background/40 to-transparent" />
      </div>

      <div className="relative container-oasis">
        <div className="grid gap-10 pt-16 pb-12 sm:grid-cols-3 md:grid-cols-[1.5fr_repeat(5,1fr)]">
          <div className="max-w-xs sm:col-span-3 md:col-span-1">
            <OasisLockup width={132} />
            <p className="mt-4 font-display text-[22px] leading-snug text-foreground">The market for rare assets on Elysium.</p>
            <p className="mt-3 text-[12.5px] leading-relaxed text-muted-strong">Curated real-world assets. Fractional onchain ownership.</p>
            <div className="mt-5 flex flex-wrap items-center gap-2.5">
              <ElysiumBadge />
              {publicEnv.xUrl && (
                <a
                  href={publicEnv.xUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  aria-label="Oasis on X (opens in a new tab)"
                  className="inline-flex h-8 items-center gap-2 rounded-full border border-line px-3 text-[12px] text-muted-strong transition-colors hover:text-foreground"
                >
                  <XLogo size={11} /> @oasiselysium
                </a>
              )}
            </div>
          </div>
          {COLUMNS.map((col) => (
            <div key={col.title}>
              <h3 className="eyebrow">{col.title}</h3>
              <ul className="mt-4 space-y-2.5">
                {col.links.map((link) => (
                  <li key={link.href + link.label}>
                    {link.external ? (
                      <a href={link.href} target="_blank" rel="noopener noreferrer" className="text-[13px] text-muted-strong transition-colors hover:text-foreground">
                        {link.label}
                      </a>
                    ) : (
                      <Link href={link.href} className="text-[13px] text-muted-strong transition-colors hover:text-foreground">
                        {link.label}
                      </Link>
                    )}
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </div>

        <p className="max-w-4xl border-t border-line py-6 text-[11.5px] leading-relaxed text-muted">
          <span className="text-muted-strong">Risk disclosure.</span> Fractional participation in real-world assets involves risk.
          Asset values can decrease. Liquidity and exit timing are not guaranteed. Oasis does not guarantee resale value,
          returns or profit, and nothing on Oasis is investment advice. Read the{" "}
          <Link href="/risk" className="underline underline-offset-2 hover:text-foreground">
            risk disclosures
          </Link>{" "}
          before participating.
        </p>
      </div>

      <div aria-hidden className="relative select-none px-4 text-center font-display text-[30vw] leading-[0.72] tracking-[-0.04em] text-white/[0.035] sm:text-[24vw]">
        oasis
      </div>
      <div className="relative border-t border-line bg-background/80 backdrop-blur">
        <div className="container-oasis terminal flex flex-col gap-2 py-4 text-muted sm:flex-row sm:items-center sm:justify-between">
          <span>© {new Date().getFullYear()} OASIS</span>
          <span className="flex items-center gap-2 text-elysium">
            {ELYSIUM_LOGO ? <ElysiumMark size={13} /> : <span className="size-1.5 rounded-full bg-elysium" aria-hidden />} BUILT ON ELYSIUM · CHAIN {ELYSIUM_CHAIN_ID} · HYPE
          </span>
        </div>
      </div>
    </footer>
  );
}
