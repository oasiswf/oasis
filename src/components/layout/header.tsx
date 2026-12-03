"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useCallback, useEffect, useState, useSyncExternalStore } from "react";
import { useAccount } from "wagmi";
import { OasisLogo } from "@/components/brand/oasis-logo";
import { MarketTicker } from "@/components/market/market-ticker";
import { Dialog } from "@/components/ui/dialog";
import { MenuIcon, SearchIcon, XLogo } from "@/components/ui/icons";
import { useElysiumNetwork } from "@/components/wallet/hooks";
import { WalletButton } from "@/components/wallet/wallet-button";
import { cn } from "@/lib/cn";
import { publicEnv } from "@/lib/env";
import { SearchDialog, useSearchShortcut } from "./search-dialog";
import { ELYSIUM_LOGO, ElysiumMark } from "@/components/brand/elysium-mark";

const NAV = [
  { href: "/", label: "Explore" },
  { href: "/drops", label: "Drops" },
  { href: "/pools", label: "Pools" },
  { href: "/portfolio", label: "Portfolio" },
  { href: "/about", label: "About" },
];

function isActive(pathname: string, href: string) {
  return href === "/" ? pathname === "/" : pathname === href || pathname.startsWith(`${href}/`);
}

export function Header() {
  const pathname = usePathname();
  const [scrolled, setScrolled] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const openSearch = useCallback(() => setSearchOpen(true), []);
  useSearchShortcut(openSearch);

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 8);
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  return (
    <header className="sticky top-0 z-50">
      <a
        href="#main"
        className="sr-only focus:not-sr-only focus:absolute focus:top-10 focus:left-3 focus:z-50 focus:rounded-full focus:bg-ink focus:px-4 focus:py-2 focus:text-sm focus:text-on-ink"
      >
        Skip to content
      </a>
      <MarketTicker />
      <div
        className={cn(
          "border-b transition-[background-color,border-color] duration-[var(--dur)]",
          scrolled ? "border-line bg-background/85 backdrop-blur-xl" : "border-transparent bg-background/40 backdrop-blur-md",
        )}
      >
        <div className="container-oasis flex h-14 items-center justify-between gap-6">
          <div className="flex items-center gap-8">
            <Link href="/" aria-label="Oasis home" className="shrink-0 rounded-md">
              <OasisLogo />
            </Link>
            <nav aria-label="Primary" className="hidden lg:block">
              <ul className="flex items-center gap-0.5">
                {NAV.map((item) => {
                  const active = isActive(pathname, item.href);
                  return (
                    <li key={item.href}>
                      <Link
                        href={item.href}
                        aria-current={active ? "page" : undefined}
                        className={cn(
                          "relative inline-flex h-8 items-center px-3 text-[13px] transition-colors",
                          active ? "text-foreground" : "text-muted-strong hover:text-foreground",
                        )}
                      >
                        {item.label}
                        {active && <span aria-hidden className="absolute inset-x-3 -bottom-[13px] h-px bg-elysium" />}
                      </Link>
                    </li>
                  );
                })}
              </ul>
            </nav>
          </div>

          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={openSearch}
              aria-label="Search (⌘K)"
              className="hidden h-8 items-center gap-2 rounded-full border border-line px-3 text-[12px] text-muted transition-colors hover:border-line-strong hover:text-foreground md:inline-flex"
            >
              <SearchIcon size={13} />
              Search
              <kbd className="terminal rounded border border-line px-1 text-[10px] text-muted">⌘K</kbd>
            </button>
            <button
              type="button"
              onClick={openSearch}
              aria-label="Search"
              className="grid size-8 place-items-center rounded-full border border-line text-muted-strong md:hidden"
            >
              <SearchIcon size={14} />
            </button>
            {publicEnv.xUrl && (
              <a
                href={publicEnv.xUrl}
                target="_blank"
                rel="noopener noreferrer"
                aria-label="Oasis on X (opens in a new tab)"
                className="hidden size-8 place-items-center rounded-full border border-line text-muted-strong transition-colors hover:text-foreground sm:grid"
              >
                <XLogo size={12} />
              </a>
            )}
            <NetworkBadge />
            <div className="hidden sm:block">
              <WalletButton />
            </div>
            <button
              type="button"
              className="grid size-8 place-items-center rounded-full border border-line lg:hidden"
              aria-label="Open menu"
              aria-expanded={menuOpen}
              onClick={() => setMenuOpen(true)}
            >
              <MenuIcon size={16} />
            </button>
          </div>
        </div>
      </div>

      <SearchDialog open={searchOpen} onClose={() => setSearchOpen(false)} />

      <Dialog open={menuOpen} onClose={() => setMenuOpen(false)} title="Oasis" variant="sheet">
        <nav aria-label="Mobile">
          <ul className="divide-y divide-line border-y border-line">
            {[...NAV, { href: "/quantum", label: "Quantum Shield" }, { href: "/elysium", label: "Elysium" }, { href: "/docs", label: "Docs" }].map(
              (item) => (
                <li key={item.href}>
                  <Link
                    href={item.href}
                    onClick={() => setMenuOpen(false)}
                    aria-current={isActive(pathname, item.href) ? "page" : undefined}
                    className={cn(
                      "flex h-13 items-center justify-between font-display text-[24px]",
                      isActive(pathname, item.href) ? "text-foreground" : "text-muted-strong",
                    )}
                  >
                    {item.label}
                    {isActive(pathname, item.href) && <span className="size-1.5 rounded-full bg-elysium" aria-hidden />}
                  </Link>
                </li>
              ),
            )}
          </ul>
        </nav>
        <div className="mt-5 flex items-center gap-2 sm:hidden">
          <WalletButton fullWidth className="flex-1" />
          {publicEnv.xUrl && (
            <a
              href={publicEnv.xUrl}
              target="_blank"
              rel="noopener noreferrer"
              aria-label="Oasis on X (opens in a new tab)"
              className="grid size-9 shrink-0 place-items-center rounded-full border border-line"
            >
              <XLogo />
            </a>
          )}
        </div>
      </Dialog>
    </header>
  );
}

const useMounted = () =>
  useSyncExternalStore(
    () => () => {},
    () => true,
    () => false,
  );

/** Small, refined network indicator. Turns bronze and actionable on the wrong network. */
function NetworkBadge() {
  const mounted = useMounted();
  const { isConnected } = useAccount();
  const { isWrongNetwork, switchToElysium, isSwitching } = useElysiumNetwork();
  if (mounted && isConnected && isWrongNetwork) {
    return (
      <button
        type="button"
        onClick={() => void switchToElysium()}
        disabled={isSwitching}
        className="hidden h-8 items-center gap-1.5 rounded-full border border-luxury/45 px-3 text-[11px] tracking-[0.08em] text-luxury uppercase md:inline-flex"
      >
        <span className="size-1.5 rounded-full bg-luxury" aria-hidden />
        {isSwitching ? "Switching…" : "Switch to Elysium"}
      </button>
    );
  }
  return (
    <span
      title="Elysium · chain 99901"
      className="hidden h-8 items-center gap-1.5 rounded-full border border-line px-3 text-[11px] tracking-[0.1em] text-muted-strong uppercase md:inline-flex"
    >
      {ELYSIUM_LOGO ? <ElysiumMark size={13} /> : <span className="size-1.5 rounded-full bg-elysium" aria-hidden />}
      Elysium
    </span>
  );
}
