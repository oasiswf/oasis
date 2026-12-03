import "server-only";
import { keccak256, toBytes, type Address } from "viem";
import { oasisPoolAbi, toPoolPhase, toPoolState } from "@/lib/contracts";
import type { OnchainPoolSnapshot } from "@/lib/pools/status";
import { getServerClient } from "@/lib/server/viem";

const SNAPSHOT_FIELDS = [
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
  "assetId",
] as const;

export async function readPoolSnapshot(
  address: Address,
): Promise<(OnchainPoolSnapshot & { assetId: `0x${string}` }) | null> {
  const client = getServerClient();
  const code = await client.getCode({ address });
  if (!code || code === "0x") return null;
  const results = await client.multicall({
    allowFailure: false,
    contracts: SNAPSHOT_FIELDS.map((functionName) => ({ address, abi: oasisPoolAbi, functionName })),
  });
  const r = Object.fromEntries(SNAPSHOT_FIELDS.map((f, i) => [f, results[i]])) as Record<
    (typeof SNAPSHOT_FIELDS)[number],
    unknown
  >;
  return {
    state: toPoolState(r.state as number),
    phase: toPoolPhase(r.phase as number),
    paused: r.paused as boolean,
    contributionToken: r.contributionToken as Address,
    poolTarget: r.poolTarget as bigint,
    minContribution: r.minContribution as bigint,
    maxContribution: r.maxContribution as bigint,
    totalContributed: r.totalContributed as bigint,
    totalRefunded: r.totalRefunded as bigint,
    finalizedTotal: r.finalizedTotal as bigint,
    contributorCount: r.contributorCount as bigint,
    startTime: BigInt(r.startTime as bigint | number),
    endTime: BigInt(r.endTime as bigint | number),
    settlementDeadline: BigInt(r.settlementDeadline as bigint | number),
    assetId: r.assetId as `0x${string}`,
  };
}

/** assetId used by the factory: keccak256(bytes(slug)). */
export function assetIdForSlug(slug: string): `0x${string}` {
  return keccak256(toBytes(slug));
}

export function serializeSnapshot(s: OnchainPoolSnapshot) {
  return Object.fromEntries(
    Object.entries(s).map(([k, v]) => [k, typeof v === "bigint" ? v.toString() : v]),
  );
}
