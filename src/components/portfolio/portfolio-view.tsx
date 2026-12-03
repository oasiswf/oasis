"use client";

import { useQuery } from "@tanstack/react-query";
import Link from "next/link";
import { useSyncExternalStore, type ReactNode } from "react";
import { useAccount, useReadContracts } from "wagmi";
import { Metric } from "@/components/market/primitives";
import { AssetImage, StatusBadge } from "@/components/pools/pool-visuals";
import { usePoolsOnchain } from "@/components/pools/use-pool-onchain";
import { ShieldPanel } from "@/components/quantum/shield-panel";
import { useShieldStates } from "@/components/quantum/use-shield";
import { ButtonLink } from "@/components/ui/button";
import { ArrowRight, ExternalIcon, ShieldIcon } from "@/components/ui/icons";
import { Notice, Skeleton } from "@/components/ui/primitives";
import { useElysiumNetwork, useHypeBalance, useWalletSession, useWatchlist } from "@/components/wallet/hooks";
import { useConnectModal } from "@/components/wallet/wallet-modal";
import { elysium, explorer } from "@/lib/chains/elysium";
import { erc20Abi } from "@/lib/contracts";
import { publicEnv } from "@/lib/env";
import { formatDateTime, formatTokenAmount, shortenAddress } from "@/lib/formatters";
import { ownershipPercent } from "@/lib/pools/math";
import { derivePoolStatus } from "@/lib/pools/status";
import type { ActivityItem, PublicPool } from "@/lib/pools/types";

const useMounted = () =>
  useSyncExternalStore(
    () => () => {},
    () => true,
    () => false,
  );

export function PortfolioView({ pools }: { pools: PublicPool[] }) {
  const mounted = useMounted();
  const { address, isConnected } = useAccount();
  const { openConnect } = useConnectModal();

  if (!mounted) {
    return (
      <div className="container-oasis pt-16">
        <Skeleton className="h-16 w-72" />
        <div className="mt-12 grid grid-cols-2 gap-6 md:grid-cols-4">
          {Array.from({ length: 4 }).map((_, i) => (
            <Skeleton key={i} className="h-20" />
          ))}
        </div>
      </div>
    );
  }

  if (!isConnected || !address) {
    return (
      <div className="relative isolate overflow-hidden">
        <div aria-hidden className="atmosphere-vault absolute inset-0 -z-10" />
        <div className="container-oasis flex min-h-[60vh] flex-col items-start justify-center py-24">
          <div className="eyebrow">Portfolio</div>
          <h1 className="mt-4 font-display text-[56px] leading-[0.95] sm:text-[80px]">
            Your <em className="text-muted-strong">Oasis.</em>
          </h1>
          <h2 className="mt-6 font-display text-[26px] text-foreground-soft">Connect to view your portfolio</h2>
          <p className="mt-2 max-w-md text-[14px] text-muted-strong">Positions are read directly from Oasis pool contracts on Elysium. No account, no email.</p>
          <button type="button" onClick={openConnect} className="mt-8 inline-flex h-12 items-center rounded-full bg-ink px-6 text-[14px] font-medium text-on-ink">
            Connect Wallet
          </button>
        </div>
      </div>
    );
  }

  return <ConnectedPortfolio address={address} pools={pools} />;
}

