/**
 * Long-running Oasis pool indexer (viem log polling).
 *
 *   pnpm indexer            # loop every INDEXER_INTERVAL_SECONDS (default 15)
 *   pnpm indexer --once     # single pass (cron)
 *
 * Idempotent: events are keyed by (chainId, contract, txHash, logIndex) so re-running a range
 * never double-counts. Requires Supabase (or OASIS_LOCAL_STORE=true for local development).
 */
import { indexPools } from "@/lib/indexer/run";
import { serverEnv } from "@/lib/server/env";
import { getStore } from "@/lib/server/store";
import { getServerClient } from "@/lib/server/viem";

const once = process.argv.includes("--once");
const intervalMs = Number(process.env.INDEXER_INTERVAL_SECONDS ?? 15) * 1000;

async function pass() {
  const store = getStore();
  if (!store.writable) throw new Error("Indexing requires Supabase (or OASIS_LOCAL_STORE=true in development).");
  const pools = await store.listPools({ includeUnpublished: true });
  const results = await indexPools({
    store,
    client: getServerClient(),
    pools,
    blockRange: serverEnv.indexerBlockRange,
    confirmations: serverEnv.indexerConfirmations,
    log: (m) => console.log(m),
  });
  for (const r of results) {
    console.log(
      r.skipped
        ? `[indexer] ${r.poolId}: skipped — ${r.skipped}`
        : BigInt(r.fromBlock) > BigInt(r.toBlock)
          ? `[indexer] ${r.poolId}: up to date`
          : `[indexer] ${r.poolId}: ${r.events} events, blocks ${r.fromBlock}-${r.toBlock}${r.caughtUp ? " (caught up)" : ""}`,
    );
  }
}

async function main() {
  console.log(`[indexer] store=${getStore().kind} rpc=${new URL(serverEnv.rpcUrl).host}`);
  do {
    try {
      await pass();
    } catch (error) {
      console.error("[indexer] pass failed", error);
      if (once) process.exit(1);
    }
    if (!once) await new Promise((r) => setTimeout(r, intervalMs));
  } while (!once);
}

void main();
