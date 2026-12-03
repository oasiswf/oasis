import { getAddress, type Address, type Log } from "viem";
import type { ActivityItem, ActivityType, IndexedPoolEvent } from "@/lib/pools/types";

type DecodedPoolLog = Log<bigint, number, false> & {
  eventName: string;
  args: Record<string, unknown>;
};

const INDEXED_EVENTS = new Set<IndexedPoolEvent["eventName"]>([
  "Contribution",
  "PoolFinalized",
  "PoolCancelled",
  "RefundClaimed",
  "PositionMigrated",
  "QuantumKeyRegistered",
]);

const addr = (v: unknown) => (typeof v === "string" ? getAddress(v) : undefined);

/** Converts a decoded viem log into the normalised, idempotency-keyed event shape. */
export function toIndexedEvent(
  log: DecodedPoolLog,
  chainId: number,
  blockTimestamp?: bigint,
): IndexedPoolEvent | null {
  if (log.transactionHash === null || log.logIndex === null || log.blockNumber === null) return null;
  const name = log.eventName as IndexedPoolEvent["eventName"];
  if (!INDEXED_EVENTS.has(name)) return null;
  const args = log.args ?? {};

  let contributor: Address | undefined;
  let counterparty: Address | undefined;
  let rawAmount: unknown;
  switch (name) {
    case "PositionMigrated":
      contributor = addr(args.from);
      counterparty = addr(args.to);
      rawAmount = args.amount;
      break;
    case "QuantumKeyRegistered":
      contributor = addr(args.account);
      break;
    case "PoolFinalized":
      rawAmount = args.totalContributed;
      break;
    default:
      contributor = addr(args.contributor);
      rawAmount = args.amount;
  }

  return {
    chainId,
    contractAddress: getAddress(log.address),
    blockNumber: log.blockNumber.toString(),
    blockTimestamp: blockTimestamp ? new Date(Number(blockTimestamp) * 1000).toISOString() : undefined,
    txHash: log.transactionHash.toLowerCase(),
    logIndex: log.logIndex,
    eventName: name,
    contributor,
    counterparty,
    amount: typeof rawAmount === "bigint" ? rawAmount.toString() : undefined,
  };
}

const ACTIVITY_FOR_EVENT: Record<IndexedPoolEvent["eventName"], ActivityType> = {
  Contribution: "contribution",
  RefundClaimed: "refund",
  PoolFinalized: "pool_finalized",
  PoolCancelled: "pool_cancelled",
  PositionMigrated: "position_migrated",
  QuantumKeyRegistered: "quantum_shield_enabled",
};

export type ChainActivity = Omit<ActivityItem, "id" | "createdAt"> & { createdAt?: string; logIndex: number };

/**
 * Wallet-facing activity rows for one event. A migration produces two rows (sender and
 * recipient). Rows stay idempotent per (txHash, logIndex, eventType, wallet).
 */
export function toActivities(event: IndexedPoolEvent, poolId: string): ChainActivity[] {
  const base = {
    poolId,
    eventType: ACTIVITY_FOR_EVENT[event.eventName],
    txHash: event.txHash,
    amount: event.amount,
    blockNumber: event.blockNumber,
    createdAt: event.blockTimestamp,
    logIndex: event.logIndex,
  };
  if (event.eventName === "PositionMigrated") {
    return [
      { ...base, walletAddress: event.contributor, counterparty: event.counterparty, direction: "out" },
      { ...base, walletAddress: event.counterparty, counterparty: event.contributor, direction: "in" },
    ];
  }
  return [{ ...base, walletAddress: event.contributor }];
}

/** Single-row convenience for non-migration events. */
export function toActivity(event: IndexedPoolEvent, poolId: string): ChainActivity {
  return toActivities(event, poolId)[0];
}

/** Stable identity used for de-duplication: (chainId, contract, txHash, logIndex). */
export function eventIdentity(e: Pick<IndexedPoolEvent, "chainId" | "contractAddress" | "txHash" | "logIndex">) {
  return `${e.chainId}:${e.contractAddress.toLowerCase()}:${e.txHash.toLowerCase()}:${e.logIndex}`;
}

export function dedupeEvents(events: IndexedPoolEvent[]): IndexedPoolEvent[] {
  const seen = new Set<string>();
  return events.filter((e) => {
    const id = eventIdentity(e);
    if (seen.has(id)) return false;
    seen.add(id);
    return true;
  });
}

/** Net position per wallet from indexed events (contributions, refunds, migrations). */
export function netPositions(events: IndexedPoolEvent[]): Map<string, bigint> {
  const byWallet = new Map<string, bigint>();
  const add = (wallet: string | undefined, delta: bigint) => {
    if (!wallet) return;
    byWallet.set(wallet, (byWallet.get(wallet) ?? 0n) + delta);
  };
  for (const e of events) {
    if (!e.amount) continue;
    const amount = BigInt(e.amount);
    if (e.eventName === "Contribution") add(e.contributor, amount);
    else if (e.eventName === "RefundClaimed") add(e.contributor, -amount);
    else if (e.eventName === "PositionMigrated") {
      add(e.contributor, -amount);
      add(e.counterparty, amount);
    }
  }
  return byWallet;
}
