import "server-only";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { getAddress, type Address } from "viem";
import type {
  ActivityItem,
  AssetMedia,
  Category,
  ContributionAsset,
  CustodyStatus,
  DocumentType,
  DocumentVisibility,
  EditorialStatus,
  IndexedPoolEvent,
  PoolDocument,
  PoolRecord,
  WatchlistEntry,
} from "@/lib/pools/types";
import type { AuditEntry, OasisStore, PoolUpsert } from "./types";

/**
 * Supabase-backed store. Runs server-side only with the service-role key, after the
 * caller's wallet has been verified (SIWE session) where a wallet is involved.
 * numeric(78,0) columns are always selected as text to preserve uint256 precision.
 */

const POOL_COLUMNS = [
  "id",
  "slug",
  "asset_id",
  "contract_address",
  "deployment_block::text",
  "chain_id",
  "status",
  "published",
  "featured",
  "sort_order",
  "contribution_asset_type",
  "contribution_symbol",
  "contribution_token_address",
  "contribution_decimals",
  "target_amount::text",
  "minimum_contribution::text",
  "max_contribution::text",
  "start_time",
  "end_time",
  "unlock_at",
  "custody_status",
  "custodian_name",
  "custody_reference",
  "created_at",
  "updated_at",
].join(",");

const POOL_SELECT = `${POOL_COLUMNS}, assets!inner(*, asset_media(*)), pool_documents(*)`;

type Row = Record<string, unknown>;
const str = (v: unknown) => (v === null || v === undefined || v === "" ? undefined : String(v));

function mapPool(row: Row): PoolRecord {
  const a = row.assets as Row;
  const media = ((a.asset_media as Row[]) ?? [])
    .map<AssetMedia>((m) => ({
      id: String(m.id),
      url: String(m.url),
      kind: m.type === "illustration" ? "illustration" : "photo",
      alt: String(m.alt ?? ""),
      sortOrder: Number(m.sort_order ?? 0),
    }))
    .sort((x, y) => x.sortOrder - y.sortOrder);

  const contributionAsset: ContributionAsset =
    row.contribution_asset_type === "erc20"
      ? {
          type: "erc20",
          symbol: String(row.contribution_symbol),
          address: getAddress(String(row.contribution_token_address)),
          decimals: Number(row.contribution_decimals),
        }
      : { type: "native", symbol: "HYPE", decimals: 18 };

  return {
    id: String(row.id),
    slug: String(row.slug),
    editorialStatus: row.status as EditorialStatus,
    published: Boolean(row.published) && a.status === "published",
    featured: Boolean(row.featured),
    sortOrder: Number(row.sort_order ?? 100),
    chainId: Number(row.chain_id),
    contractAddress: row.contract_address ? getAddress(String(row.contract_address)) : undefined,
    deploymentBlock: str(row.deployment_block),
    contributionAsset,
    targetAmount: str(row.target_amount),
    minimumContribution: str(row.minimum_contribution),
    maxContribution: str(row.max_contribution),
    startTime: str(row.start_time),
    endTime: str(row.end_time),
    unlockAt: str(row.unlock_at),
    custody: {
      status: (row.custody_status as CustodyStatus) ?? "pending",
      custodianName: str(row.custodian_name),
      custodyReference: str(row.custody_reference),
    },
    documents: ((row.pool_documents as Row[]) ?? []).map(mapDocument),
    createdAt: String(row.created_at),
    updatedAt: String(row.updated_at),
    asset: {
      id: String(a.id),
      slug: String(a.slug),
      name: String(a.name),
      brand: String(a.brand),
      category: a.category as Category,
      type: String(a.type),
      reference: str(a.reference),
      teaser: String(a.teaser ?? ""),
      description: String(a.description ?? ""),
      condition: str(a.condition),
      provenance: str(a.provenance),
      media,
    },
  };
}

function mapDocument(d: Row): PoolDocument {
  return {
    id: String(d.id),
    poolId: String(d.pool_id),
    documentType: d.document_type as DocumentType,
    title: String(d.title),
    url: str(d.url),
    documentHash: str(d.document_hash),
    visibility: d.visibility as DocumentVisibility,
    createdAt: String(d.created_at),
  };
}

function mapEvent(e: Row): IndexedPoolEvent {
  return {
    chainId: Number(e.chain_id),
    contractAddress: getAddress(String(e.contract_address)),
    blockNumber: String(e.block_number),
    blockTimestamp: str(e.block_timestamp),
    txHash: String(e.tx_hash),
    logIndex: Number(e.log_index),
    eventName: e.event_name as IndexedPoolEvent["eventName"],
    contributor: e.contributor ? getAddress(String(e.contributor)) : undefined,
    counterparty: e.counterparty ? getAddress(String(e.counterparty)) : undefined,
    amount: str(e.amount),
  };
}

const lower = (a: string) => a.toLowerCase();

export class SupabaseStore implements OasisStore {
  readonly kind = "supabase" as const;
  readonly writable = true;
  private readonly db: SupabaseClient;

  constructor(url: string, serviceRoleKey: string) {
    this.db = createClient(url, serviceRoleKey, {
      auth: { persistSession: false, autoRefreshToken: false },
    });
  }

