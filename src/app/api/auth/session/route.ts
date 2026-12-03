import { isAdminWallet, serverEnv } from "@/lib/server/env";
import { json } from "@/lib/server/http";
import { getSession } from "@/lib/server/session";

export const dynamic = "force-dynamic";

export async function GET() {
  const session = await getSession();
  return json({
    address: session?.address ?? null,
    isAdmin: session ? isAdminWallet(session.address) : false,
    expiresAt: session?.expiresAt ?? null,
    sessionsEnabled: Boolean(serverEnv.sessionSecret),
  });
}
