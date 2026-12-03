import { clientKey, handleRouteError, json } from "@/lib/server/http";
import { rateLimit } from "@/lib/server/rate-limit";
import { issueNonce } from "@/lib/server/session";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const limited = rateLimit(`nonce:${clientKey(request)}`, { limit: 30, windowMs: 60_000 });
  if (limited) return limited;
  try {
    return json({ nonce: await issueNonce() });
  } catch (error) {
    return handleRouteError(error, "auth:nonce");
  }
}
