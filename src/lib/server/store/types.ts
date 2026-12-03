import type { Address } from "viem";
import type {
  ActivityItem,
  AssetMedia,
  IndexedPoolEvent,
  PoolDocument,
  PoolRecord,
  WatchlistEntry,
} from "@/lib/pools/types";

export class StoreUnavailableError extends Error {
  constructor(feature: string) {
    super(`${feature} requires a configured database (Supabase).`);
    this.name = "StoreUnavailableError";
  }
}

export type PoolUpsert = Omit<PoolRecord, "createdAt" | "updatedAt" | "documents" | "asset"> & {
  asset: Omit<PoolRecord["asset"], "media">;
};

export interface AuditEntry {
  actor: Address;
  action: string;
  target?: string;
  payload?: Record<string, unknown>;
}

export interface OasisStore {
  readonly kind: "supabase" | "local" | "catalog";
  readonly writable: boolean;

  // Catalog
  listPools(opts?: { includeUnpublished?: boolean }): Promise<PoolRecord[]>;
  getPool(idOrSlug: string, opts?: { includeUnpublished?: boolean }): Promise<PoolRecord | null>;

  // Admin
  upsertPool(input: PoolUpsert): Promise<PoolRecord>;
  addMedia(assetId: string, media: Omit<AssetMedia, "id">): Promise<AssetMedia>;
  removeMedia(mediaId: string): Promise<void>;
  addDocument(doc: Omit<PoolDocument, "id" | "createdAt">): Promise<PoolDocument>;
  removeDocument(documentId: string): Promise<void>;
  audit(entry: AuditEntry): Promise<void>;
  watchlistCounts(): Promise<Record<string, number>>;

  // Wallet
  getWatchlist(wallet: Address): Promise<WatchlistEntry[]>;
  setWatch(wallet: Address, poolId: string, watching: boolean): Promise<void>;
  addActivity(item: Omit<ActivityItem, "id" | "createdAt"> & { createdAt?: string; logIndex?: number }): Promise<void>;
  listActivity(wallet: Address): Promise<ActivityItem[]>;

  // Indexer
  getCursor(chainId: number, contract: Address): Promise<bigint | null>;
  setCursor(chainId: number, contract: Address, nextBlock: bigint): Promise<void>;
  /** Idempotent. Returns the events that were newly inserted. */
  insertEvents(events: IndexedPoolEvent[]): Promise<IndexedPoolEvent[]>;
  listEvents(filter: { contract?: Address; contributor?: Address }): Promise<IndexedPoolEvent[]>;
}
