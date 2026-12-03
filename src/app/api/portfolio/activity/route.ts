import { getAddress, isAddress } from "viem";
import { getWalletActivity } from "@/lib/server/activity";
import { clientKey, errorResponse, handleRouteError, json } from "@/lib/server/http";
import { rateLimit } from "@/lib/server/rate-limit";
import { getSessionFor } from "@/lib/server/session";

export const dynamic = "force-dynamic";

/**
 * Onchain activity is public data. Watchlist actions are private and only included when the
 * caller holds a session for the wallet.
 */
export async function GET(request: Request) {
  const limited = rateLimit(`activity:${clientKey(request)}`, { limit: 30, windowMs: 60_000 });
  if (limited) return limited;
  try {
    const wallet = new URL(request.url).searchParams.get("wallet");
    if (!wallet || !isAddress(wallet)) return errorResponse(400, "Invalid wallet address.");
    const { items, source } = await getWalletActivity(getAddress(wallet));
    const session = await getSessionFor(wallet);
    const visible = session ? items : items.filter((i) => !i.eventType.startsWith("watchlist_"));
    return json({ items: visible, source });
  } catch (error) {
    return handleRouteError(error, "portfolio:activity");
  }
}
