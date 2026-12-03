import { timingSafeEqual } from "node:crypto";
import { indexPools } from "@/lib/indexer/run";
import { serverEnv } from "@/lib/server/env";
import { errorResponse, handleRouteError, json } from "@/lib/server/http";
import { getStore } from "@/lib/server/store";
import { getServerClient } from "@/lib/server/viem";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

function authorized(request: Request): boolean {
  const secret = serverEnv.indexerSecret;
  if (!secret) return false;
  const given = Buffer.from(request.headers.get("authorization") ?? "");
  const expected = Buffer.from(`Bearer ${secret}`);
  return given.length === expected.length && timingSafeEqual(given, expected);
}

/** Cron entrypoint (e.g. Vercel Cron every minute). Requires `Authorization: Bearer $INDEXER_SECRET`. */
async function run(request: Request) {
  if (!authorized(request)) return errorResponse(401, "Unauthorized.");
  try {
    const store = getStore();
    if (!store.writable) return errorResponse(503, "Indexing requires a database.", { code: "store_unavailable" });
    const pools = await store.listPools({ includeUnpublished: true });
    const results = await indexPools({
      store,
      client: getServerClient(),
      pools,
      blockRange: serverEnv.indexerBlockRange,
      confirmations: serverEnv.indexerConfirmations,
      maxRangesPerPool: 20,
    });
    return json({ ok: true, results });
  } catch (error) {
    return handleRouteError(error, "indexer");
  }
}

export const POST = run;
export const GET = run;
