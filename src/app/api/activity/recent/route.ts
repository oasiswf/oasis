import { getRecentMarketEvents } from "@/lib/server/activity";
import { clientKey, handleRouteError, json } from "@/lib/server/http";
import { rateLimit } from "@/lib/server/rate-limit";

export const dynamic = "force-dynamic";

/** Recent public onchain pool events. `?pool=<slug>` narrows to one pool. */
export async function GET(request: Request) {
  const limited = rateLimit(`market-activity:${clientKey(request)}`, { limit: 60, windowMs: 60_000 });
  if (limited) return limited;
  try {
    const params = new URL(request.url).searchParams;
    const slug = params.get("pool") ?? undefined;
    if (slug && !/^[a-z0-9-]{1,96}$/.test(slug)) return json({ items: [] });
    const limit = Math.min(Math.max(Number(params.get("limit") ?? 12) || 12, 1), 50);
    const items = await getRecentMarketEvents({ limit, slug });
    return json({ items });
  } catch (error) {
    return handleRouteError(error, "market-activity");
  }
}
