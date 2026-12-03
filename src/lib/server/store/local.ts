import "server-only";
import { randomUUID } from "node:crypto";
import { mkdir, readFile, rename, writeFile } from "node:fs/promises";
import { dirname, resolve } from "node:path";
import { getAddress, type Address } from "viem";
import { genesisCatalog } from "@/content/genesis";
import type {
  ActivityItem,
  AssetMedia,
  IndexedPoolEvent,
  PoolDocument,
  PoolRecord,
  WatchlistEntry,
} from "@/lib/pools/types";
import { StoreUnavailableError, type AuditEntry, type OasisStore, type PoolUpsert } from "./types";

interface LocalData {
  version: 1;
  pools: PoolRecord[];
  watchlists: WatchlistEntry[];
  activity: (ActivityItem & { logIndex?: number })[];
  events: IndexedPoolEvent[];
  cursors: Record<string, string>;
  audit: (AuditEntry & { createdAt: string })[];
}

function seed(): LocalData {
  return {
    version: 1,
    pools: structuredClone(genesisCatalog),
    watchlists: [],
    activity: [],
    events: [],
    cursors: {},
    audit: [],
  };
}

const eventKey = (e: IndexedPoolEvent) =>
  `${e.chainId}:${e.contractAddress.toLowerCase()}:${e.txHash.toLowerCase()}:${e.logIndex}`;

function matchPool(pool: PoolRecord, idOrSlug: string) {
  return pool.id === idOrSlug || pool.slug === idOrSlug;
}

/**
 * JSON-file store for local development and e2e tests (Supabase not configured).
 * When `persist` is false it is a read-only view of the genesis catalog (production
 * deployments without a database): catalog reads work, every write is refused.
 */
export class LocalStore implements OasisStore {
  readonly kind: "local" | "catalog";
  readonly writable: boolean;
  private readonly path: string;
  private queue: Promise<unknown> = Promise.resolve();
  private readonly memory: LocalData | null;

  constructor(opts: { persist: boolean; path?: string }) {
    this.writable = opts.persist;
    this.kind = opts.persist ? "local" : "catalog";
    this.path = resolve(/*turbopackIgnore: true*/ process.cwd(), opts.path ?? ".data/oasis-local.json");
    this.memory = opts.persist ? null : seed();
  }

  private async read(): Promise<LocalData> {
    if (this.memory) return this.memory;
    try {
      const raw = await readFile(this.path, "utf8");
      const data = JSON.parse(raw) as LocalData;
      // Real photography synced after the store was seeded (pnpm photos:sync) always wins.
      const bySlug = new Map(genesisCatalog.map((p) => [p.slug, p]));
      data.pools = data.pools.map((pool) => {
        const fresh = bySlug.get(pool.slug);
        const hasPhotos = fresh?.asset.media.some((m) => m.kind === "photo");
        const hasOwnPhotos = pool.asset.media.some((m) => m.kind === "photo" && !m.id.startsWith("photo_"));
        return fresh && hasPhotos && !hasOwnPhotos ? { ...pool, asset: { ...pool.asset, media: fresh.asset.media } } : pool;
      });
      return data;
    } catch {
      const data = seed();
      await this.write(data);
      return data;
    }
  }

  private async write(data: LocalData): Promise<void> {
    await mkdir(dirname(this.path), { recursive: true });
    const tmp = `${this.path}.${process.pid}.${Date.now()}.tmp`;
    await writeFile(tmp, JSON.stringify(data, null, 2));
    await rename(tmp, this.path);
  }

  /** Serialises read-modify-write cycles within this process. */
  private mutate<T>(feature: string, fn: (data: LocalData) => T | Promise<T>): Promise<T> {
    if (!this.writable) return Promise.reject(new StoreUnavailableError(feature));
    const run = this.queue.then(async () => {
      const data = await this.read();
      const result = await fn(data);
      await this.write(data);
      return result;
    });
    this.queue = run.catch(() => undefined);
    return run;
  }

  async listPools(opts: { includeUnpublished?: boolean } = {}) {
    const data = await this.read();
    return data.pools
      .filter((p) => opts.includeUnpublished || p.published)
      .sort((a, b) => Number(b.featured) - Number(a.featured) || a.sortOrder - b.sortOrder);
  }

  async getPool(idOrSlug: string, opts: { includeUnpublished?: boolean } = {}) {
    const data = await this.read();
    const pool = data.pools.find((p) => matchPool(p, idOrSlug));
    if (!pool || (!pool.published && !opts.includeUnpublished)) return null;
    return pool;
  }

  upsertPool(input: PoolUpsert) {
    return this.mutate("Editing pools", (data) => {
      const now = new Date().toISOString();
      const index = data.pools.findIndex((p) => p.id === input.id);
      const existing = index >= 0 ? data.pools[index] : undefined;
      const record: PoolRecord = {
        ...input,
        asset: { ...input.asset, media: existing?.asset.media ?? [] },
        documents: existing?.documents ?? [],
        createdAt: existing?.createdAt ?? now,
        updatedAt: now,
      };
      if (index >= 0) data.pools[index] = record;
      else data.pools.push(record);
      return record;
    });
  }

