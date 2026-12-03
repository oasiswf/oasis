"use client";

import { useMemo } from "react";
import type { Address } from "viem";
import { useReadContracts } from "wagmi";
import { elysium } from "@/lib/chains/elysium";
import { oasisPoolAbi, toPoolPhase, toPoolState } from "@/lib/contracts";
import { derivePoolStatus, type DerivedStatus, type OnchainPoolSnapshot } from "@/lib/pools/status";
import type { PublicPool } from "@/lib/pools/types";

const FIELDS = [
  "state",
  "phase",
  "paused",
  "contributionToken",
  "poolTarget",
  "minContribution",
  "maxContribution",
  "totalContributed",
  "totalRefunded",
  "finalizedTotal",
  "contributorCount",
  "startTime",
  "endTime",
  "settlementDeadline",
] as const;

type Call = { address: Address; abi: typeof oasisPoolAbi; functionName: string; args?: readonly unknown[]; chainId: number };

function fieldCalls(address: Address): Call[] {
  return FIELDS.map((functionName) => ({ address, abi: oasisPoolAbi, functionName, chainId: elysium.id }));
}

function parseSnapshot(values: unknown[]): OnchainPoolSnapshot {
  const v = Object.fromEntries(FIELDS.map((f, i) => [f, values[i]])) as Record<(typeof FIELDS)[number], unknown>;
  return {
    state: toPoolState(v.state as number),
    phase: toPoolPhase(v.phase as number),
    paused: Boolean(v.paused),
    contributionToken: v.contributionToken as Address,
    poolTarget: v.poolTarget as bigint,
    minContribution: v.minContribution as bigint,
    maxContribution: v.maxContribution as bigint,
    totalContributed: v.totalContributed as bigint,
    totalRefunded: v.totalRefunded as bigint,
    finalizedTotal: v.finalizedTotal as bigint,
    contributorCount: v.contributorCount as bigint,
    startTime: BigInt(v.startTime as bigint | number),
    endTime: BigInt(v.endTime as bigint | number),
    settlementDeadline: BigInt(v.settlementDeadline as bigint | number),
  };
}

export interface PoolChainView {
  snapshot: OnchainPoolSnapshot | undefined;
  /** Connected wallet's accepted contribution (0n if none / not connected). */
  userContribution: bigint | undefined;
  derived: DerivedStatus;
  isLoading: boolean;
  isError: boolean;
  refetch: () => Promise<unknown>;
}

/** Live contract state for a single pool, refreshed every 15s and after transactions. */
export function usePoolOnchain(pool: PublicPool, account?: Address): PoolChainView {
  const address = pool.contractAddress;
  const contracts = useMemo<Call[]>(() => {
    if (!address) return [];
    const calls = fieldCalls(address);
    if (account) calls.push({ address, abi: oasisPoolAbi, functionName: "contributionOf", args: [account], chainId: elysium.id });
    return calls;
  }, [address, account]);

  const query = useReadContracts({
    contracts: contracts as never,
    allowFailure: false,
    query: { enabled: contracts.length > 0, refetchInterval: 15_000 },
  });

  const values = query.data as unknown[] | undefined;
  const snapshot = useMemo(() => (values ? parseSnapshot(values) : undefined), [values]);
  const userContribution = values && account ? (values[FIELDS.length] as bigint) : account ? undefined : 0n;

  const derived = derivePoolStatus(pool, snapshot, { loading: query.isLoading, error: query.isError });

  return {
    snapshot,
    userContribution,
    derived,
    isLoading: query.isLoading,
    isError: query.isError,
    refetch: query.refetch,
  };
}

export interface PoolsChainState {
  byPoolId: Map<string, { snapshot?: OnchainPoolSnapshot; userContribution?: bigint }>;
  isLoading: boolean;
  isError: boolean;
  refetch: () => Promise<unknown>;
}

/** Batched contract reads for many pools (cards, portfolio). One multicall on Elysium. */
export function usePoolsOnchain(pools: PublicPool[], account?: Address): PoolsChainState {
  const withContract = useMemo(() => pools.filter((p) => p.contractAddress), [pools]);
  const perPool = FIELDS.length + (account ? 1 : 0);

  const contracts = useMemo<Call[]>(
    () =>
      withContract.flatMap((p) => {
        const calls = fieldCalls(p.contractAddress!);
        if (account) {
          calls.push({
            address: p.contractAddress!,
            abi: oasisPoolAbi,
            functionName: "contributionOf",
            args: [account],
            chainId: elysium.id,
          });
        }
        return calls;
      }),
    [withContract, account],
  );

  const query = useReadContracts({
    contracts: contracts as never,
    allowFailure: true,
    query: { enabled: contracts.length > 0, refetchInterval: 20_000 },
  });

  const data = query.data as { status: "success" | "failure"; result?: unknown }[] | undefined;

  const byPoolId = useMemo(() => {
    const map = new Map<string, { snapshot?: OnchainPoolSnapshot; userContribution?: bigint }>();
    if (!data) return map;
    withContract.forEach((pool, i) => {
      const slice = data.slice(i * perPool, (i + 1) * perPool);
      if (slice.length < FIELDS.length || slice.slice(0, FIELDS.length).some((r) => r.status !== "success")) return;
      const snapshot = parseSnapshot(slice.map((r) => r.result));
      const user = account && slice[FIELDS.length]?.status === "success" ? (slice[FIELDS.length].result as bigint) : undefined;
      map.set(pool.id, { snapshot, userContribution: user });
    });
    return map;
  }, [data, withContract, perPool, account]);

  return { byPoolId, isLoading: query.isLoading && contracts.length > 0, isError: query.isError, refetch: query.refetch };
}
