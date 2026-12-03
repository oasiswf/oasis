import type { Address } from "viem";

/** Every status a pool can be displayed with. `EXPIRED` is derived from chain state only. */
export const POOL_STATUSES = [
  "LOCKED",
  "UPCOMING",
  "LIVE",
  "FUNDED",
  "SETTLING",
  "ACTIVE",
  "EXITED",
  "CANCELLED",
  "EXPIRED",
] as const;
export type PoolStatus = (typeof POOL_STATUSES)[number];

/** Statuses an admin may set editorially. Chain state always takes precedence. */
export const EDITORIAL_STATUSES = [
  "LOCKED",
  "UPCOMING",
  "LIVE",
  "FUNDED",
  "SETTLING",
  "ACTIVE",
  "EXITED",
  "CANCELLED",
] as const;
export type EditorialStatus = (typeof EDITORIAL_STATUSES)[number];

export const CATEGORIES = ["watches", "sneakers", "bags", "collectibles"] as const;
export type Category = (typeof CATEGORIES)[number];

export const DOCUMENT_TYPES = ["authentication", "condition", "invoice", "custody", "other"] as const;
export type DocumentType = (typeof DOCUMENT_TYPES)[number];

export const DOCUMENT_VISIBILITIES = ["public", "restricted", "pending"] as const;
export type DocumentVisibility = (typeof DOCUMENT_VISIBILITIES)[number];

export const CUSTODY_STATUSES = ["pending", "secured", "in_transit", "released"] as const;
export type CustodyStatus = (typeof CUSTODY_STATUSES)[number];

export interface ContributionAsset {
  type: "native" | "erc20";
  symbol: string;
  address?: Address;
  decimals: number;
}

export const NATIVE_HYPE: ContributionAsset = { type: "native", symbol: "HYPE", decimals: 18 };

export interface AssetMedia {
  id: string;
  url: string;
  /** "illustration" = editorial artwork, not a photograph of the actual asset. */
  kind: "photo" | "illustration";
  alt: string;
  sortOrder: number;
}

export interface Asset {
  id: string;
  slug: string;
  name: string;
  brand: string;
  category: Category;
  type: string;
  reference?: string;
  /** Short public line, shown even while a drop is locked. */
  teaser: string;
  description: string;
  condition?: string;
  provenance?: string;
  media: AssetMedia[];
}

export interface PoolDocument {
  id: string;
  poolId: string;
  documentType: DocumentType;
  title: string;
  url?: string;
  documentHash?: string;
  visibility: DocumentVisibility;
  createdAt: string;
}

export interface Custody {
  status: CustodyStatus;
  custodianName?: string;
  custodyReference?: string;
}

/** Full pool record as stored in the backend (server-side only). */
export interface PoolRecord {
  id: string;
  slug: string;
  asset: Asset;
  editorialStatus: EditorialStatus;
  published: boolean;
  featured: boolean;
  sortOrder: number;
  chainId: number;
  contractAddress?: Address;
  /** Block the pool contract was created in — the indexer starts here. */
  deploymentBlock?: string;
  contributionAsset: ContributionAsset;
  /** Planned values (wei strings). Once a contract is attached, chain values are authoritative. */
  targetAmount?: string;
  minimumContribution?: string;
  maxContribution?: string;
  startTime?: string;
  endTime?: string;
  unlockAt?: string;
  custody: Custody;
  documents: PoolDocument[];
  createdAt: string;
  updatedAt: string;
}

/** What the browser receives. Locked pools are redacted server-side. */
export type PublicPool = Omit<PoolRecord, "published"> & { locked: boolean };

export interface WatchlistEntry {
  walletAddress: Address;
  poolId: string;
  createdAt: string;
}

export const ACTIVITY_TYPES = [
  "contribution",
  "refund",
  "pool_finalized",
  "pool_cancelled",
  "settlement",
  "watchlist_add",
  "watchlist_remove",
  "position_migrated",
  "quantum_shield_enabled",
] as const;
export type ActivityType = (typeof ACTIVITY_TYPES)[number];

export interface ActivityItem {
  id: string;
  walletAddress?: Address;
  poolId: string;
  eventType: ActivityType;
  txHash?: string;
  amount?: string;
  blockNumber?: string;
  /** Other side of a position migration. */
  counterparty?: Address;
  /** For migrations: whether this wallet sent or received the position. */
  direction?: "in" | "out";
  createdAt: string;
}

/** Normalised onchain event, keyed by (chainId, contract, txHash, logIndex). */
export interface IndexedPoolEvent {
  chainId: number;
  contractAddress: Address;
  blockNumber: string;
  blockTimestamp?: string;
  txHash: string;
  logIndex: number;
  eventName:
    | "Contribution"
    | "PoolFinalized"
    | "PoolCancelled"
    | "RefundClaimed"
    | "PositionMigrated"
    | "QuantumKeyRegistered";
  /** Contributor, migration sender, or shield registrant. */
  contributor?: Address;
  /** Migration recipient. */
  counterparty?: Address;
  amount?: string;
}