  private check<T>(result: { data: T; error: { message: string } | null }, context: string): T {
    if (result.error) throw new Error(`[supabase:${context}] ${result.error.message}`);
    return result.data;
  }

  async listPools(opts: { includeUnpublished?: boolean } = {}) {
    let query = this.db.from("pools").select(POOL_SELECT);
    if (!opts.includeUnpublished) query = query.eq("published", true).eq("assets.status", "published");
    const rows = this.check(await query.order("featured", { ascending: false }).order("sort_order"), "listPools");
    return (rows as unknown as Row[]).map(mapPool);
  }

  async getPool(idOrSlug: string, opts: { includeUnpublished?: boolean } = {}) {
    const column = idOrSlug.startsWith("pool_") ? "id" : "slug";
    let query = this.db.from("pools").select(POOL_SELECT).eq(column, idOrSlug);
    if (!opts.includeUnpublished) query = query.eq("published", true).eq("assets.status", "published");
    const row = this.check(await query.maybeSingle(), "getPool");
    return row ? mapPool(row as unknown as Row) : null;
  }

  async upsertPool(input: PoolUpsert) {
    const a = input.asset;
    this.check(
      await this.db.from("assets").upsert({
        id: a.id,
        slug: a.slug,
        name: a.name,
        brand: a.brand,
        category: a.category,
        type: a.type,
        reference: a.reference ?? null,
        teaser: a.teaser,
        description: a.description,
        condition: a.condition ?? null,
        provenance: a.provenance ?? null,
        status: input.published ? "published" : "draft",
      }),
      "upsertAsset",
    );
    const ca = input.contributionAsset;
    this.check(
      await this.db.from("pools").upsert({
        id: input.id,
        slug: input.slug,
        asset_id: a.id,
        contract_address: input.contractAddress ?? null,
        deployment_block: input.deploymentBlock ?? null,
        chain_id: input.chainId,
        status: input.editorialStatus,
        published: input.published,
        featured: input.featured,
        sort_order: input.sortOrder,
        contribution_asset_type: ca.type,
        contribution_symbol: ca.symbol,
        contribution_token_address: ca.address ?? null,
        contribution_decimals: ca.decimals,
        target_amount: input.targetAmount ?? null,
        minimum_contribution: input.minimumContribution ?? null,
        max_contribution: input.maxContribution ?? null,
        start_time: input.startTime ?? null,
        end_time: input.endTime ?? null,
        unlock_at: input.unlockAt ?? null,
        custody_status: input.custody.status,
        custodian_name: input.custody.custodianName ?? null,
        custody_reference: input.custody.custodyReference ?? null,
      }),
      "upsertPool",
    );
    const saved = await this.getPool(input.id, { includeUnpublished: true });
    if (!saved) throw new Error("Pool not found after upsert");
    return saved;
  }

  async addMedia(assetId: string, media: Omit<AssetMedia, "id">) {
    const row = this.check(
      await this.db
        .from("asset_media")
        .insert({ asset_id: assetId, url: media.url, type: media.kind, alt: media.alt, sort_order: media.sortOrder })
        .select()
        .single(),
      "addMedia",
    ) as Row;
    return { id: String(row.id), ...media };
  }

  async removeMedia(mediaId: string) {
    this.check(await this.db.from("asset_media").delete().eq("id", mediaId), "removeMedia");
  }

  async addDocument(doc: Omit<PoolDocument, "id" | "createdAt">) {
    const row = this.check(
      await this.db
        .from("pool_documents")
        .insert({
          pool_id: doc.poolId,
          document_type: doc.documentType,
          title: doc.title,
          url: doc.url ?? null,
          document_hash: doc.documentHash ?? null,
          visibility: doc.visibility,
        })
        .select()
        .single(),
      "addDocument",
    );
    return mapDocument(row as Row);
  }

  async removeDocument(documentId: string) {
    this.check(await this.db.from("pool_documents").delete().eq("id", documentId), "removeDocument");
  }

  async audit(entry: AuditEntry) {
    await this.db.from("admin_audit_log").insert({
      actor: lower(entry.actor),
      action: entry.action,
      target: entry.target ?? null,
      payload: entry.payload ?? {},
    });
  }

  async watchlistCounts() {
    const rows = this.check(await this.db.from("watchlists").select("pool_id"), "watchlistCounts") as Row[];
    const counts: Record<string, number> = {};
    for (const r of rows) counts[String(r.pool_id)] = (counts[String(r.pool_id)] ?? 0) + 1;
    return counts;
  }

  async getWatchlist(wallet: Address) {
    const rows = this.check(
      await this.db.from("watchlists").select("*").eq("wallet_address", lower(wallet)),
      "getWatchlist",
    ) as Row[];
    return rows.map<WatchlistEntry>((r) => ({
      walletAddress: getAddress(String(r.wallet_address)),
      poolId: String(r.pool_id),
      createdAt: String(r.created_at),
    }));
  }

