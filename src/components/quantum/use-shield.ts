"use client";

import { useMemo } from "react";
import type { Address } from "viem";
import { useReadContracts } from "wagmi";
import { elysium } from "@/lib/chains/elysium";
import { oasisPoolAbi } from "@/lib/contracts";
import { keysRemaining } from "@/lib/pq/wots";
import type { PublicPool } from "@/lib/pools/types";

export interface ShieldState {
  pool: PublicPool;
  contract: Address;
  contribution: bigint;
  shielded: boolean;
  root: `0x${string}`;
  pubSeed: `0x${string}`;
  height: number;
  epoch: bigint;
  usedBitmap: bigint;
  /** One-time keys left in the current book (0 when unshielded). */
  keysLeft: number;
  /** unix seconds; 0 = no pending unshield */
  unshieldAt: bigint;
  migrationEnabled: boolean;
  refundsAvailable: boolean;
}

const ACCOUNT_FIELDS = ["contributionOf", "keysetOf", "unshieldAvailableAt"] as const;
const POOL_FIELDS = ["positionMigration", "refundsAvailable"] as const;
const PER_POOL = ACCOUNT_FIELDS.length + POOL_FIELDS.length;

/** Quantum Shield status of `account` across every pool that has a contract. */
export function useShieldStates(pools: PublicPool[], account?: Address) {
  const withContract = useMemo(() => pools.filter((p) => p.contractAddress && !p.locked), [pools]);
  const contracts = useMemo(
    () =>
      account
        ? withContract.flatMap((p) => [
            ...ACCOUNT_FIELDS.map((functionName) => ({
              address: p.contractAddress!,
              abi: oasisPoolAbi,
              functionName,
              args: [account],
              chainId: elysium.id,
            })),
            ...POOL_FIELDS.map((functionName) => ({ address: p.contractAddress!, abi: oasisPoolAbi, functionName, chainId: elysium.id })),
          ])
        : [],
    [withContract, account],
  );

  const query = useReadContracts({
    contracts: contracts as never,
    allowFailure: true,
    query: { enabled: contracts.length > 0, refetchInterval: 20_000 },
  });
  const data = query.data as { status: string; result?: unknown }[] | undefined;

  const states = useMemo<ShieldState[]>(() => {
    if (!data) return [];
    return withContract.flatMap((pool, i) => {
      const r = data.slice(i * PER_POOL, (i + 1) * PER_POOL);
      if (r.length < PER_POOL || r.some((x) => x.status !== "success")) return [];
      const [root, pubSeed, height, epoch, usedBitmap] = r[1].result as [`0x${string}`, `0x${string}`, number, bigint, bigint];
      const shielded = BigInt(root) !== 0n;
      const h = Number(height);
      const bitmap = BigInt(usedBitmap);
      return [
        {
          pool,
          contract: pool.contractAddress!,
          contribution: r[0].result as bigint,
          shielded,
          root,
          pubSeed,
          height: h,
          epoch: BigInt(epoch),
          usedBitmap: bitmap,
          keysLeft: shielded ? keysRemaining(bitmap, h) : 0,
          unshieldAt: BigInt(r[2].result as bigint | number),
          migrationEnabled: Boolean(r[3].result),
          refundsAvailable: Boolean(r[4].result),
        },
      ];
    });
  }, [data, withContract]);

  return { states, isLoading: query.isLoading && contracts.length > 0, isError: query.isError, refetch: query.refetch };
}
