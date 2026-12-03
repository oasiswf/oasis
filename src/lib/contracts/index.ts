import { getAbiItem } from "viem";
import { oasisPoolAbi, oasisPoolFactoryAbi } from "./abi.generated";

export { oasisPoolAbi, oasisPoolFactoryAbi };

/** Event ABIs ingested by the indexer. */
export const poolEventAbis = [
  getAbiItem({ abi: oasisPoolAbi, name: "Contribution" }),
  getAbiItem({ abi: oasisPoolAbi, name: "PoolFinalized" }),
  getAbiItem({ abi: oasisPoolAbi, name: "PoolCancelled" }),
  getAbiItem({ abi: oasisPoolAbi, name: "RefundClaimed" }),
  getAbiItem({ abi: oasisPoolAbi, name: "PositionMigrated" }),
  getAbiItem({ abi: oasisPoolAbi, name: "QuantumKeyRegistered" }),
] as const;

/** Mirrors IOasisPool.State */
export const POOL_STATE = ["Active", "Finalized", "Cancelled"] as const;
export type PoolState = (typeof POOL_STATE)[number];

/** Mirrors IOasisPool.Phase */
export const POOL_PHASE = ["Upcoming", "Live", "Funded", "Expired", "Finalized", "Cancelled"] as const;
export type PoolPhase = (typeof POOL_PHASE)[number];

export function toPoolState(value: number | bigint): PoolState {
  return POOL_STATE[Number(value)] ?? "Active";
}

export function toPoolPhase(value: number | bigint): PoolPhase {
  return POOL_PHASE[Number(value)] ?? "Upcoming";
}

export const erc20Abi = [
  {
    type: "function",
    name: "balanceOf",
    stateMutability: "view",
    inputs: [{ name: "account", type: "address" }],
    outputs: [{ type: "uint256" }],
  },
  { type: "function", name: "symbol", stateMutability: "view", inputs: [], outputs: [{ type: "string" }] },
  { type: "function", name: "decimals", stateMutability: "view", inputs: [], outputs: [{ type: "uint8" }] },
] as const;
