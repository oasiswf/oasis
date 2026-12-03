import "server-only";
import { getAddress, type Address } from "viem";
import { poolEventAbis } from "@/lib/contracts";
import { ELYSIUM_CHAIN_ID } from "@/lib/chains/elysium";
import { indexPools } from "@/lib/indexer/run";
import { toIndexedEvent, dedupeEvents, toActivities } from "@/lib/indexer/decode";
import type { ActivityItem, IndexedPoolEvent, PoolRecord } from "@/lib/pools/types";
import { serverEnv } from "@/lib/server/env";
import { getStore } from "@/lib/server/store";
import { getServerClient } from "@/lib/server/viem";

/**
 * Wallet activity: indexed onchain events (contributions, refunds, pool finalization /
 * cancellation for pools the wallet joined) plus wallet-signed watchlist actions.
 * Only real events are returned — never sample data.
 */
export async function getWalletActivity(wallet: Address): Promise<{ items: ActivityItem[]; source: string }> {
  const store = getStore();
  const pools = (await store.listPools()).filter((p) => p.contractAddress);
  const address = getAddress(wallet);

  if (store.writable) {
    // Best-effort incremental pass so fresh contributions appear without waiting for cron.
    try {
      await indexPools({
        store,
        client: getServerClient(),
        pools,
        blockRange: serverEnv.indexerBlockRange,
        confirmations: 0n,
        maxRangesPerPool: 4,
      });
    } catch (error) {
      console.warn("[oasis:activity] on-demand indexing skipped", error);
    }
    const own = await store.listActivity(address);
    const joinedPoolIds = new Set(
      own
        .filter((a) => a.eventType === "contribution" || (a.eventType === "position_migrated" && a.direction === "in"))
        .map((a) => a.poolId),
    );
    const poolLevel: ActivityItem[] = [];
    for (const pool of pools.filter((p) => joinedPoolIds.has(p.id))) {
      const events = await store.listEvents({ contract: pool.contractAddress });
      for (const e of events) {
        if (e.eventName === "PoolFinalized" || e.eventName === "PoolCancelled") {
          poolLevel.push(...asItems(e, pool, address));
        }
      }
    }
    return { items: sortActivity([...own, ...poolLevel]), source: store.kind };
  }

  // Read-only deployment (no database): scan logs live for this wallet.
  const items: ActivityItem[] = [];
  const client = getServerClient();
  const head = await client.getBlockNumber();
  for (const pool of pools) {
    if (!pool.contractAddress || !pool.deploymentBlock) continue;
    const events: IndexedPoolEvent[] = [];
    let from = BigInt(pool.deploymentBlock);
    let ranges = 0;
    while (from <= head && ranges < 20) {
      const to = from + serverEnv.indexerBlockRange - 1n < head ? from + serverEnv.indexerBlockRange - 1n : head;
      const logs = await client.getLogs({
        address: pool.contractAddress,
        events: poolEventAbis,
        fromBlock: from,
        toBlock: to,
      });
      for (const l of logs) {
        const e = toIndexedEvent(l as unknown as Parameters<typeof toIndexedEvent>[0], ELYSIUM_CHAIN_ID);
        if (!e) continue;
        const involved = !e.contributor || e.contributor === address || e.counterparty === address;
        if (involved) events.push(e);
      }
      from = to + 1n;
      ranges += 1;
    }
    const deduped = dedupeEvents(events);
    const joined = deduped.some(
      (e) => (e.eventName === "Contribution" && e.contributor === address) || e.counterparty === address,
    );
    if (joined) items.push(...deduped.flatMap((e) => asItems(e, pool, address)));
  }
  return { items: sortActivity(items), source: "live" };
}

/** Activity rows for `wallet` (pool-level events have no wallet and are always included). */
function asItems(e: IndexedPoolEvent, pool: PoolRecord, wallet: Address): ActivityItem[] {
  return toActivities(e, pool.id)
    .filter((a) => !a.walletAddress || a.walletAddress === wallet)
    .map(({ logIndex, createdAt, ...a }) => ({
      ...a,
      id: `${e.txHash}:${logIndex}:${a.direction ?? ""}`,
      createdAt: createdAt ?? new Date(0).toISOString(),
    }));
}