  addMedia(assetId: string, media: Omit<AssetMedia, "id">) {
    return this.mutate("Adding media", (data) => {
      const pool = data.pools.find((p) => p.asset.id === assetId);
      if (!pool) throw new Error("Asset not found");
      const item: AssetMedia = { ...media, id: `media_${randomUUID().replace(/-/g, "")}` };
      pool.asset.media.push(item);
      pool.asset.media.sort((a, b) => a.sortOrder - b.sortOrder);
      return item;
    });
  }

  removeMedia(mediaId: string) {
    return this.mutate("Removing media", (data) => {
      for (const pool of data.pools) pool.asset.media = pool.asset.media.filter((m) => m.id !== mediaId);
    });
  }

  addDocument(doc: Omit<PoolDocument, "id" | "createdAt">) {
    return this.mutate("Publishing documents", (data) => {
      const pool = data.pools.find((p) => p.id === doc.poolId);
      if (!pool) throw new Error("Pool not found");
      const record: PoolDocument = {
        ...doc,
        id: `doc_${randomUUID().replace(/-/g, "")}`,
        createdAt: new Date().toISOString(),
      };
      pool.documents.push(record);
      return record;
    });
  }

  removeDocument(documentId: string) {
    return this.mutate("Removing documents", (data) => {
      for (const pool of data.pools) pool.documents = pool.documents.filter((d) => d.id !== documentId);
    });
  }

  async audit(entry: AuditEntry) {
    if (!this.writable) return;
    await this.mutate("Audit log", (data) => {
      data.audit.push({ ...entry, createdAt: new Date().toISOString() });
      data.audit = data.audit.slice(-500);
    });
  }

  async watchlistCounts() {
    if (!this.writable) return {};
    const data = await this.read();
    const counts: Record<string, number> = {};
    for (const w of data.watchlists) counts[w.poolId] = (counts[w.poolId] ?? 0) + 1;
    return counts;
  }

  async getWatchlist(wallet: Address) {
    if (!this.writable) throw new StoreUnavailableError("Watchlists");
    const data = await this.read();
    const normalized = getAddress(wallet);
    return data.watchlists.filter((w) => w.walletAddress === normalized);
  }

  setWatch(wallet: Address, poolId: string, watching: boolean) {
    return this.mutate("Watchlists", (data) => {
      const normalized = getAddress(wallet);
      const exists = data.watchlists.some((w) => w.walletAddress === normalized && w.poolId === poolId);
      if (watching && !exists) {
        data.watchlists.push({ walletAddress: normalized, poolId, createdAt: new Date().toISOString() });
      }
      if (!watching) {
        data.watchlists = data.watchlists.filter((w) => !(w.walletAddress === normalized && w.poolId === poolId));
      }
      if (watching !== exists) {
        data.activity.push({
          id: randomUUID(),
          walletAddress: normalized,
          poolId,
          eventType: watching ? "watchlist_add" : "watchlist_remove",
          createdAt: new Date().toISOString(),
        });
      }
    });
  }

  async addActivity(item: Omit<ActivityItem, "id" | "createdAt"> & { createdAt?: string; logIndex?: number }) {
    await this.mutate("Activity", (data) => {
      if (item.txHash) {
        const duplicate = data.activity.some(
          (a) =>
            a.txHash === item.txHash &&
            a.logIndex === item.logIndex &&
            a.eventType === item.eventType &&
            a.walletAddress === item.walletAddress,
        );
        if (duplicate) return;
      }
      data.activity.push({ ...item, id: randomUUID(), createdAt: item.createdAt ?? new Date().toISOString() });
    });
  }

  async listActivity(wallet: Address) {
    if (!this.writable) throw new StoreUnavailableError("Activity");
    const data = await this.read();
    const normalized = getAddress(wallet);
    return data.activity
      .filter((a) => a.walletAddress === normalized)
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
      .map(({ logIndex: _logIndex, ...rest }) => rest);
  }

  async getCursor(chainId: number, contract: Address) {
    const data = await this.read();
    const value = data.cursors[`${chainId}:${contract.toLowerCase()}`];
    return value ? BigInt(value) : null;
  }

  async setCursor(chainId: number, contract: Address, nextBlock: bigint) {
    await this.mutate("Indexer", (data) => {
      data.cursors[`${chainId}:${contract.toLowerCase()}`] = nextBlock.toString();
    });
  }

  insertEvents(events: IndexedPoolEvent[]) {
    return this.mutate("Indexer", (data) => {
      const seen = new Set(data.events.map(eventKey));
      const inserted: IndexedPoolEvent[] = [];
      for (const e of events) {
        const key = eventKey(e);
        if (seen.has(key)) continue;
        seen.add(key);
        data.events.push(e);
        inserted.push(e);
      }
      return inserted;
    });
  }

  async listEvents(filter: { contract?: Address; contributor?: Address }) {
    const data = await this.read();
    return data.events.filter(
      (e) =>
        (!filter.contract || e.contractAddress.toLowerCase() === filter.contract.toLowerCase()) &&
        (!filter.contributor || e.contributor?.toLowerCase() === filter.contributor.toLowerCase()),
    );
  }
}
