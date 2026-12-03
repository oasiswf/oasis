-- ─────────────────────────────────────────────────────────────────────────────
-- Oasis × Elysium — core schema
--
-- Source-of-truth split:
--   Blockchain (Elysium, chain 99901): contributions, totals, pool state, refunds, finalization.
--   Database: asset metadata, media, documents, custody, watchlists, editorial status, indexed
--             copies of onchain events (never authoritative over the chain).
--
-- Amounts are stored as numeric(78,0) base units (uint256-safe). Never floats.
-- ─────────────────────────────────────────────────────────────────────────────

-- gen_random_uuid() is built into Postgres 13+ (no extension required).

-- ── Enums ───────────────────────────────────────────────────────────────────
create type public.asset_category as enum ('watches', 'sneakers', 'bags', 'collectibles');
create type public.asset_status as enum ('draft', 'published', 'archived');
create type public.pool_status as enum (
  'LOCKED', 'UPCOMING', 'LIVE', 'FUNDED', 'SETTLING', 'ACTIVE', 'EXITED', 'CANCELLED'
);
create type public.media_kind as enum ('photo', 'illustration');
create type public.document_type as enum ('authentication', 'condition', 'invoice', 'custody', 'other');
create type public.document_visibility as enum ('public', 'restricted', 'pending');
create type public.custody_status as enum ('pending', 'secured', 'in_transit', 'released');
create type public.contribution_asset_type as enum ('native', 'erc20');
create type public.activity_type as enum (
  'contribution', 'refund', 'pool_finalized', 'pool_cancelled', 'settlement', 'watchlist_add', 'watchlist_remove'
);
create type public.pool_event_name as enum ('Contribution', 'PoolFinalized', 'PoolCancelled', 'RefundClaimed');
create type public.reservation_status as enum ('pending', 'approved', 'rejected', 'cancelled');

-- ── Helpers ─────────────────────────────────────────────────────────────────
create or replace function public.set_updated_at() returns trigger
language plpgsql as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

-- Admin allowlist (mirrors ADMIN_WALLETS). Used by RLS when a wallet-bearing JWT is presented.
create table public.admin_wallets (
  wallet_address text primary key check (wallet_address ~ '^0x[0-9a-f]{40}$'),
  created_at timestamptz not null default now()
);

-- Wallet address claim from a custom/third-party JWT (lower-cased). Null for anon requests.
create or replace function public.request_wallet() returns text
language sql stable as $$
  select nullif(lower(coalesce(auth.jwt() ->> 'wallet_address', '')), '')
$$;

create or replace function public.is_admin() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.admin_wallets a where a.wallet_address = public.request_wallet())
$$;

