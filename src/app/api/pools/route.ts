import { getPublicPools } from "@/lib/server/catalog";
import { json } from "@/lib/server/http";

export const dynamic = "force-dynamic";

/** Published pools, redacted for locked drops. Chain values are read client-side from the contracts. */
export async function GET() {
  const pools = await getPublicPools();
  return json({ pools }, { headers: { "Cache-Control": "public, max-age=15, stale-while-revalidate=60" } });
}
