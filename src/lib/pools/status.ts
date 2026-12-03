import type { Address } from "viem";
import type { PoolPhase, PoolState } from "@/lib/contracts";
import type { EditorialStatus, PoolStatus } from "./types";

export interface OnchainPoolSnapshot {
  state: PoolState;
  phase: PoolPhase;
  paused: boolean;
  contributionToken: Address;
  poolTarget: bigint;
  minContribution: bigint;
  maxContribution: bigint;
  totalContributed: bigint;
  totalRefunded: bigint;
  finalizedTotal: bigint;
  contributorCount: bigint;
  startTime: bigint;
  endTime: bigint;
  settlementDeadline: bigint;
}

export interface DerivedStatus {
  status: PoolStatus;
  /** Where the status came from. Chain state always wins over editorial state. */
  source: "chain" | "editorial" | "loading";
  acceptsContributions: boolean;
  refundable: boolean;
  note?: string;
}

const POST_FINALIZATION: EditorialStatus[] = ["SETTLING", "ACTIVE", "EXITED"];

export function isLockedAt(
  pool: { editorialStatus: EditorialStatus; unlockAt?: string | null },
  now: Date = new Date(),
): boolean {
  if (pool.unlockAt) {
    const unlock = new Date(pool.unlockAt);
    if (!Number.isNaN(unlock.getTime())) return unlock.getTime() > now.getTime();
  }
  return pool.editorialStatus === "LOCKED";
}

export interface DeriveInput {
  editorialStatus: EditorialStatus;
  unlockAt?: string | null;
  contractAddress?: string | null;
}

/**
 * Resolves the status shown to users.
 *  1. Locked drops stay locked until `unlockAt`.
 *  2. With a contract, the contract phase is authoritative. Editorial status can only refine
 *     the post-finalization lifecycle (settling → active → exited), never contradict the chain.
 *  3. Without a contract, a pool can never appear live or funded.
 */
export function derivePoolStatus(
  pool: DeriveInput,
  onchain: OnchainPoolSnapshot | null | undefined,
  opts: { now?: Date; loading?: boolean; error?: boolean } = {},
): DerivedStatus {
  const now = opts.now ?? new Date();

  if (isLockedAt(pool, now)) {
    return { status: "LOCKED", source: "editorial", acceptsContributions: false, refundable: false };
  }

  if (pool.contractAddress) {
    if (onchain) return fromChain(pool.editorialStatus, onchain);
    if (opts.loading) {
      return { status: "UPCOMING", source: "loading", acceptsContributions: false, refundable: false };
    }
    if (opts.error) {
      return {
        status: "UPCOMING",
        source: "editorial",
        acceptsContributions: false,
        refundable: false,
        note: "Onchain pool state is temporarily unavailable.",
      };
    }
  }

  // No contract attached: never present as live / funded.
  if (pool.editorialStatus === "CANCELLED") {
    return { status: "CANCELLED", source: "editorial", acceptsContributions: false, refundable: false };
  }
  return {
    status: "UPCOMING",
    source: "editorial",
    acceptsContributions: false,
    refundable: false,
    note: pool.contractAddress ? undefined : "The pool contract has not been published yet.",
  };
}

function fromChain(editorial: EditorialStatus, s: OnchainPoolSnapshot): DerivedStatus {
  switch (s.phase) {
    case "Cancelled":
      return { status: "CANCELLED", source: "chain", acceptsContributions: false, refundable: true };
    case "Expired":
      return {
        status: "EXPIRED",
        source: "chain",
        acceptsContributions: false,
        refundable: true,
        note: "This pool closed without settlement. Contributors can reclaim their contribution.",
      };
    case "Finalized":
      return {
        status: POST_FINALIZATION.includes(editorial) ? editorial : "SETTLING",
        source: "chain",
        acceptsContributions: false,
        refundable: false,
      };
    case "Funded":
      return { status: "FUNDED", source: "chain", acceptsContributions: false, refundable: false };
    case "Upcoming":
      return { status: "UPCOMING", source: "chain", acceptsContributions: false, refundable: false };
    case "Live":
      return {
        status: "LIVE",
        source: "chain",
        acceptsContributions: !s.paused,
        refundable: false,
        note: s.paused ? "Contributions are temporarily paused by the pool operator." : undefined,
      };
  }
}

export const STATUS_META: Record<PoolStatus, { label: string; tone: "live" | "neutral" | "dark" | "muted" | "warn" }> =
  {
    LOCKED: { label: "Locked", tone: "muted" },
    UPCOMING: { label: "Upcoming", tone: "neutral" },
    LIVE: { label: "Live", tone: "live" },
    FUNDED: { label: "Funded", tone: "dark" },
    SETTLING: { label: "Settling", tone: "dark" },
    ACTIVE: { label: "Active", tone: "dark" },
    EXITED: { label: "Exited", tone: "neutral" },
    CANCELLED: { label: "Cancelled", tone: "warn" },
    EXPIRED: { label: "Closed", tone: "warn" },
  };

/** Market status filter groups. */
export const STATUS_FILTERS = {
  all: null,
  live: ["LIVE"],
  upcoming: ["UPCOMING"],
  locked: ["LOCKED"],
  funded: ["FUNDED", "SETTLING", "ACTIVE"],
  closed: ["EXITED", "CANCELLED", "EXPIRED"],
} as const satisfies Record<string, readonly PoolStatus[] | null>;
export type StatusFilter = keyof typeof STATUS_FILTERS;
