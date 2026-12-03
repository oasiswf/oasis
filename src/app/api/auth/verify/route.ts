import { z } from "zod";
import { parseSiweMessage } from "viem/siwe";
import { ELYSIUM_CHAIN_ID } from "@/lib/chains/elysium";
import { isAdminWallet } from "@/lib/server/env";
import { assertSameOrigin, clientKey, errorResponse, handleRouteError, json } from "@/lib/server/http";
import { rateLimit } from "@/lib/server/rate-limit";
import { consumeNonce, createSession } from "@/lib/server/session";
import { getServerClient } from "@/lib/server/viem";

export const dynamic = "force-dynamic";

const bodySchema = z.object({
  message: z.string().min(1).max(2_000),
  signature: z.string().regex(/^0x[0-9a-fA-F]+$/).max(20_000),
});

export async function POST(request: Request) {
  const crossOrigin = assertSameOrigin(request);
  if (crossOrigin) return crossOrigin;
  const limited = rateLimit(`verify:${clientKey(request)}`, { limit: 10, windowMs: 60_000 });
  if (limited) return limited;

  try {
    const { message, signature } = bodySchema.parse(await request.json());
    const nonce = await consumeNonce();
    if (!nonce) return errorResponse(401, "Sign-in request expired. Please try again.");

    const host = request.headers.get("x-forwarded-host") ?? request.headers.get("host") ?? "";
    const parsed = parseSiweMessage(message);
    if (!parsed.address || parsed.domain !== host || parsed.nonce !== nonce) {
      return errorResponse(401, "Sign-in message did not match this site.");
    }
    if (parsed.chainId !== ELYSIUM_CHAIN_ID) {
      return errorResponse(401, "Sign-in must use the Elysium network.");
    }

    const valid = await getServerClient().verifySiweMessage({
      message,
      signature: signature as `0x${string}`,
      domain: host,
      nonce,
    });
    if (!valid) return errorResponse(401, "Signature could not be verified.");

    const session = await createSession(parsed.address);
    return json({ address: session.address, isAdmin: isAdminWallet(session.address), expiresAt: session.expiresAt });
  } catch (error) {
    return handleRouteError(error, "auth:verify");
  }
}
