import "server-only";
import { serverEnv } from "@/lib/server/env";
import { LocalStore } from "./local";
import { SupabaseStore } from "./supabase";
import type { OasisStore } from "./types";

export * from "./types";

let instance: OasisStore | null = null;

/**
 * Store selection:
 *  1. Supabase when NEXT_PUBLIC_SUPABASE_URL + SUPABASE_SERVICE_ROLE_KEY are set.
 *  2. Local JSON store in development / e2e (OASIS_LOCAL_STORE).
 *  3. Otherwise a read-only genesis catalog: the site renders, but watchlists, admin
 *     edits and indexing are unavailable until a database is configured.
 */
export function getStore(): OasisStore {
  if (instance) return instance;
  if (serverEnv.supabaseUrl && serverEnv.supabaseServiceRoleKey) {
    instance = new SupabaseStore(serverEnv.supabaseUrl, serverEnv.supabaseServiceRoleKey);
  } else if (serverEnv.localStore) {
    instance = new LocalStore({ persist: true, path: serverEnv.localStorePath });
  } else {
    instance = new LocalStore({ persist: false });
  }
  return instance;
}