  async setWatch(wallet: Address, poolId: string, watching: boolean) {
    const address = lower(wallet);
    if (watching) {
      const result = await this.db
        .from("watchlists")
        .upsert({ wallet_address: address, pool_id: poolId }, { onConflict: "wallet_address,pool_id", ignoreDuplicates: true })
        .select();
      const inserted = (this.check(result, "watch") as Row[] | null)?.length ?? 0;
      if (inserted > 0) await this.addActivity({ walletAddress: wallet, poolId, eventType: "watchlist_add" });
    } else {
      const result = await this.db
        .from("watchlists")
        .delete()
        .eq("wallet_address", address)
        .eq("pool_id", poolId)
        .select();
      const removed = (this.check(result, "unwatch") as Row[] | null)?.length ?? 0;
      if (removed > 0) await this.addActivity({ walletAddress: wallet, poolId, eventType: "watchlist_remove" });
    }
  }

  async addActivity(item: Omit<ActivityItem, "id" | "createdAt"> & { createdAt?: string; logIndex?: number }) {
    const row = {
      wallet_address: item.walletAddress ? lower(item.walletAddress) : null,
      pool_id: item.poolId,
      event_type: item.eventType,
      tx_hash: item.txHash ? lower(item.txHash) : null,
      log_index: item.logIndex ?? null,
      amount: item.amount ?? null,
      block_number: item.blockNumber ?? null,
      metadata: {
        ...(item.counterparty ? { counterparty: lower(item.counterparty) } : {}),
        ...(item.direction ? { direction: item.direction } : {}),
      },
      ...(item.createdAt ? { created_at: item.createdAt } : {}),
    };
    const result = item.txHash
      ? await this.db
          .from("activity")
          .upsert(row, { onConflict: "tx_hash,log_index,event_type,wallet_address", ignoreDuplicates: true })
      : await this.db.from("activity").insert(row);
    this.check(result, "addActivity");
  }

  async listActivity(wallet: Address) {
    const rows = this.check(
      await this.db
        .from("activity")
        .select("id, wallet_address, pool_id, event_type, tx_hash, amount::text, block_number::text, metadata, created_at")
        .eq("wallet_address", lower(wallet))
        .order("created_at", { ascending: false })
        .limit(200),
      "listActivity",
    ) as unknown as Row[];
    return rows.map<ActivityItem>((r) => ({
      id: String(r.id),
      walletAddress: getAddress(String(r.wallet_address)),
      poolId: String(r.pool_id),
      eventType: r.event_type as ActivityItem["eventType"],
      txHash: str(r.tx_hash),
      amount: str(r.amount),
      blockNumber: str(r.block_number),
      counterparty: (r.metadata as Row | null)?.counterparty
        ? getAddress(String((r.metadata as Row).counterparty))
        : undefined,
      direction: ((r.metadata as Row | null)?.direction as ActivityItem["direction"]) ?? undefined,
      createdAt: String(r.created_at),
    }));
  }

  async getCursor(chainId: number, contract: Address) {
    const row = this.check(
      await this.db
        .from("indexer_cursors")
        .select("next_block::text")
        .eq("chain_id", chainId)
        .eq("contract_address", lower(contract))
        .maybeSingle(),
      "getCursor",
    ) as Row | null;
    return row ? BigInt(String(row.next_block)) : null;
  }

  async setCursor(chainId: number, contract: Address, nextBlock: bigint) {
    this.check(
      await this.db.from("indexer_cursors").upsert({
        chain_id: chainId,
        contract_address: lower(contract),
        next_block: nextBlock.toString(),
        updated_at: new Date().toISOString(),
      }),
      "setCursor",
    );
  }

  async insertEvents(events: IndexedPoolEvent[]) {
    if (events.length === 0) return [];
    const rows = events.map((e) => ({
      chain_id: e.chainId,
      contract_address: lower(e.contractAddress),
      block_number: e.blockNumber,
      block_timestamp: e.blockTimestamp ?? null,
      tx_hash: lower(e.txHash),
      log_index: e.logIndex,
      event_name: e.eventName,
      contributor: e.contributor ? lower(e.contributor) : null,
      counterparty: e.counterparty ? lower(e.counterparty) : null,
      amount: e.amount ?? null,
    }));
    const inserted = this.check(
      await this.db
        .from("pool_events")
        .upsert(rows, { onConflict: "chain_id,contract_address,tx_hash,log_index", ignoreDuplicates: true })
        .select("chain_id, contract_address, block_number::text, block_timestamp, tx_hash, log_index, event_name, contributor, counterparty, amount::text"),
      "insertEvents",
    ) as unknown as Row[];
    return (inserted ?? []).map(mapEvent);
  }

  async listEvents(filter: { contract?: Address; contributor?: Address }) {
    let query = this.db
      .from("pool_events")
      .select("chain_id, contract_address, block_number::text, block_timestamp, tx_hash, log_index, event_name, contributor, counterparty, amount::text")
      .order("block_number", { ascending: false })
      .limit(1000);
    if (filter.contract) query = query.eq("contract_address", lower(filter.contract));
    if (filter.contributor) query = query.eq("contributor", lower(filter.contributor));
    const rows = this.check(await query, "listEvents") as unknown as Row[];
    return rows.map(mapEvent);
  }
}
