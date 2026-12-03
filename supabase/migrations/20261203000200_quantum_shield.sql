-- ─────────────────────────────────────────────────────────────────────────────
-- Quantum Shield + position migration
-- Indexes the new pool events and records both sides of a position migration.
-- ─────────────────────────────────────────────────────────────────────────────

alter type public.pool_event_name add value if not exists 'PositionMigrated';
alter type public.pool_event_name add value if not exists 'QuantumKeyRegistered';
alter type public.activity_type add value if not exists 'position_migrated';
alter type public.activity_type add value if not exists 'quantum_shield_enabled';

-- Migration recipient (null for other events).
alter table public.pool_events
  add column if not exists counterparty text check (counterparty ~ '^0x[0-9a-f]{40}$');
create index if not exists pool_events_counterparty_idx on public.pool_events (counterparty, block_number desc);

-- A migration writes one activity row per side, so uniqueness must include the wallet.
drop index if exists public.activity_chain_unique;
create unique index activity_chain_unique on public.activity (tx_hash, log_index, event_type, wallet_address)
  where tx_hash is not null;
