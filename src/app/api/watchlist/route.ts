import { isAddress } from "viem";
import { z } from "zod";
import { assertSameOrigin, clientKey, errorResponse, handleRouteError, json } from "@/lib/server/http";
import { rateLimit } from "@/lib/server/rate-limit";
import { getSessionFor } from "@/lib/server/session";
import { getStore } from "@/lib/server/store";

export const dynamic = "force-dynamic";

const walletSchema = z.string().refine((v) => isAddress(v), "Invalid wallet address");

/** Watchlists are private to the wallet: a SIWE session for that wallet is required. */
export async function GET(request: Request) {
  try {
    const wallet = walletSchema.parse(new URL(request.url).searchParams.get("wallet"));
    const store = getStore();
    if (!store.writable) return errorResponse(503, "Watchlists require a database.", { code: "store_unavailable" });
    const session = await getSessionFor(wallet);
    if (!session) return errorResponse(401, "Sign in with your wallet to load your watchlist.", { code: "auth_required" });
    const entries = await store.getWatchlist(session.address);
    return json({ poolIds: entries.map((e) => e.poolId) });
  } catch (error) {
    return handleRouteError(error, "watchlist:get");
  }
}

const bodySchema = z.object({
  wallet: walletSchema,
  poolId: z.string().regex(/^pool_[a-z0-9_]{1,80}$/),
  watching: z.boolean(),
});

export async function POST(request: Request) {
  const crossOrigin = assertSameOrigin(request);
  if (crossOrigin) return crossOrigin;
  const limited = rateLimit(`watch:${clientKey(request)}`, { limit: 60, windowMs: 60_000 });
  if (limited) return limited;
  try {
    const body = bodySchema.parse(await request.json());
    const session = await getSessionFor(body.wallet);
    if (!session) return errorResponse(401, "Sign in with your wallet to update your watchlist.", { code: "auth_required" });
    const store = getStore();
    const pool = await store.getPool(body.poolId);
    if (!pool) return errorResponse(404, "Pool not found.");
    await store.setWatch(session.address, pool.id, body.watching);
    const entries = await store.getWatchlist(session.address);
    return json({ poolIds: entries.map((e) => e.poolId) });
  } catch (error) {
    return handleRouteError(error, "watchlist:post");
  }
}
