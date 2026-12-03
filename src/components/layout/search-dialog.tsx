"use client";

import { useRouter } from "next/navigation";
import { useEffect, useMemo, useState } from "react";
import { usePublicPools } from "@/components/market/data";
import { AssetImage, categoryLabel } from "@/components/pools/pool-visuals";
import { Dialog } from "@/components/ui/dialog";
import { ArrowRight, SearchIcon } from "@/components/ui/icons";
import { cn } from "@/lib/cn";

const PAGES = [
  { label: "Oasis Market", href: "/pools", hint: "All pools" },
  { label: "Drops", href: "/drops", hint: "Catalog" },
  { label: "Portfolio", href: "/portfolio", hint: "Your positions" },
  { label: "Quantum Shield", href: "/quantum", hint: "Post-quantum protection" },
  { label: "Docs", href: "/docs", hint: "How it works" },
  { label: "Risk", href: "/risk", hint: "Disclosures" },
];

/** ⌘K / Ctrl+K search across pools and key pages. */
export function SearchDialog({ open, onClose }: { open: boolean; onClose: () => void }) {
  const router = useRouter();
  const { data: pools = [] } = usePublicPools();
  const [query, setQuery] = useState("");
  const [active, setActive] = useState(0);

  const results = useMemo(() => {
    const q = query.trim().toLowerCase();
    const poolHits = pools
      .filter((p) => !q || `${p.asset.name} ${p.asset.brand} ${p.asset.category}`.toLowerCase().includes(q))
      .map((p) => ({ key: p.id, href: `/drops/${p.slug}`, label: p.asset.name, hint: `${p.asset.brand} · ${categoryLabel(p.asset.category)}`, pool: p }));
    const pageHits = PAGES.filter((p) => !q || p.label.toLowerCase().includes(q)).map((p) => ({ key: p.href, ...p, pool: undefined }));
    return [...poolHits, ...pageHits];
  }, [pools, query]);

  function go(href: string) {
    onClose();
    setQuery("");
    router.push(href);
  }

  return (
    <Dialog open={open} onClose={onClose} title="Search Oasis" variant="sheet" className="sm:max-w-xl">
      <label className="relative block">
        <span className="sr-only">Search pools and pages</span>
        <SearchIcon size={16} className="pointer-events-none absolute top-1/2 left-4 -translate-y-1/2 text-muted" />
        <input
          data-autofocus
          value={query}
          onChange={(e) => {
            setQuery(e.target.value);
            setActive(0);
          }}
          onKeyDown={(e) => {
            if (e.key === "ArrowDown") {
              e.preventDefault();
              setActive((a) => Math.min(a + 1, results.length - 1));
            } else if (e.key === "ArrowUp") {
              e.preventDefault();
              setActive((a) => Math.max(a - 1, 0));
            } else if (e.key === "Enter" && results[active]) {
              go(results[active].href);
            }
          }}
          placeholder="Rolex, sneakers, portfolio…"
          className="h-12 w-full rounded-xl border border-line bg-black/30 pr-4 pl-11 text-[15px] placeholder:text-muted focus:border-line-hover focus:outline-none"
          role="combobox"
          aria-expanded="true"
          aria-controls="search-results"
          aria-activedescendant={results[active] ? `search-${results[active].key}` : undefined}
        />
      </label>
      <ul id="search-results" role="listbox" className="mt-3 max-h-[52dvh] space-y-0.5 overflow-y-auto">
        {results.length === 0 && <li className="px-3 py-6 text-center text-[13px] text-muted">No matches.</li>}
        {results.map((r, i) => (
          <li key={r.key} id={`search-${r.key}`} role="option" aria-selected={i === active}>
            <button
              type="button"
              onMouseEnter={() => setActive(i)}
              onClick={() => go(r.href)}
              className={cn("flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-left", i === active ? "bg-white/[0.06]" : "hover:bg-white/[0.04]")}
            >
              {r.pool ? (
                <AssetImage media={r.pool.asset.media[0]} locked={r.pool.locked} compactVeil sizes="40px" className="size-10 shrink-0 rounded-lg" />
              ) : (
                <span className="grid size-10 shrink-0 place-items-center rounded-lg border border-line text-muted">
                  <ArrowRight size={14} />
                </span>
              )}
              <span className="min-w-0 flex-1">
                <span className={cn("block truncate text-[14px]", r.pool && "font-display text-[17px]")}>{r.label}</span>
                <span className="block truncate text-[11.5px] text-muted">{r.hint}</span>
              </span>
            </button>
          </li>
        ))}
      </ul>
    </Dialog>
  );
}

export function useSearchShortcut(open: () => void) {
  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        open();
      }
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open]);
}