function sortActivity(items: ActivityItem[]): ActivityItem[] {
  const seen = new Set<string>();
  return items
    .filter((i) => {
      const key = i.txHash ? `${i.txHash}:${i.eventType}:${i.amount}:${i.blockNumber}:${i.direction ?? ""}` : i.id;
      if (seen.has(key)) return false;
      seen.add(key);
      return true;
    })
    .sort((a, b) => {
      const ba = a.blockNumber ? BigInt(a.blockNumber) : 0n;
      const bb = b.blockNumber ? BigInt(b.blockNumber) : 0n;
      if (ba !== bb) return bb > ba ? 1 : -1;
      return b.createdAt.localeCompare(a.createdAt);
    });
}

// ── Market-wide activity (public onchain events) ────────────────────────────

export interface MarketEvent {
  id: string;
  poolId: string;
  poolSlug: string;
  poolName: string;
  eventName: IndexedPoolEvent["eventName"];
  wallet?: Address;
  counterparty?: Address;
  amount?: string;
  txHash: string;
  blockNumber: string;
  timestamp?: string;
}

/** Scans a pool's logs live (bounded) — used when no database/indexer is available. */
async function scanPool(pool: PoolRecord, maxRanges: number): Promise<IndexedPoolEvent[]> {
  if (!pool.contractAddress || !pool.deploymentBlock) return [];
  const client = getServerClient();
  const head = await client.getBlockNumber();
  const events: IndexedPoolEvent[] = [];
  let from = BigInt(pool.deploymentBlock);
  let ranges = 0;
  while (from <= head && ranges < maxRanges) {
    const to = from + serverEnv.indexerBlockRange - 1n < head ? from + serverEnv.indexerBlockRange - 1n : head;
    const logs = await client.getLogs({ address: pool.contractAddress, events: poolEventAbis, fromBlock: from, toBlock: to });
    for (const l of logs) {
      const e = toIndexedEvent(l as unknown as Parameters<typeof toIndexedEvent>[0], ELYSIUM_CHAIN_ID);
      if (e) events.push(e);
    }
    from = to + 1n;
    ranges += 1;
  }
  return dedupeEvents(events);
}

/**
 * Recent onchain events across published pools (or one pool). Real events only:
 * contributions, refunds, finalizations, cancellations, position moves, shield registrations.
 */
export async function getRecentMarketEvents(opts: { limit: number; slug?: string }): Promise<MarketEvent[]> {
  const store = getStore();
  const pools = (await store.listPools()).filter((p) => p.contractAddress && (!opts.slug || p.slug === opts.slug));
  if (pools.length === 0) return [];

  let byPool: { pool: PoolRecord; events: IndexedPoolEvent[] }[];
  if (store.writable) {
    try {
      await indexPools({
        store,
        client: getServerClient(),
        pools,
        blockRange: serverEnv.indexerBlockRange,
        confirmations: 0n,
        maxRangesPerPool: 4,
      });
    } catch (error) {
      console.warn("[oasis:activity] on-demand indexing skipped", error);
    }
    byPool = await Promise.all(pools.map(async (pool) => ({ pool, events: await store.listEvents({ contract: pool.contractAddress }) })));
  } else {
    byPool = await Promise.all(pools.map(async (pool) => ({ pool, events: await scanPool(pool, 10) })));
  }

  const rows = byPool
    .flatMap(({ pool, events }) => events.map((e) => ({ pool, e })))
    .sort((a, b) => {
      const ba = BigInt(a.e.blockNumber);
      const bb = BigInt(b.e.blockNumber);
      if (ba !== bb) return bb > ba ? 1 : -1;
      return b.e.logIndex - a.e.logIndex;
    })
    .slice(0, opts.limit);

  // Fill missing timestamps (live scans) from block headers — bounded by `limit`.
  const missing = [...new Set(rows.filter((r) => !r.e.blockTimestamp).map((r) => r.e.blockNumber))];
  const times = new Map<string, string>();
  if (missing.length > 0) {
    const client = getServerClient();
    await Promise.all(
      missing.map(async (n) => {
        try {
          const block = await client.getBlock({ blockNumber: BigInt(n) });
          times.set(n, new Date(Number(block.timestamp) * 1000).toISOString());
        } catch {
          /* timestamp stays unknown */
        }
      }),
    );
  }

  return rows.map(({ pool, e }) => ({
    id: `${e.txHash}:${e.logIndex}`,
    poolId: pool.id,
    poolSlug: pool.slug,
    poolName: pool.asset.name,
    eventName: e.eventName,
    wallet: e.contributor,
    counterparty: e.counterparty,
    amount: e.amount,
    txHash: e.txHash,
    blockNumber: e.blockNumber,
    timestamp: e.blockTimestamp ?? times.get(e.blockNumber),
  }));
}
