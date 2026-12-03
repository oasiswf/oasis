import type { Address, PublicClient } from "viem";
import { poolEventAbis } from "@/lib/contracts";
import { ELYSIUM_CHAIN_ID } from "@/lib/chains/elysium";
import type { IndexedPoolEvent, PoolRecord } from "@/lib/pools/types";
import type { OasisStore } from "@/lib/server/store/types";
import { dedupeEvents, toActivities, toIndexedEvent } from "./decode";

/**
 * Oasis pool event indexer (viem log polling).
 *
 *  - Ingests Contribution, PoolFinalized, PoolCancelled, RefundClaimed, PositionMigrated,
 *    QuantumKeyRegistered.
 *  - Idempotent: events are keyed by (chainId, contract, txHash, logIndex); re-processing a
 *    range never double-counts. The cursor only advances after a range is stored.
 *  - Waits `confirmations` blocks behind head.
 *  - Designed to be replaceable by a subgraph / Substreams sink writing the same tables.
 */

export interface IndexOptions {
  store: OasisStore;
  client: PublicClient;
  pools: PoolRecord[];
  blockRange: bigint;
  confirmations: bigint;
  /** Stop after this many ranges per pool (keeps on-demand runs bounded). */
  maxRangesPerPool?: number;
  log?: (message: string) => void;
}

export interface PoolIndexResult {
  poolId: string;
  contract: Address;
  fromBlock: string;
  toBlock: string;
  events: number;
  caughtUp: boolean;
  skipped?: string;
}

export async function indexPools(opts: IndexOptions): Promise<PoolIndexResult[]> {
  const { store, client, blockRange, confirmations, log = () => {} } = opts;
  const head = await client.getBlockNumber();
  const safeHead = head > confirmations ? head - confirmations : 0n;
  const results: PoolIndexResult[] = [];

  for (const pool of opts.pools) {
    const contract = pool.contractAddress;
    if (!contract || pool.chainId !== ELYSIUM_CHAIN_ID) continue;
    if (!pool.deploymentBlock) {
      results.push({
        poolId: pool.id,
        contract,
        fromBlock: "-",
        toBlock: "-",
        events: 0,
        caughtUp: false,
        skipped: "deploymentBlock not set — set it in /admin so indexing starts at the right block.",
      });
      continue;
    }

    const start = (await store.getCursor(ELYSIUM_CHAIN_ID, contract)) ?? BigInt(pool.deploymentBlock);
    let from = start;
    let ranges = 0;
    let count = 0;

    while (from <= safeHead) {
      if (opts.maxRangesPerPool !== undefined && ranges >= opts.maxRangesPerPool) break;
      const to = from + blockRange - 1n < safeHead ? from + blockRange - 1n : safeHead;
      const logs = await client.getLogs({ address: contract, events: poolEventAbis, fromBlock: from, toBlock: to });

      const timestamps = new Map<bigint, bigint>();
      for (const blockNumber of new Set(logs.map((l) => l.blockNumber).filter((b): b is bigint => b !== null))) {
        const block = await client.getBlock({ blockNumber });
        timestamps.set(blockNumber, block.timestamp);
      }

      const events = dedupeEvents(
        logs
          .map((l) =>
            toIndexedEvent(
              l as unknown as Parameters<typeof toIndexedEvent>[0],
              ELYSIUM_CHAIN_ID,
              l.blockNumber !== null ? timestamps.get(l.blockNumber) : undefined,
            ),
          )
          .filter((e): e is IndexedPoolEvent => e !== null),
      );

      await store.insertEvents(events);
      // Activity rows are themselves idempotent, so re-derive for the whole range.
      for (const event of events) {
        for (const row of toActivities(event, pool.id)) await store.addActivity(row);
      }
      await store.setCursor(ELYSIUM_CHAIN_ID, contract, to + 1n);

      count += events.length;
      ranges += 1;
      log(`[indexer] ${pool.slug} ${from}-${to}: ${events.length} events`);
      from = to + 1n;
    }

    results.push({
      poolId: pool.id,
      contract,
      fromBlock: start.toString(),
      toBlock: (from - 1n).toString(),
      events: count,
      caughtUp: from > safeHead,
    });
  }
  return results;
}
