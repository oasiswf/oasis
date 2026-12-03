import { getHypeUsdPrice } from "@/lib/pricing/hype";
import { json } from "@/lib/server/http";

export const dynamic = "force-dynamic";

export async function GET() {
  const price = await getHypeUsdPrice();
  if (!price) return json({ price: null }, { status: 200 });
  return json({ price }, { headers: { "Cache-Control": "public, max-age=30" } });
}
