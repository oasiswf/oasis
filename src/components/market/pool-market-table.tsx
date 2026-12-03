"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useMemo, useState } from "react";
import { AssetImage, StatusBadge, categoryLabel } from "@/components/pools/pool-visuals";
import { usePoolsOnchain } from "@/components/pools/use-pool-onchain";
import { Dialog } from "@/components/ui/dialog";
import { ArrowRight, FilterIcon, SearchIcon } from "@/components/ui/icons";
import { cn } from "@/lib/cn";
import { poolFigures } from "@/lib/pools/figures";
import { progressBps } from "@/lib/pools/math";
import { derivePoolStatus, STATUS_FILTERS, type StatusFilter } from "@/lib/pools/status";
import { CATEGORIES, type Category, type PublicPool } from "@/lib/pools/types";
import { PoolProgress } from "./primitives";
import { ElysiumMark } from "@/components/brand/elysium-mark";

type Sort = "featured" | "newest" | "progress" | "target";
const SORTS: { value: Sort; label: string }[] = [
  { value: "featured", label: "Featured" },
  { value: "newest", label: "Newest" },
  { value: "progress", label: "Progress" },
  { value: "target", label: "Pool target" },
];
const STATUS_LABELS: Record<StatusFilter, string> = {
  all: "All",
  live: "Live",
  upcoming: "Upcoming",
  locked: "Locked",
  funded: "Funded",
  closed: "Closed",
};
const SINGULAR: Record<Category, string> = { watches: "Watch", sneakers: "Sneaker", bags: "Bag", collectibles: "Collectible" };

