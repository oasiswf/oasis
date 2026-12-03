import { formatTokenAmount } from "@/lib/formatters";
import { fundingPercent, progressBps } from "./math";
import type { OnchainPoolSnapshot } from "./status";
import type { PublicPool } from "./types";

export interface PoolFigures {
  /** Display strings; "—" whenever the value is not backed by real data. */
  target: string;
  minimum: string;
  committedPercent: string;
  committedAmount: string;
  participants: string;
  /** 0–10000, or null when there is no contract data. */
  bps: number | null;
  /** True when target/minimum come from planned backend values rather than the contract. */
  planned: boolean;
}

const DASH = "—";

/**
 * Single source for every pool number shown in the UI. Contract values win; planned backend
 * values are flagged; locked drops and missing data render as "—". Never invents a figure.
 */
export function poolFigures(pool: PublicPool, snapshot?: OnchainPoolSnapshot): PoolFigures {
  const { symbol, decimals } = pool.contributionAsset;
  const amount = (v: bigint, digits = 2) => `${formatTokenAmount(v, decimals, { maxFractionDigits: digits })} ${symbol}`;

  if (pool.locked) {
    return { target: DASH, minimum: DASH, committedPercent: DASH, committedAmount: DASH, participants: DASH, bps: null, planned: false };
  }
  if (snapshot) {
    return {
      target: amount(snapshot.poolTarget),
      minimum: amount(snapshot.minContribution, 4),
      committedPercent: `${fundingPercent(snapshot.totalContributed, snapshot.poolTarget)}%`,
      committedAmount: amount(snapshot.totalContributed),
      participants: snapshot.contributorCount.toString(),
      bps: progressBps(snapshot.totalContributed, snapshot.poolTarget),
      planned: false,
    };
  }
  return {
    target: pool.targetAmount ? amount(BigInt(pool.targetAmount)) : DASH,
    minimum: pool.minimumContribution ? amount(BigInt(pool.minimumContribution), 4) : DASH,
    committedPercent: DASH,
    committedAmount: DASH,
    participants: DASH,
    bps: null,
    planned: Boolean(pool.targetAmount || pool.minimumContribution),
  };
}
