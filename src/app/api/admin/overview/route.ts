import { netPositions } from "@/lib/indexer/decode";
import { requireAdmin } from "@/lib/server/admin";
import { handleRouteError, json } from "@/lib/server/http";
import { readPoolSnapshot, serializeSnapshot } from "@/lib/server/onchain";
import { getStore } from "@/lib/server/store";

export const dynamic = "force-dynamic";

/**
 * Admin overview: live contract state per pool, indexed contributors and watchlist counts.
 * Onchain values are read directly from Elysium — the admin view never edits them.
 */
export async function GET() {
  const admin = await requireAdmin();
  if (admin instanceof Response) return admin;
  try {
    const store = getStore();
    const pools = await store.listPools({ includeUnpublished: true });
    const watchCounts = await store.watchlistCounts().catch(() => ({}) as Record<string, number>);

    const rows = await Promise.all(
      pools.map(async (pool) => {
        let onchain: Record<string, unknown> | null = null;
        let onchainError: string | null = null;
        if (pool.contractAddress) {
          try {
            const snap = await readPoolSnapshot(pool.contractAddress);
            onchain = snap ? serializeSnapshot(snap) : null;
            if (!snap) onchainError = "No contract code at address";
          } catch {
            onchainError = "RPC unavailable";
          }
        }
        const events = pool.contractAddress ? await store.listEvents({ contract: pool.contractAddress }) : [];
        const byWallet = netPositions(events);
        const shielded = events.filter((e) => e.eventName === "QuantumKeyRegistered").length;
        return {
          id: pool.id,
          slug: pool.slug,
          name: pool.asset.name,
          contractAddress: pool.contractAddress ?? null,
          editorialStatus: pool.editorialStatus,
          onchain,
          onchainError,
          watchers: watchCounts[pool.id] ?? 0,
          indexedEvents: events.length,
          shieldRegistrations: shielded,
          contributors: [...byWallet.entries()]
            .filter(([, amount]) => amount > 0n)
            .map(([wallet, amount]) => ({ wallet, amount: amount.toString() }))
            .sort((a, b) => (BigInt(b.amount) > BigInt(a.amount) ? 1 : -1)),
        };
      }),
    );
    return json({ pools: rows, store: { kind: store.kind, writable: store.writable } });
  } catch (error) {
    return handleRouteError(error, "admin:overview");
  }
}
