import "server-only";
import { createPublicClient, http, type PublicClient } from "viem";
import { elysium } from "@/lib/chains/elysium";
import { serverEnv } from "@/lib/server/env";

let client: PublicClient | null = null;

/** Server-side Elysium client. Uses ELYSIUM_RPC_URL_SERVER (private provider) when configured. */
export function getServerClient(): PublicClient {
  if (!client) {
    client = createPublicClient({
      chain: elysium,
      transport: http(serverEnv.rpcUrl, { timeout: 12_000, retryCount: 2 }),
      batch: { multicall: true },
    }) as PublicClient;
  }
  return client;
}