function ConnectedPortfolio({ address, pools }: { address: `0x${string}`; pools: PublicPool[] }) {
  const balance = useHypeBalance(address);
  const { isWrongNetwork, switchToElysium, isSwitching } = useElysiumNetwork();
  const chain = usePoolsOnchain(pools, address);
  const shields = useShieldStates(pools, address);
  const watchlist = useWatchlist();
  const { signedIn, signIn, isSigningIn, sessionsEnabled } = useWalletSession();

  const activity = useQuery({
    queryKey: ["activity", address],
    queryFn: async (): Promise<ActivityItem[]> => {
      const res = await fetch(`/api/portfolio/activity?wallet=${address}`, { cache: "no-store" });
      if (!res.ok) throw new Error("Activity unavailable");
      return ((await res.json()) as { items: ActivityItem[] }).items;
    },
    refetchInterval: 30_000,
  });

  const positions = pools
    .map((pool) => {
      const entry = chain.byPoolId.get(pool.id);
      const snapshot = entry?.snapshot;
      return { pool, contribution: entry?.userContribution ?? 0n, snapshot, derived: derivePoolStatus(pool, snapshot) };
    })
    .filter((p) => p.contribution > 0n);
  const active = positions.filter((p) => p.derived.status !== "EXITED");
  const completed = positions.filter((p) => p.derived.status === "EXITED");
  const totalContributed = positions.filter((p) => p.pool.contributionAsset.type === "native").reduce((s, p) => s + p.contribution, 0n);
  const watched = pools.filter((p) => watchlist.poolIds.has(p.id));
  const shieldByPool = new Map(shields.states.map((s) => [s.pool.id, s.shielded]));
  const txByPool = new Map<string, string>();
  for (const a of activity.data ?? []) {
    if ((a.eventType === "contribution" || (a.eventType === "position_migrated" && a.direction === "in")) && a.txHash && !txByPool.has(a.poolId)) {
      txByPool.set(a.poolId, a.txHash);
    }
  }

  return (
    <div className="container-oasis pt-14 sm:pt-20">
      <div className="flex flex-col justify-between gap-6 border-b border-line pb-10 md:flex-row md:items-end">
        <div>
          <div className="eyebrow">Portfolio</div>
          <h1 className="mt-4 font-display text-[56px] leading-[0.95] sm:text-[80px]">
            Your <em className="text-muted-strong">Oasis.</em>
          </h1>
        </div>
        <div className="terminal flex flex-wrap items-center gap-x-6 gap-y-2 text-muted">
          <a href={explorer.address(address)} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1.5 text-foreground-soft hover:text-elysium" title={address}>
            {shortenAddress(address, 6)} <ExternalIcon size={11} />
          </a>
          <span className="flex items-center gap-1.5">
            <span className={isWrongNetwork ? "size-1.5 rounded-full bg-luxury" : "size-1.5 rounded-full bg-elysium"} aria-hidden />
            {isWrongNetwork ? "WRONG NETWORK" : "ELYSIUM · 99901"}
          </span>
          <span>{balance.isLoading ? "…" : balance.isError ? "—" : `${formatTokenAmount(balance.data?.value ?? 0n, 18)} HYPE`}</span>
        </div>
      </div>

      {isWrongNetwork && (
        <Notice tone="warn" className="mt-6 flex flex-wrap items-center justify-between gap-3">
          <span>Your wallet is on another network. Switch to Elysium to see live balances and act on positions.</span>
          <button type="button" onClick={() => void switchToElysium()} disabled={isSwitching} className="h-9 rounded-full bg-ink px-4 text-[13px] font-medium text-on-ink">
            {isSwitching ? "Switching…" : "Switch to Elysium"}
          </button>
        </Notice>
      )}

      <dl className="mt-10 grid grid-cols-2 gap-y-8 border-b border-line pb-10 md:grid-cols-4 md:divide-x md:divide-line">
        <Metric
          label="Total contributed"
          value={chain.isLoading ? <Skeleton className="h-8 w-24" /> : <span data-testid="total-contributed">{`${formatTokenAmount(totalContributed, 18)} HYPE`}</span>}
          className="md:pr-6"
        />
        <Metric label="Active positions" value={chain.isLoading ? "—" : String(active.length).padStart(2, "0")} className="md:px-6" />
        <Metric label="Watchlist" value={watchlist.status === "ok" ? String(watched.length).padStart(2, "0") : "—"} className="md:px-6" />
        <Metric label="Completed pools" value={chain.isLoading ? "—" : String(completed.length).padStart(2, "0")} className="md:pl-6" />
      </dl>
      {chain.isError && <Notice tone="warn" className="mt-4">Elysium RPC is temporarily unavailable. Positions appear once the network responds.</Notice>}

      <Section title="Positions" id="positions-h">
        {chain.isLoading ? (
          <Skeleton className="h-28 w-full rounded-[var(--radius-lg)]" />
        ) : active.length === 0 ? (
          <div className="relative isolate overflow-hidden rounded-[var(--radius-lg)] border border-line px-6 py-16 text-center">
            <div aria-hidden className="atmosphere-gallery absolute inset-0 -z-10" />
            <p className="font-display text-[34px] leading-tight">Your collection starts with your first pool.</p>
            <p className="mt-2 text-[13.5px] text-muted">Contributions from this wallet appear here, read straight from the pool contract.</p>
            <ButtonLink href="/pools" className="mt-7">
              Explore Oasis <ArrowRight size={14} />
            </ButtonLink>
          </div>
        ) : (
          <div className="overflow-hidden rounded-[var(--radius-lg)] border border-line">
            <div className="terminal hidden grid-cols-[2fr_1fr_1fr_1fr_1fr_1fr] gap-4 border-b border-line bg-white/[0.015] px-5 py-3 text-muted md:grid">
              <span>ASSET</span>
              <span>POSITION</span>
              <span className="text-right">CONTRIBUTION</span>
              <span>POOL STATUS</span>
              <span className="text-right">OWNERSHIP</span>
              <span className="text-right">ACTIVITY</span>
            </div>
            <ul className="divide-y divide-line">
              {active.map(({ pool, contribution, snapshot, derived }) => {
                const finalized = snapshot?.state === "Finalized";
                const denominator = finalized ? snapshot?.finalizedTotal ?? 0n : snapshot?.totalContributed ?? 0n;
                const tx = txByPool.get(pool.id);
                const shielded = shieldByPool.get(pool.id);
                return (
                  <li key={pool.id} data-testid="position-row" className="grid grid-cols-2 items-center gap-4 px-5 py-4 transition-colors hover:bg-white/[0.02] md:grid-cols-[2fr_1fr_1fr_1fr_1fr_1fr]">
                    <Link href={`/drops/${pool.slug}`} className="col-span-2 flex items-center gap-3 md:col-span-1">
                      <AssetImage media={pool.asset.media[0]} sizes="56px" className="size-14 shrink-0 rounded-lg border border-line" />
                      <span className="min-w-0">
                        <span className="block truncate font-display text-[20px] leading-tight">{pool.asset.name}</span>
                        <span className="block truncate text-[11.5px] text-muted">{pool.asset.brand}</span>
                      </span>
                    </Link>
                    <span className="terminal flex items-center gap-1.5 text-muted-strong">
                      {shielded ? (
                        <>
                          <ShieldIcon size={12} className="text-elysium" /> SHIELDED
                        </>
                      ) : (
                        "STANDARD"
                      )}
                    </span>
                    <span className="tabular text-right text-[14px]">
                      {formatTokenAmount(contribution, pool.contributionAsset.decimals)} {pool.contributionAsset.symbol}
                    </span>
                    <span>
                      <StatusBadge derived={derived} />
                    </span>
                    <span className="text-right">
                      <span className="tabular block text-[14px]">{ownershipPercent(contribution, denominator)}%</span>
                      <span className="terminal text-muted">{finalized ? "POOL SHARE" : "ESTIMATED"}</span>
                    </span>
                    <span className="text-right">
                      {tx ? (
                        <a href={explorer.tx(tx)} target="_blank" rel="noopener noreferrer" className="terminal inline-flex items-center gap-1 text-muted-strong hover:text-elysium">
                          {shortenAddress(tx, 4)} <ExternalIcon size={10} />
                        </a>
                      ) : (
                        <span className="terminal text-muted">{activity.isLoading ? "…" : "—"}</span>
                      )}
                    </span>
                  </li>
                );
              })}
            </ul>
          </div>
        )}
      </Section>

      <Section title="Watchlist" id="watch-h">
        {watchlist.status === "unavailable" ? (
          <p className="text-[13.5px] text-muted">Watchlists are not enabled on this deployment.</p>
        ) : watchlist.status === "auth_required" && !signedIn ? (
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-[var(--radius-lg)] border border-line p-5">
            <p className="text-[13.5px] text-muted-strong">Sign a one-time message (no gas) to load your private watchlist.</p>
            <button
              type="button"
              disabled={isSigningIn || !sessionsEnabled}
              onClick={() => void signIn().catch(() => undefined)}
              className="h-10 rounded-full bg-ink px-4 text-[13px] font-medium text-on-ink disabled:opacity-60"
            >
              {isSigningIn ? "Check your wallet…" : "Sign in with wallet"}
            </button>
          </div>
        ) : watchlist.isLoading ? (
          <Skeleton className="h-20 w-full" />
        ) : watched.length === 0 ? (
          <p className="text-[13.5px] text-muted">Nothing saved yet. Use “Add to Watchlist” on any pool.</p>
        ) : (
          <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4" data-testid="watchlist">
            {watched.map((pool) => (
              <li key={pool.id}>
                <Link href={`/drops/${pool.slug}`} className="interactive-border flex items-center gap-3 rounded-[var(--radius)] border border-line p-3">
                  <AssetImage media={pool.asset.media[0]} locked={pool.locked} compactVeil sizes="56px" className="size-14 shrink-0 rounded-lg" />
                  <div className="min-w-0">
                    <div className="truncate font-display text-[18px]">{pool.asset.name}</div>
                    <div className="mt-1">
                      <StatusBadge derived={derivePoolStatus(pool, chain.byPoolId.get(pool.id)?.snapshot)} />
                    </div>
                  </div>
                </Link>
              </li>
            ))}
          </ul>
        )}
      </Section>

      {completed.length > 0 && (
        <Section title="Completed pools" id="completed-h">
          <ul className="divide-y divide-line border-y border-line">
            {completed.map(({ pool, contribution }) => (
              <li key={pool.id} className="flex items-center justify-between py-3 text-[14px]">
                <Link href={`/drops/${pool.slug}`} className="font-display text-[18px] hover:text-elysium">
                  {pool.asset.name}
                </Link>
                <span className="tabular">{formatTokenAmount(contribution, 18)} HYPE</span>
              </li>
            ))}
          </ul>
        </Section>
      )}

      <div className="mt-16">
        <ShieldPanel pools={pools} address={address} />
      </div>

      {publicEnv.oasisTokenAddress && <OasisTokenPanel address={address} token={publicEnv.oasisTokenAddress} />}

      <Section title="Activity" id="activity-h">
        {activity.isLoading ? (
          <Skeleton className="h-24 w-full" />
        ) : activity.isError ? (
          <p className="text-[13.5px] text-muted">Activity is temporarily unavailable.</p>
        ) : (activity.data ?? []).length === 0 ? (
          <p className="text-[13.5px] text-muted">No activity for this wallet yet.</p>
        ) : (
          <ul className="divide-y divide-line border-y border-line" data-testid="activity-list">
            {(activity.data ?? []).map((item) => {
              const pool = pools.find((p) => p.id === item.poolId);
              const outflow = item.eventType === "refund" || (item.eventType === "position_migrated" && item.direction === "out");
              return (
                <li key={item.id} className="flex flex-wrap items-center justify-between gap-3 py-3.5 text-[13.5px]">
                  <div>
                    <span>
                      {item.eventType === "position_migrated" ? (item.direction === "in" ? "Position received" : "Position moved out") : ACTIVITY_LABEL[item.eventType]}
                    </span>
                    <span className="text-muted"> · {pool?.asset.name ?? "Pool"}</span>
                    <div className="terminal text-muted">
                      {item.createdAt && !item.createdAt.startsWith("1970") ? formatDateTime(item.createdAt) : item.blockNumber ? `BLOCK ${item.blockNumber}` : ""}
                    </div>
                  </div>
                  <div className="flex items-center gap-4">
                    {item.amount && item.eventType !== "pool_finalized" && (
                      <span className="tabular">
                        {outflow ? "−" : ""}
                        {formatTokenAmount(BigInt(item.amount), 18)} HYPE
                      </span>
                    )}
                    {item.txHash && (
                      <a href={explorer.tx(item.txHash)} target="_blank" rel="noopener noreferrer" className="terminal inline-flex items-center gap-1 text-muted hover:text-foreground" aria-label="View transaction on Elysium Explorer">
                        {shortenAddress(item.txHash, 4)} <ExternalIcon size={10} />
                      </a>
                    )}
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </Section>
    </div>
  );
}

const ACTIVITY_LABEL: Record<ActivityItem["eventType"], string> = {
  contribution: "Contribution",
  refund: "Refund",
  pool_finalized: "Pool finalized",
  pool_cancelled: "Pool cancelled",
  settlement: "Settlement",
  watchlist_add: "Added to watchlist",
  watchlist_remove: "Removed from watchlist",
  position_migrated: "Position moved",
  quantum_shield_enabled: "Quantum Shield enabled",
};

function Section({ title, id, children }: { title: string; id: string; children: ReactNode }) {
  return (
    <section aria-labelledby={id} className="mt-16">
      <h2 id={id} className="mb-5 font-display text-[30px]">
        {title}
      </h2>
      {children}
    </section>
  );
}

/** Shown only when NEXT_PUBLIC_OASIS_TOKEN_ADDRESS is configured. Utilities are listed as planned, not live. */
function OasisTokenPanel({ address, token }: { address: `0x${string}`; token: `0x${string}` }) {
  const reads = useReadContracts({
    contracts: [
      { address: token, abi: erc20Abi, functionName: "symbol", chainId: elysium.id },
      { address: token, abi: erc20Abi, functionName: "decimals", chainId: elysium.id },
      { address: token, abi: erc20Abi, functionName: "balanceOf", args: [address], chainId: elysium.id },
    ],
    allowFailure: true,
  });
  const [symbol, decimals, bal] = reads.data ?? [];
  return (
    <section aria-labelledby="token-h" className="panel mt-16 p-6">
      <h2 id="token-h" className="eyebrow">
        {symbol?.status === "success" ? String(symbol.result) : "$OASIS"} balance
      </h2>
      <p className="tabular mt-3 font-display text-[36px]">
        {bal?.status === "success" && decimals?.status === "success" ? formatTokenAmount(bal.result as bigint, Number(decimals.result)) : reads.isLoading ? "…" : "—"}
      </p>
      <p className="mt-2 text-[12.5px] text-muted">
        Token utilities (priority access, collector tiers, fee reductions) are planned modules and are not live unless shown as active here. No yield or staking
        return is offered.
      </p>
    </section>
  );
}
