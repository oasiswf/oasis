import { assertSameOrigin, json } from "@/lib/server/http";
import { destroySession } from "@/lib/server/session";

export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  const crossOrigin = assertSameOrigin(request);
  if (crossOrigin) return crossOrigin;
  await destroySession();
  return json({ ok: true });
}