/** The Oasis Market: every pool as a row of real market data. */
export function PoolMarketTable({ pools, limit, showFilters = true }: { pools: PublicPool[]; limit?: number; showFilters?: boolean }) {
  const router = useRouter();
  const chain = usePoolsOnchain(pools);
  const [category, setCategory] = useState<"all" | Category>("all");
  const [status, setStatus] = useState<StatusFilter>("all");
  const [query, setQuery] = useState("");
  const [sort, setSort] = useState<Sort>("featured");
  const [sheet, setSheet] = useState(false);

  const rows = useMemo(() => {
    const q = query.trim().toLowerCase();
    const allowed = STATUS_FILTERS[status] as readonly string[] | null;
    const enriched = pools.map((pool) => {
      const snapshot = chain.byPoolId.get(pool.id)?.snapshot;
      const derived = derivePoolStatus(pool, snapshot, { loading: chain.isLoading && Boolean(pool.contractAddress) && !snapshot });
      return { pool, snapshot, derived, f: poolFigures(pool, snapshot) };
    });
    const filtered = enriched.filter(({ pool, derived }) => {
      if (category !== "all" && pool.asset.category !== category) return false;
      if (allowed && !allowed.includes(derived.status)) return false;
      if (q && !`${pool.asset.name} ${pool.asset.brand} ${pool.asset.category}`.toLowerCase().includes(q)) return false;
      return true;
    });
    filtered.sort((a, b) => {
      switch (sort) {
        case "newest":
          return b.pool.createdAt.localeCompare(a.pool.createdAt);
        case "progress":
          return (b.snapshot ? progressBps(b.snapshot.totalContributed, b.snapshot.poolTarget) : -1) - (a.snapshot ? progressBps(a.snapshot.totalContributed, a.snapshot.poolTarget) : -1);
        case "target": {
          const ta = a.snapshot?.poolTarget ?? -1n;
          const tb = b.snapshot?.poolTarget ?? -1n;
          return tb > ta ? 1 : tb < ta ? -1 : 0;
        }
        default:
          return Number(b.pool.featured) - Number(a.pool.featured) || a.pool.sortOrder - b.pool.sortOrder;
      }
    });
    return limit ? filtered.slice(0, limit) : filtered;
  }, [pools, chain.byPoolId, chain.isLoading, category, status, query, sort, limit]);

  const filters = (
    <div className="space-y-5">
      <fieldset>
        <legend className="eyebrow mb-2.5">Status</legend>
        <div className="flex flex-wrap gap-1.5">
          {(Object.keys(STATUS_LABELS) as StatusFilter[]).map((s) => (
            <Pill key={s} active={status === s} onClick={() => setStatus(s)}>
              {STATUS_LABELS[s]}
            </Pill>
          ))}
        </div>
      </fieldset>
      <fieldset className="md:hidden">
        <legend className="eyebrow mb-2.5">Category</legend>
        <div className="flex flex-wrap gap-1.5">
          {(["all", ...CATEGORIES] as const).map((c) => (
            <Pill key={c} active={category === c} onClick={() => setCategory(c)}>
              {c === "all" ? "All" : categoryLabel(c)}
            </Pill>
          ))}
        </div>
      </fieldset>
    </div>
  );

  return (
    <div>
      {showFilters && (
        <div className="mb-4 flex flex-col gap-3">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div role="tablist" aria-label="Category" className="no-scrollbar -mx-1 hidden overflow-x-auto px-1 md:flex">
              {(["all", ...CATEGORIES] as const).map((c) => (
                <button
                  key={c}
                  role="tab"
                  type="button"
                  aria-selected={category === c}
                  onClick={() => setCategory(c)}
                  className={cn(
                    "relative h-9 px-3 text-[13px] whitespace-nowrap transition-colors",
                    category === c ? "text-foreground" : "text-muted hover:text-foreground",
                  )}
                >
                  {c === "all" ? "All" : categoryLabel(c)}
                  {category === c && <span aria-hidden className="absolute inset-x-3 bottom-0 h-px bg-elysium" />}
                </button>
              ))}
            </div>
            <div className="flex w-full items-center gap-2 md:w-auto">
              <label className="relative flex-1 md:w-60 md:flex-none">
                <span className="sr-only">Search market</span>
                <SearchIcon size={13} className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-muted" />
                <input
                  type="search"
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  placeholder="Search market"
                  className="h-9 w-full rounded-full border border-line bg-black/20 pr-3 pl-8 text-[12.5px] placeholder:text-muted focus:border-line-hover focus:outline-none"
                />
              </label>
              <label className="relative">
                <span className="sr-only">Sort</span>
                <select
                  value={sort}
                  onChange={(e) => setSort(e.target.value as Sort)}
                  className="h-9 appearance-none rounded-full border border-line bg-black/20 pr-8 pl-3 text-[12.5px] text-foreground-soft focus:outline-none"
                >
                  {SORTS.map((s) => (
                    <option key={s.value} value={s.value}>
                      {s.label}
                    </option>
                  ))}
                </select>
                <span aria-hidden className="pointer-events-none absolute top-1/2 right-3 -translate-y-1/2 text-[10px] text-muted">
                  ▾
                </span>
              </label>
              <button
                type="button"
                onClick={() => setSheet(true)}
                className="inline-flex h-9 items-center gap-1.5 rounded-full border border-line px-3 text-[12.5px] text-foreground-soft md:hidden"
                aria-haspopup="dialog"
              >
                <FilterIcon size={13} /> Filters
              </button>
            </div>
          </div>
          <div className="hidden md:block">
            <div className="flex flex-wrap gap-1.5" role="group" aria-label="Status">
              {(Object.keys(STATUS_LABELS) as StatusFilter[]).map((s) => (
                <Pill key={s} active={status === s} onClick={() => setStatus(s)}>
                  {STATUS_LABELS[s]}
                </Pill>
              ))}
            </div>
          </div>
        </div>
      )}

      <Dialog open={sheet} onClose={() => setSheet(false)} title="Filter market" variant="sheet">
        {filters}
        <button type="button" onClick={() => setSheet(false)} className="mt-6 h-11 w-full rounded-full bg-ink text-[14px] font-medium text-on-ink">
          Show {rows.length} {rows.length === 1 ? "pool" : "pools"}
        </button>
      </Dialog>

      {/* Desktop table */}
      <div className="hidden overflow-hidden rounded-[var(--radius-lg)] border border-line md:block">
        <table className="w-full text-left" data-testid="market-table">
          <thead>
            <tr className="terminal border-b border-line bg-white/[0.015] text-muted">
              <th className="w-10 py-3 pl-4 font-normal">#</th>
              <th className="py-3 font-normal">ASSET</th>
              <th className="py-3 font-normal">CATEGORY</th>
              <th className="py-3 font-normal">STATUS</th>
              <th className="py-3 text-right font-normal">POOL TARGET</th>
              <th className="w-[150px] py-3 pl-6 font-normal">COMMITTED</th>
              <th className="py-3 pr-4 text-right font-normal">MINIMUM</th>
              <th className="py-3 pr-4 text-right font-normal whitespace-nowrap">PARTICIPANTS</th>
              <th className="hidden py-3 pr-4 text-right font-normal 2xl:table-cell">CHAIN</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-line">
            {rows.map(({ pool, derived, f }, i) => {
              const loading = derived.source === "loading";
              return (
                <tr
                  key={pool.id}
                  onClick={() => router.push(`/drops/${pool.slug}`)}
                  className="group cursor-pointer transition-colors duration-[var(--dur-fast)] hover:bg-white/[0.025]"
                >
                  <td className="terminal py-3.5 pl-4 text-muted">{String(i + 1).padStart(2, "0")}</td>
                  <td className="py-3.5">
                    <div className="flex items-center gap-3">
                      <AssetImage media={pool.asset.media[0]} locked={pool.locked} compactVeil sizes="44px" className="size-11 shrink-0 rounded-lg border border-line" imageClassName="group-hover:scale-[1.04]" />
                      <div className="min-w-0">
                        <Link href={`/drops/${pool.slug}`} onClick={(e) => e.stopPropagation()} className="block truncate font-display text-[18px] leading-tight text-foreground">
                          {pool.asset.name}
                        </Link>
                        <div className="truncate text-[11.5px] text-muted">{pool.asset.brand}</div>
                      </div>
                    </div>
                  </td>
                  <td className="py-3.5 text-[12.5px] text-muted-strong">{SINGULAR[pool.asset.category]}</td>
                  <td className="py-3.5">
                    <StatusBadge derived={derived} className="group-hover:shadow-[0_0_12px_-2px_var(--accent-glow)]" />
                  </td>
                  <td className="tabular py-3.5 text-right text-[13px] whitespace-nowrap">{loading ? <Cell /> : f.target}</td>
                  <td className="py-3.5 pl-6">
                    {pool.locked ? (
                      <span className="terminal text-muted">LOCKED</span>
                    ) : loading ? (
                      <Cell />
                    ) : (
                      <div className="flex items-center gap-2.5">
                        <PoolProgress bps={f.bps} label={`${pool.asset.name} committed`} size="xs" live={derived.status === "LIVE"} className="w-14" />
                        <span className="tabular text-[12.5px] text-foreground-soft">{f.committedPercent}</span>
                      </div>
                    )}
                  </td>
                  <td className="tabular py-3.5 pr-4 text-right text-[13px] whitespace-nowrap text-muted-strong">{loading ? <Cell /> : f.minimum}</td>
                  <td className="tabular py-3.5 pr-4 text-right text-[13px] text-muted-strong">
                    <span className="inline-flex items-center gap-2">
                      {loading ? <Cell /> : f.participants}
                      <ArrowRight size={12} className="-translate-x-1 text-elysium opacity-0 transition-all duration-[var(--dur)] group-hover:translate-x-0 group-hover:opacity-100 2xl:hidden" />
                    </span>
                  </td>
                  <td className="hidden py-3.5 pr-4 text-right 2xl:table-cell">
                    <span className="inline-flex items-center gap-2 text-[12px] text-muted-strong">
                      <ElysiumMark size={12} />
                      Elysium
                      <ArrowRight size={12} className="-translate-x-1 text-elysium opacity-0 transition-all duration-[var(--dur)] group-hover:translate-x-0 group-hover:opacity-100" />
                    </span>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
        {rows.length === 0 && <EmptyMarket onReset={() => { setCategory("all"); setStatus("all"); setQuery(""); }} />}
      </div>

      {/* Mobile cards */}
      <ul className="space-y-2 md:hidden" data-testid="market-cards">
        {rows.map(({ pool, derived, f }) => (
          <li key={pool.id}>
            <Link href={`/drops/${pool.slug}`} className="interactive-border flex gap-3 rounded-[var(--radius)] border border-line bg-surface-2 p-3">
              <AssetImage media={pool.asset.media[0]} locked={pool.locked} compactVeil sizes="72px" className="size-[72px] shrink-0 rounded-lg" />
              <div className="min-w-0 flex-1">
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <div className="truncate font-display text-[19px] leading-tight">{pool.asset.name}</div>
                    <div className="truncate text-[11px] text-muted">
                      {pool.asset.brand} · {SINGULAR[pool.asset.category]}
                    </div>
                  </div>
                  <StatusBadge derived={derived} />
                </div>
                {pool.locked ? (
                  <div className="terminal mt-3 text-muted">TERMS REVEAL AT LAUNCH</div>
                ) : (
                  <div className="mt-2.5">
                    <PoolProgress bps={f.bps} label={`${pool.asset.name} committed`} size="xs" live={derived.status === "LIVE"} />
                    <div className="terminal mt-1.5 flex justify-between text-muted-strong">
                      <span>{f.committedPercent}</span>
                      <span>TARGET {f.target}</span>
                    </div>
                  </div>
                )}
              </div>
            </Link>
          </li>
        ))}
        {rows.length === 0 && (
          <li>
            <EmptyMarket onReset={() => { setCategory("all"); setStatus("all"); setQuery(""); }} />
          </li>
        )}
      </ul>
      {chain.isError && <p className="mt-3 text-[12px] text-muted">Live contract data is temporarily unavailable. Figures show “—” until Elysium responds.</p>}
    </div>
  );
}

function Cell() {
  return <span className="skeleton inline-block h-3 w-14 align-middle" />;
}

function Pill({ active, onClick, children }: { active: boolean; onClick: () => void; children: React.ReactNode }) {
  return (
    <button
      type="button"
      aria-pressed={active}
      onClick={onClick}
      className={cn(
        "h-7 rounded-full border px-3 text-[12px] transition-colors",
        active ? "border-elysium/40 bg-elysium/[0.08] text-elysium" : "border-line text-muted-strong hover:border-line-strong hover:text-foreground",
      )}
    >
      {children}
    </button>
  );
}

function EmptyMarket({ onReset }: { onReset: () => void }) {
  return (
    <div className="px-6 py-14 text-center">
      <p className="font-display text-[24px]">Nothing on the market matches.</p>
      <button type="button" onClick={onReset} className="mt-4 h-9 rounded-full border border-line-strong px-4 text-[12.5px]">
        Clear filters
      </button>
    </div>
  );
}