-- ── Assets ──────────────────────────────────────────────────────────────────
create table public.assets (
  id text primary key default ('asset_' || replace(gen_random_uuid()::text, '-', '')),
  slug text not null unique check (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$' and char_length(slug) <= 96),
  name text not null check (char_length(name) between 1 and 160),
  brand text not null check (char_length(brand) between 1 and 120),
  category public.asset_category not null,
  type text not null check (char_length(type) between 1 and 120),
  reference text check (char_length(reference) <= 120),
  teaser text not null default '' check (char_length(teaser) <= 280),
  description text not null default '' check (char_length(description) <= 8000),
  condition text check (char_length(condition) <= 2000),
  provenance text check (char_length(provenance) <= 4000),
  status public.asset_status not null default 'draft',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create trigger assets_updated_at before update on public.assets
  for each row execute function public.set_updated_at();

create table public.asset_media (
  id text primary key default ('media_' || replace(gen_random_uuid()::text, '-', '')),
  asset_id text not null references public.assets (id) on delete cascade,
  url text not null check (url ~ '^(https://|/)'),
  type public.media_kind not null default 'photo',
  alt text not null default '' check (char_length(alt) <= 300),
  sort_order integer not null default 0,
  created_at timestamptz not null default now()
);
create index asset_media_asset_idx on public.asset_media (asset_id, sort_order);

-- ── Pools ───────────────────────────────────────────────────────────────────
create table public.pools (
  id text primary key default ('pool_' || replace(gen_random_uuid()::text, '-', '')),
  slug text not null unique check (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$'),
  asset_id text not null references public.assets (id) on delete restrict,
  contract_address text unique check (contract_address ~ '^0x[0-9a-fA-F]{40}$'),
  deployment_block bigint check (deployment_block >= 0),
  chain_id integer not null default 99901 check (chain_id = 99901),
  status public.pool_status not null default 'LOCKED',
  published boolean not null default false,
  featured boolean not null default false,
  sort_order integer not null default 100,
  contribution_asset_type public.contribution_asset_type not null default 'native',
  contribution_symbol text not null default 'HYPE' check (char_length(contribution_symbol) between 1 and 16),
  contribution_token_address text check (contribution_token_address ~ '^0x[0-9a-fA-F]{40}$'),
  contribution_decimals smallint not null default 18 check (contribution_decimals between 0 and 36),
  -- Planned values (base units). Once contract_address is set the contract is authoritative.
  target_amount numeric(78, 0) check (target_amount > 0),
  minimum_contribution numeric(78, 0) check (minimum_contribution > 0),
  max_contribution numeric(78, 0) check (max_contribution >= 0),
  start_time timestamptz,
  end_time timestamptz,
  unlock_at timestamptz,
  custody_status public.custody_status not null default 'pending',
  custodian_name text check (char_length(custodian_name) <= 160),
  custody_reference text check (char_length(custody_reference) <= 160),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint pools_erc20_requires_token check (
    contribution_asset_type = 'native' or contribution_token_address is not null
  ),
  constraint pools_native_is_hype check (
    contribution_asset_type = 'erc20' or (contribution_symbol = 'HYPE' and contribution_decimals = 18)
  ),
  constraint pools_window check (start_time is null or end_time is null or start_time < end_time),
  -- An admin cannot mark a pool as live/funded/settled without an onchain contract.
  constraint pools_onchain_statuses_need_contract check (
    status in ('LOCKED', 'UPCOMING', 'CANCELLED') or contract_address is not null
  )
);
create index pools_listing_idx on public.pools (published, featured desc, sort_order);
create trigger pools_updated_at before update on public.pools
  for each row execute function public.set_updated_at();

-- ── Documents ───────────────────────────────────────────────────────────────
create table public.pool_documents (
  id text primary key default ('doc_' || replace(gen_random_uuid()::text, '-', '')),
  pool_id text not null references public.pools (id) on delete cascade,
  document_type public.document_type not null,
  title text not null check (char_length(title) between 1 and 200),
  url text check (url ~ '^(https://|ipfs://|/)'),
  document_hash text check (document_hash ~ '^(0x)?[0-9a-fA-F]{64}$'),
  visibility public.document_visibility not null default 'pending',
  created_at timestamptz not null default now(),
  -- A document cannot be public without a URL to the actual file.
  constraint documents_public_need_url check (visibility <> 'public' or url is not null)
);
create index pool_documents_pool_idx on public.pool_documents (pool_id);

-- ── Watchlists ──────────────────────────────────────────────────────────────
create table public.watchlists (
  wallet_address text not null check (wallet_address ~ '^0x[0-9a-f]{40}$'),
  pool_id text not null references public.pools (id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (wallet_address, pool_id)
);
create index watchlists_pool_idx on public.watchlists (pool_id);

-- ── Activity (wallet-facing feed) ───────────────────────────────────────────
create table public.activity (
  id uuid primary key default gen_random_uuid(),
  wallet_address text check (wallet_address ~ '^0x[0-9a-f]{40}$'),
  pool_id text not null references public.pools (id) on delete cascade,
  event_type public.activity_type not null,
  tx_hash text check (tx_hash ~ '^0x[0-9a-f]{64}$'),
  log_index integer,
  amount numeric(78, 0),
  block_number bigint,
  metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);
-- Chain-derived activity is idempotent per log.
create unique index activity_chain_unique on public.activity (tx_hash, log_index, event_type)
  where tx_hash is not null;
create index activity_wallet_idx on public.activity (wallet_address, created_at desc);

-- ── Indexed onchain events ──────────────────────────────────────────────────
create table public.pool_events (
  chain_id integer not null check (chain_id = 99901),
  contract_address text not null check (contract_address ~ '^0x[0-9a-f]{40}$'),
  block_number bigint not null,
  block_timestamp timestamptz,
  tx_hash text not null check (tx_hash ~ '^0x[0-9a-f]{64}$'),
  log_index integer not null,
  event_name public.pool_event_name not null,
  contributor text check (contributor ~ '^0x[0-9a-f]{40}$'),
  amount numeric(78, 0),
  inserted_at timestamptz not null default now(),
  -- Idempotency key: the same log can never be counted twice.
  primary key (chain_id, contract_address, tx_hash, log_index)
);
create index pool_events_contract_idx on public.pool_events (contract_address, block_number);
create index pool_events_contributor_idx on public.pool_events (contributor, block_number desc);

create table public.indexer_cursors (
  chain_id integer not null,
  contract_address text not null check (contract_address ~ '^0x[0-9a-f]{40}$'),
  next_block bigint not null check (next_block >= 0),
  updated_at timestamptz not null default now(),
  primary key (chain_id, contract_address)
);

-- ── Optional offchain reservations (disabled by default) ────────────────────
create table public.app_settings (
  key text primary key,
  value jsonb not null,
  updated_at timestamptz not null default now()
);
insert into public.app_settings (key, value) values ('offchain_reservations_enabled', 'false'::jsonb);

create table public.offchain_reservations (
  id uuid primary key default gen_random_uuid(),
  pool_id text not null references public.pools (id) on delete cascade,
  amount numeric(78, 0) not null check (amount > 0),
  status public.reservation_status not null default 'pending',
  reference text not null check (char_length(reference) between 1 and 200),
  approved_by text check (approved_by ~ '^0x[0-9a-f]{40}$'),
  approved_at timestamptz,
  created_at timestamptz not null default now(),
  constraint reservations_approval_complete check (
    status <> 'approved' or (approved_by is not null and approved_at is not null)
  )
);

-- ── Admin audit log ─────────────────────────────────────────────────────────
create table public.admin_audit_log (
  id uuid primary key default gen_random_uuid(),
  actor text not null check (actor ~ '^0x[0-9a-f]{40}$'),
  action text not null,
  target text,
  payload jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

-- ── Public read model for pools (redacts locked drops) ──────────────────────
-- Locked drops expose only brand / category / teaser. Target, minimum, contract and
-- documents stay hidden until unlock_at passes — enforced here, not only in the UI.
create view public.pools_public
with (security_barrier = true) as
select
  p.id,
  p.slug,
  p.asset_id,
  p.status,
  p.featured,
  p.sort_order,
  p.chain_id,
  p.unlock_at,
  p.contribution_asset_type,
  p.contribution_symbol,
  p.contribution_decimals,
  p.custody_status,
  locked,
  case when locked then null else p.contract_address end as contract_address,
  case when locked then null else p.deployment_block end as deployment_block,
  case when locked then null else p.contribution_token_address end as contribution_token_address,
  case when locked then null else p.target_amount end as target_amount,
  case when locked then null else p.minimum_contribution end as minimum_contribution,
  case when locked then null else p.max_contribution end as max_contribution,
  case when locked then null else p.start_time end as start_time,
  case when locked then null else p.end_time end as end_time,
  case when locked then null else p.custodian_name end as custodian_name,
  case when locked then null else p.custody_reference end as custody_reference,
  p.created_at,
  p.updated_at
from public.pools p
join public.assets a on a.id = p.asset_id
cross join lateral (
  select case
    when p.unlock_at is not null then p.unlock_at > now()
    else p.status = 'LOCKED'
  end as locked
) l
where p.published and a.status = 'published';

-- ── Row Level Security ──────────────────────────────────────────────────────
alter table public.admin_wallets enable row level security;
alter table public.assets enable row level security;
alter table public.asset_media enable row level security;
alter table public.pools enable row level security;
alter table public.pool_documents enable row level security;
alter table public.watchlists enable row level security;
alter table public.activity enable row level security;
alter table public.pool_events enable row level security;
alter table public.indexer_cursors enable row level security;
alter table public.app_settings enable row level security;
alter table public.offchain_reservations enable row level security;
alter table public.admin_audit_log enable row level security;

-- Public: published assets + their media.
create policy assets_public_read on public.assets for select to anon, authenticated
  using (status = 'published');
create policy asset_media_public_read on public.asset_media for select to anon, authenticated
  using (exists (select 1 from public.assets a where a.id = asset_id and a.status = 'published'));

-- Pools: the raw table is admin-only; the public reads the redacting view.
create policy pools_admin_read on public.pools for select to authenticated using (public.is_admin());
grant select on public.pools_public to anon, authenticated;

-- Public documents of published, unlocked pools only.
create policy documents_public_read on public.pool_documents for select to anon, authenticated
  using (
    visibility = 'public'
    and exists (
      select 1 from public.pools p join public.assets a on a.id = p.asset_id
      where p.id = pool_id and p.published and a.status = 'published'
        and (case when p.unlock_at is not null then p.unlock_at <= now() else p.status <> 'LOCKED' end)
    )
  );

-- Onchain events are public data.
create policy pool_events_public_read on public.pool_events for select to anon, authenticated using (true);

-- Wallet-owned rows (requires a JWT carrying a wallet_address claim). The Oasis app itself
-- verifies wallet signatures (SIWE) server-side and writes with the service role.
create policy watchlists_owner_read on public.watchlists for select to authenticated
  using (wallet_address = public.request_wallet());
create policy watchlists_owner_insert on public.watchlists for insert to authenticated
  with check (wallet_address = public.request_wallet());
create policy watchlists_owner_delete on public.watchlists for delete to authenticated
  using (wallet_address = public.request_wallet());
create policy activity_owner_read on public.activity for select to authenticated
  using (wallet_address = public.request_wallet());

-- Reservations: never public unless approved AND the feature is enabled.
create policy reservations_public_approved on public.offchain_reservations for select to anon, authenticated
  using (
    status = 'approved'
    and exists (select 1 from public.app_settings s where s.key = 'offchain_reservations_enabled' and s.value = 'true'::jsonb)
  );

-- Admin-only writes (when using a wallet-bearing JWT; the app uses the service role).
create policy assets_admin_all on public.assets for all to authenticated
  using (public.is_admin()) with check (public.is_admin());
create policy asset_media_admin_all on public.asset_media for all to authenticated
  using (public.is_admin()) with check (public.is_admin());
create policy pools_admin_write on public.pools for all to authenticated
  using (public.is_admin()) with check (public.is_admin());
create policy documents_admin_all on public.pool_documents for all to authenticated
  using (public.is_admin()) with check (public.is_admin());
create policy reservations_admin_all on public.offchain_reservations for all to authenticated
  using (public.is_admin()) with check (public.is_admin());

-- indexer_cursors, app_settings (writes), admin_audit_log, admin_wallets:
-- no policies => only the service role can access them.

revoke all on public.pools from anon;
