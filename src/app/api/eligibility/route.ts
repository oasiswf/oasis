import { getAddress, isAddress } from "viem";
import { z } from "zod";
import { checkEligibility, parseEligibilityConfig } from "@/lib/eligibility";
import { serverEnv } from "@/lib/server/env";
import { assertSameOrigin, clientKey, handleRouteError, json } from "@/lib/server/http";
import { rateLimit } from "@/lib/server/rate-limit";

export const dynamic = "force-dynamic";

const bodySchema = z.object({
  wallet: z.string().refine((v) => isAddress(v)),
  poolId: z.string().max(100),
});

/** Pre-contribution eligibility check. All controls are disabled unless configured. */
export async function POST(request: Request) {
  const crossOrigin = assertSameOrigin(request);
  if (crossOrigin) return crossOrigin;
  const limited = rateLimit(`eligibility:${clientKey(request)}`, { limit: 60, windowMs: 60_000 });
  if (limited) return limited;
  try {
    const body = bodySchema.parse(await request.json());
    const config = parseEligibilityConfig(serverEnv.eligibilityConfig);
    const country = request.headers.get("x-vercel-ip-country") ?? request.headers.get("cf-ipcountry");
    const result = checkEligibility(config, { wallet: getAddress(body.wallet), poolId: body.poolId, country });
    return json(result);
  } catch (error) {
    return handleRouteError(error, "eligibility");
  }
}
