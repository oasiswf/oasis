/**
 * Applies every Supabase migration + seed to an in-memory Postgres (PGlite) with minimal
 * Supabase stubs (roles, auth.jwt()), then exercises key constraints and the redacting view.
 *
 *   pnpm db:validate
 */
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { PGlite } from "@electric-sql/pglite";

const root = join(import.meta.dirname, "..", "supabase");

async function expectFailure(db: PGlite, sql: string, label: string) {
  try {
    await db.exec(sql);
  } catch {
    console.log(`  ✓ rejected: ${label}`);
    return;
  }
  throw new Error(`Expected failure but statement succeeded: ${label}`);
}

async function main() {
  const db = new PGlite();
  await db.exec(`
    create role anon nologin;
    create role authenticated nologin;
    create role service_role nologin bypassrls;
    create schema auth;
    create function auth.jwt() returns jsonb language sql stable as $$
      select coalesce(nullif(current_setting('request.jwt.claims', true), ''), '{}')::jsonb
    $$;
    grant usage on schema auth to anon, authenticated;
    grant usage on schema public to anon, authenticated;
    alter default privileges in schema public grant select on tables to anon, authenticated;
  `);

  const migrations = readdirSync(join(root, "migrations")).filter((f) => f.endsWith(".sql")).sort();
  for (const file of migrations) {
    await db.exec(readFileSync(join(root, "migrations", file), "utf8"));
    console.log(`✓ applied ${file}`);
  }
  await db.exec(readFileSync(join(root, "seed.sql"), "utf8"));
  console.log("✓ applied seed.sql");

  const pools = await db.query<{ slug: string; locked: boolean; target_amount: string | null }>(
    "select slug, locked, target_amount from public.pools_public order by sort_order",
  );
  console.log(`✓ pools_public returns ${pools.rows.length} rows`);
  if (pools.rows.length !== 4) throw new Error("Expected 4 genesis pools");

  // Redaction: a locked pool with a planned target must not expose it publicly.
  await db.exec(
    "update public.pools set target_amount = 1000000000000000000 where slug = 'hermes-birkin-25'",
  );
  const birkin = await db.query<{ target_amount: string | null; locked: boolean }>(
    "select target_amount, locked from public.pools_public where slug = 'hermes-birkin-25'",
  );
  if (!birkin.rows[0].locked || birkin.rows[0].target_amount !== null) {
    throw new Error("Locked pool leaked target_amount through pools_public");
  }
  console.log("  ✓ locked pool target redacted");

  await expectFailure(
    db,
    "update public.pools set status = 'LIVE' where slug = 'rolex-daytona-panda'",
    "LIVE status without a contract",
  );
  await expectFailure(
    db,
    "update public.pools set chain_id = 1339 where slug = 'rolex-daytona-panda'",
    "non-Elysium chain id",
  );
  await expectFailure(
    db,
    "insert into public.pool_documents (pool_id, document_type, title, visibility) values ('pool_rolex_daytona_panda', 'authentication', 'Report', 'public')",
    "public document without a URL",
  );

  const event = `insert into public.pool_events (chain_id, contract_address, block_number, tx_hash, log_index, event_name, contributor, amount)
    values (99901, '0x${"a".repeat(40)}', 1, '0x${"b".repeat(64)}', 0, 'Contribution', '0x${"c".repeat(40)}', 1)`;
  await db.exec(event);
  await db.exec(`${event} on conflict do nothing`);
  const count = await db.query<{ n: number }>("select count(*)::int as n from public.pool_events");
  if (count.rows[0].n !== 1) throw new Error("pool_events idempotency failed");
  console.log("  ✓ pool_events idempotent on (chain, contract, tx, logIndex)");

  await db.exec(
    "update public.pools set contract_address = '0x" + "d".repeat(40) + "', status = 'LIVE' where slug = 'rolex-daytona-panda'",
  );
  console.log("  ✓ LIVE allowed once a contract is attached");

  console.log("\nAll migration checks passed.");
  await db.close();
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
