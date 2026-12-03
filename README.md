# Oasis × Elysium

**Rare assets. Clear pools. Onchain ownership.**

Oasis turns curated physical assets (luxury watches, rare sneakers, designer bags and collectibles) into fractional pools on **Elysium**, Kinetiq's EVM L2. A user discovers an asset, inspects its pool, connects an EVM wallet, contributes HYPE to the pool contract, and tracks their position from a wallet-native portfolio.

> Built on Elysium. Oasis is not an official Elysium or Kinetiq product or partner.

---

## Architecture

```
┌──────────────────────────── Next.js 16 (App Router, TypeScript strict) ───────────────────────────┐
│ Pages (server)          /  /drops  /drops/[slug]  /portfolio  /about  /how-it-works  /docs        │
│                         /elysium  /risk  /terms  /privacy  /admin  sitemap  robots  OG image      │
│ Client (wagmi v2 + viem + TanStack Query)                                                         │
│   wallet connect · Elysium switch/add · HYPE balance · contract reads (Multicall3) · contribute   │
│   · claimRefund · SIWE sessions · watchlist                                                       │
│ API routes                                                                                        │
│   /api/auth/*  (SIWE nonce/verify/session/logout)   /api/watchlist   /api/portfolio/activity      │
│   /api/price/hype   /api/eligibility   /api/indexer/run (cron)   /api/admin/* (allowlisted)       │
└───────────────┬───────────────────────────────────────────────┬───────────────────────────────────┘
                │ metadata, media, docs, watchlists, indexed      │ source of truth for money
                ▼ events (service role, server only)              ▼
        Supabase (Postgres + RLS + Storage)              Elysium (chain 99901)
        assets · asset_media · pools · pool_documents    OasisPoolFactory → OasisPool (one per asset)
        watchlists · activity · pool_events               contribute() / finalize() / cancel() /
        indexer_cursors · offchain_reservations           claimRefund()  ·  events
                ▲                                                  │
                └──────── indexer (viem getLogs, idempotent) ◄─────┘
```

**Single source of truth.**

| Data | Source |
| --- | --- |
| Contributions, totals, pool state, refunds, finalization | **Pool contract** (read live via wagmi, indexed for history) |
| Asset metadata, imagery, documents, custody, editorial status, watchlists | **Database** |
| What the user sees | Database metadata **overlaid** with contract values. Chain state always wins. |

Status resolution is in `src/lib/pools/status.ts`. Locked drops stay locked until `unlockAt`. With a contract attached, the contract phase is authoritative. Without one, a pool can never appear live or funded; the database enforces this too with a check constraint.

### Repository layout

```
src/
  app/                      routes + API handlers
  components/{layout,home,pools,wallet,portfolio,admin,ui,content,brand}
  content/                  genesis editorial catalog (no financial figures) + shared copy
  lib/
    chains/elysium.ts       ← the only place network config lives
    contracts/              ABIs (generated from Foundry) + event ABIs
    pools/                  types, status derivation, bigint math, locked-drop redaction
    wallet/                 wagmi config, human-readable errors
    indexer/                log decoding + idempotent runner
    pricing/hype.ts         getHypeUsdPrice() (real source, cached, fails closed)
    eligibility/            jurisdiction / allowlist hooks (disabled by default)
    server/                 env, store (Supabase | local JSON | read-only catalog), SIWE sessions,
                            rate limiting, admin validation, onchain reads
contracts/                  Foundry: src/, test/, script/
supabase/                   migrations/ + seed.sql (generated)
scripts/                    local-chain, indexer, export-abi, generate-seed, validate-migrations,
                            generate-illustrations
tests/unit/                 Vitest
e2e/                        Playwright (real contracts on a local 99901 chain)
```

---

## Elysium network

| | |
| --- | --- |
| Network | Elysium |
| Chain ID | `99901` (`0x1863d`) |
| Gas / native | HYPE, 18 decimals |
| RPC | `https://rpc.elysium.kinetiq.xyz` |
| Explorer | `https://elysium.kinetiq.xyz` |
| Stack | EVM, Arbitrum Orbit / Nitro, settling to HyperEVM |
| Multicall3 | `0xcA11bde05977b3631167028862bE2a173976CA11` (bytecode verified on Elysium) |

Not the older Vulcan Forged "Elysium" (1338/1339, LAVA). The app throws at startup if `NEXT_PUBLIC_CHAIN_ID` is not `99901`, and a unit test fails if `rpc.elysiumchain.tech` appears anywhere.

To swap RPCs (e.g. Alchemy or a private provider), set `NEXT_PUBLIC_ELYSIUM_RPC_URL` for the browser and/or `ELYSIUM_RPC_URL_SERVER` for the server (indexer and SIWE verification). `wallet_addEthereumChain` always advertises the public RPC, so a private URL is never pushed into users' wallets.

---

## Install & run locally

Requires Node 20+, pnpm, and [Foundry](https://book.getfoundry.sh/) (`forge`, `anvil`, `cast`).

```bash
git submodule update --init --recursive
```

```bash
pnpm install
```

```bash
cp .env.example .env.local
```

```bash
pnpm dev
```

With no Supabase configured, development uses a local JSON store (`.data/oasis-local.json`) seeded from the Genesis catalog. All four pools render. The Rolex shows **Upcoming** because no contract is attached yet.

### Full local stack with real contracts (recommended)

```bash
pnpm contracts:build && pnpm local:chain
```

This starts Anvil **with chain ID 99901**, installs Multicall3, deploys the factory plus a Rolex pool (target 100 HYPE, min 0.1, wallet cap 40), and attaches it to the local store as LIVE. Then, in a second terminal:

```bash
NEXT_PUBLIC_ELYSIUM_RPC_URL=http://127.0.0.1:8545 ADMIN_WALLETS=0xf39Fd6e51aad88F6F4ce6aB8827279cffFb92266 pnpm dev
```

Import an Anvil dev account into a **browser wallet profile used only for testing**, add network `http://127.0.0.1:8545` / chain 99901, and you can contribute, refund and see your portfolio for real.

---

## Environment variables

See `.env.example` for the full annotated list.

| Variable | Where | Purpose |
| --- | --- | --- |
| `NEXT_PUBLIC_APP_URL` | public | Canonical URL (metadata, sitemap, WalletConnect) |
| `NEXT_PUBLIC_CHAIN_ID` | public | Must be `99901` |
| `NEXT_PUBLIC_ELYSIUM_RPC_URL` / `NEXT_PUBLIC_ELYSIUM_EXPLORER` | public | Network endpoints |
| `ELYSIUM_RPC_URL_SERVER` | server | Optional private RPC for indexer and SIWE |
| `NEXT_PUBLIC_WALLETCONNECT_PROJECT_ID` | public | Enables WalletConnect (hidden when empty) |
| `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY` | public | Supabase project |
| `SUPABASE_SERVICE_ROLE_KEY` | **server only** | All DB writes. Never `NEXT_PUBLIC_` |
| `SUPABASE_MEDIA_BUCKET` | server | Storage bucket for asset photos (`asset-media`) |
| `SESSION_SECRET` | **server only** | ≥32 random bytes. Required in production for SIWE sessions (watchlist, admin) |
| `ADMIN_WALLETS` | server | Comma-separated admin allowlist |
| `INDEXER_SECRET` (or `CRON_SECRET`) | server | Bearer token for `/api/indexer/run` |
| `INDEXER_BLOCK_RANGE`, `INDEXER_CONFIRMATIONS` | server | Indexer tuning |
| `NEXT_PUBLIC_X_URL` | public | X / Twitter link in the header (hidden when empty) |
| `NEXT_PUBLIC_OASIS_TOKEN_ADDRESS` | public | Optional token module (hidden when empty) |
| `HYPE_PRICE_API_URL` | server | Empty = CoinGecko; `disabled` hides USD estimates |
| `OASIS_ELIGIBILITY_CONFIG` | server | JSON eligibility rules (disabled when empty) |
| `OASIS_LOCAL_STORE` | server | Local JSON store (dev/e2e). Refused in production unless set to `true` |
| `DEPLOYER_PRIVATE_KEY`, `ELYSIUM_RPC_URL`, `TREASURY_ADDRESS`, `FACTORY_ADMIN`, `POOL_ADMIN` | deploy tooling | Foundry only |

> ⚠️ `DEPLOYER_PRIVATE_KEY` is for deployment tooling only. It must **never** be prefixed with `NEXT_PUBLIC_` and is never read by the web app. Prefer an encrypted keystore (`cast wallet import`) or a hardware wallet. A unit test fails the build if any `NEXT_PUBLIC_*PRIVATE_KEY|SERVICE_ROLE|SECRET` appears in source.

---

## Database (Supabase)

1. Create a Supabase project.
2. Apply the migrations and seed:
   ```bash
   supabase link --project-ref <ref>
   ```
   ```bash
   supabase db push
   ```
   ```bash
   psql "$SUPABASE_DB_URL" -f supabase/seed.sql
   ```
   (Or paste `supabase/migrations/*.sql`, then `supabase/seed.sql`, into the SQL editor in order.)
3. Add admin wallets to `public.admin_wallets` (lower-case) if you plan to use wallet-JWT RLS directly. The app itself authorises admins via `ADMIN_WALLETS`.
4. Set `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY` and `SUPABASE_SERVICE_ROLE_KEY`.

Validate migrations locally against real Postgres (PGlite) without a Supabase project:

```bash
pnpm db:validate
```

**Schema highlights.** All amounts are `numeric(78,0)` base units (uint256-safe). `chain_id` is constrained to `99901`. A pool cannot be `LIVE/FUNDED/SETTLING/ACTIVE/EXITED` without a `contract_address`. A `public` document must have a URL. `pool_events` is keyed by `(chain_id, contract_address, tx_hash, log_index)` for idempotent indexing. `offchain_reservations` is disabled by default and only publicly readable when approved and the feature flag is on.

**RLS.** Public can read published assets and media, the redacting `pools_public` view (locked drops expose no target, minimum, contract or window), public documents of unlocked pools, and onchain events. Watchlists and activity are owner-only via a `wallet_address` JWT claim. Everything else is admin or service-role only. The app verifies wallets with SIWE server-side and uses the service role from the server only.

The seed is generated from `src/content/genesis.ts` (`pnpm tsx scripts/generate-seed.ts`). It contains editorial metadata only, with **no financial figures**.

---

## Smart contracts (Foundry)

```
contracts/src/OasisPoolFactory.sol      deploys + registers pools (POOL_CREATOR_ROLE)
contracts/src/OasisPool.sol             one pool: contribute · finalize · cancel · claimRefund
contracts/src/interfaces/IOasisPool.sol config struct, events, errors, views
contracts/src/pq/WotsPlus.sol           WOTS+ (w=16) one-time signature + Merkle key-book verifier
contracts/src/pq/QuantumShield.sol      per-account shield: key books, used-leaf bitmap, rotation, unshield timelock
```

**OasisPool:** Solidity 0.8.28, OpenZeppelin 5.6.1 (`AccessControl`, `Pausable`, `ReentrancyGuard`, `SafeERC20`). It is non-upgradeable, with no `delegatecall`, no arbitrary calls, and no `receive`/`fallback`, so plain transfers revert. The settlement treasury is immutable (use a Safe).

- `contribute()` (native HYPE): requires the pool live and inside its window, ≥ minimum (a final fill below the minimum is allowed only if it exactly completes the pool), ≤ remaining capacity, and ≤ the optional per-wallet cap.
- `contributeToken(amount)`: ERC-20 path for future pools. Records the amount actually received.
- `finalize()` (operator): only when exactly funded and before the settlement deadline. Sends funds to the treasury.
- `cancel()` (operator): opens refunds.
- `claimRefund()`: available when cancelled, **expired underfunded**, or **funded but not finalized by the settlement deadline**. No operator action is needed for the last two. **Refunds cannot be paused.**
- `migratePosition(to)`: moves a whole unshielded position to a fresh address. It only works if the pool was created with `positionMigration = true` (immutable; default **false** in `CreatePool`, since it makes positions transferable).
- **Quantum Shield** (see below): `registerQuantumKey`, `claimRefundShielded`, `migratePositionShielded`, `vetoUnshield`, `requestUnshield`/`completeUnshield`.
- Views: `phase()`, `refundsAvailable()`, `shareOf(account)` (1e18 = 100%), `remainingCapacity()`, `isShielded(account)`, `quantumDigest(...)`.

```bash
pnpm contracts:build
```

```bash
pnpm contracts:test
```

```bash
pnpm abi:export
```

The test suite has 79 tests, including 27 for the Quantum Shield (tampered destination or rotation target, leaf reuse, wrong kit, swapped leaf index, tampered signature words, action mismatch, malformed Merkle paths, rotation, veto, timelock, migration carrying the book, fuzzing, and a TypeScript ↔ Solidity fixture that verifies a browser-made signature onchain). The rest cover: minimum, wallet cap, exact cap, over-cap, final fill, before start, after end, paused, cancel and refund, double refund, expired refunds, settlement deadline, finalize, accounting with multiple contributors, zero contribution, unauthorized calls, reentrancy (refund and treasury), events, ERC-20 incl. fee-on-transfer, factory, fuzzing, and **invariants** (`totalContributed <= poolTarget`, balance backs contributions, Σ positions = total).

### Deployment (never automatic)

**Live on Elysium (chain 99901):**

| Contract | Address | Block | Tx |
|---|---|---|---|
| `OasisPoolFactory` | `0x29FA12274E8307a93A9989361f06db9ab69CaCac` | 16466960 | `0x9144900e6f92b5bdd6d6107c2b12fefe30ec8991faeba809be1aa160b2c176f7` |

Admin (`DEFAULT_ADMIN_ROLE` + `POOL_CREATOR_ROLE`): `0x5AcC33640Ba24a23f0e5eC1D509b277Efb72EEdd` (an EOA; move roles to a Safe with `grantRole` then `renounceRole`). Runtime bytecode matches this repo's build. No pools created yet. **Unaudited.**


The scripts abort unless connected to chain **99901**. Broadcasting to Elysium additionally requires `CONFIRM_ELYSIUM_MAINNET=I_UNDERSTAND`. Run without `--broadcast` first: forge simulates and prints the deployer, chain ID, admin, treasury, target, minimum and resulting addresses.

```bash
cast wallet import oasis-deployer --interactive
```

```bash
cd contracts && FACTORY_ADMIN=0xYourSafe forge script script/DeployFactory.s.sol --rpc-url elysium --account oasis-deployer
```

```bash
cd contracts && CONFIRM_ELYSIUM_MAINNET=I_UNDERSTAND FACTORY_ADMIN=0xYourSafe forge script script/DeployFactory.s.sol --rpc-url elysium --account oasis-deployer --broadcast
```

(`ELYSIUM_RPC_URL` must be set; `--rpc-url elysium` reads it.) `FACTORY_ADMIN` receives the creator role, so either run `CreatePool` from that Safe or grant `POOL_CREATOR_ROLE` to the deployer.

**Create a pool.** All values come from env; nothing financial is hardcoded:

```bash
cd contracts && FACTORY_ADDRESS=0x... ASSET_SLUG=rolex-daytona-panda POOL_NAME="Rolex Daytona Panda" POOL_TARGET_WEI=... MIN_CONTRIBUTION_WEI=... MAX_CONTRIBUTION_WEI=0 START_TIME=... END_TIME=... SETTLEMENT_WINDOW=2592000 TREASURY_ADDRESS=0xSafe POOL_ADMIN=0xSafe forge script script/CreatePool.s.sol --rpc-url elysium --account oasis-deployer
```

Re-run with `CONFIRM_ELYSIUM_MAINNET=I_UNDERSTAND ... --broadcast` once the printout is correct. Note the **pool address** and **deployment block** it prints.

### Connecting a deployed pool to the frontend

1. Open `/admin`, connect an `ADMIN_WALLETS` wallet and sign in (SIWE, no gas).
2. **Pools → Edit**, then paste the pool contract address and deployment block.
3. On save the server verifies there is code at the address and that `assetId == keccak256(slug)`. A contract created for a different asset is rejected.
4. From then on, target, minimum, window, progress and status come from the contract. Set the editorial status to LIVE if you like, but the contract phase is what users see.

---

## Quantum Shield (post-quantum protection for positions)

**Why:** EVM wallets, Elysium included, sign with secp256k1 ECDSA. A large enough quantum computer could derive a private key from an exposed public key. No such machine is publicly known today, but the industry is now moving toward migration.

**What it does:** a holder binds their position to a **key book**: a Merkle tree of 64 **WOTS+ one-time keys** (Winternitz, w = 16, 67 keccak-256 chains, no elliptic curves). Only the root and a public seed go onchain. Once shielded:

- `claimRefund()` and `migratePosition()` revert for that account. Refunds and moves need a WOTS+ signature plus Merkle path over `quantumDigest(action, account, to, epoch, leafIndex, extra)`, which binds the chain, pool, action, destination, book epoch and key index, so it can't be front-run or replayed.
- Each use burns one leaf in a per-epoch bitmap; a leaf can never sign twice.
- `rotateQuantumKeyset(...)` (itself WOTS+-signed, `extra = keccak256(abi.encode(newRoot, newPubSeed, newHeight))`) moves to the next book. Every epoch's book derives from the same kit, so the user saves one kit forever.
- **Lost kit:** the wallet can `requestUnshield()`, which completes after **7 days**. Any valid quantum signature or `vetoUnshield()` cancels it, so an attacker with only the ECDSA key can't quietly strip the shield.
- A shielded migration carries the shield (book, epoch and used leaves) to the new address.

**Key handling:** the 32-byte seed is generated with the browser CSPRNG and encoded as a checksummed kit (`OQS1-…`). It is never sent to the server or persisted. Per pool, epoch, leaf and chain, secrets derive as `keccak256(SK_TAG ‖ seed ‖ pool ‖ epoch ‖ leaf ‖ chain)` and the public seed as `keccak256(PUBSEED_TAG ‖ seed ‖ pool ‖ epoch)` (`src/lib/pq/wots.ts`, mirrored by `contracts/test/helpers/WotsSigner.sol` and pinned by a cross-language fixture, `contracts/test/fixtures/wots.json`, regenerated with `pnpm tsx scripts/generate-wots-fixture.ts`). Deriving a 64-key book takes a fraction of a second in the browser. It must not be derived from a wallet signature, because an ECDSA-capable attacker could reproduce that.

**UX:** Portfolio → Quantum Shield (status, wallet-exposure check, enable, lost-kit unshield); `/quantum` (explainer and recovery console that works from any wallet). The pool card routes shielded holders to the kit flow when refunds open. The homepage carries a "New" announcement.

**Limits, stated in the product:** it protects Oasis positions only, not other wallet assets and not Elysium itself. A shielded action carries about 2.5 KB of signature data and costs roughly 245–315k gas (refund ≈ 250k, move ≈ 315k, rotate ≈ 215k, veto ≈ 185k, register ≈ 93k; from `forge test --gas-report`). The design is our own implementation of the standard WOTS+ / Merkle construction. **It needs an independent audit before mainnet funds.**

---

## Design system

Dark market environment, editorial serif (Instrument Serif), terminal-grade data (Geist / Geist Mono).

- **Tokens:** `src/styles/tokens.css` is the only place colours, radii, shadows and motion live. Mint means live, confirmed or Elysium; bronze means luxury or upcoming.
- **Market components:** `src/components/market/`, including `MarketTicker`, `EditorialHero`, `FeaturedLot`, `MarketMetrics`, `GenesisCarousel`, `PoolMarketTable`, `MarketActivity`, `AssetSpotlight`, `AssetLifecycle`, `NetworkPanel`, `AssetCard` and `PoolProgress`. The status system (`StatusBadge`) and locked-lot veil live in `src/components/pools/pool-visuals.tsx`.
- **Numbers:** every figure goes through `src/lib/pools/figures.ts`. Contract values win, and anything unknown renders as `—`.
- **Atmosphere art:** original SVG environments (vault gallery, colonnade) from `scripts/generate-atmosphere.ts`.

## Product photography

The Genesis lots ship with studio illustrations, labelled as such. To use real photographs of the actual assets:

1. Put the files in `public/assets/genesis/photos/<slug>/`, ordered by name: `01-front.jpg`, `02-dial.jpg`, and so on.
2. Run the sync. Photos replace the illustrations everywhere.
   ```bash
   pnpm photos:sync
   ```
3. In production with Supabase, upload through **/admin → Images** instead.

Only publish images you own or are licensed to use. Retailer and press photos of these models are copyrighted.

## Official Elysium logo

`public/brand/elysium/` holds Kinetiq's official Elysium logomarks, copied unmodified from `kinetiq.xyz/assets/brand/elysium/`. `SOURCE.md` records the provenance.

- `elysium-logomark.svg`: the light mark for dark surfaces. It appears in badges, the network indicator, the ticker, the network panel, the market table, pool pages, the wallet menu and the footer.
- `elysium-logomark-colorized.svg`: used on the `/elysium` hero and the homepage "Built for Elysium" section.

`next.config.ts` detects both files at build time. If they are removed, the UI falls back to the text badge. Follow Kinetiq's brand guidelines (https://kinetiq.xyz/brand): no recolouring, distortion or redrawing.

---

## Indexer

`src/lib/indexer` polls `Contribution`, `PoolFinalized`, `PoolCancelled`, `RefundClaimed`, `PositionMigrated` and `QuantumKeyRegistered` with `viem.getLogs` from each pool's deployment block. It is idempotent (unique `(chain, contract, tx, logIndex)`), the cursor only advances after a range is stored, and it waits `INDEXER_CONFIRMATIONS` blocks.

- **Cron:** `vercel.json` calls `/api/indexer/run` every minute (`Authorization: Bearer $CRON_SECRET`/`$INDEXER_SECRET`). Per-minute cron needs a paid Vercel plan.
- **Worker:**
  ```bash
  pnpm indexer
  ```
  Add `--once` for a single pass.
- **On demand:** the portfolio activity endpoint runs a bounded incremental pass so a fresh contribution shows up immediately.

The tables mirror what a subgraph or Substreams sink would write, so you can switch to The Graph later without frontend changes.

---

## Testing

```bash
pnpm typecheck
```

```bash
pnpm lint
```

```bash
pnpm test
```

```bash
pnpm contracts:test
```

```bash
pnpm db:validate
```

```bash
pnpm build
```

```bash
PW_CHANNEL=chrome pnpm test:e2e
```

`pnpm check` runs everything except E2E. The E2E suite builds the app for production, starts Anvil (chain 99901) on :8546, deploys the real contracts, and runs the app with wagmi's mock connector backed by Anvil's unlocked dev account. It covers: home, drops filters and search, locked redaction, connect → wrong network → **Switch to Elysium** → validation → **real `contribute()` transaction** (pending, then confirmed, with explorer link) → contract state refresh → portfolio position and activity → SIWE watchlist → disconnect clears state → reconnect restores it → **Quantum Shield** (enable with a kit, reject a wrong kit, move the position to a fresh wallet using only the kit, verified onchain) → admin gating and chain-truth enforcement. Omit `PW_CHANNEL=chrome` after `pnpm exec playwright install chromium`.

---

## Production deployment (Vercel or any Node host)

1. Supabase project with migrations and seed applied, plus the `asset-media` bucket (created by migration).
2. Contracts deployed and pools attached in `/admin` (see above).
3. Set env vars. Required in production: `NEXT_PUBLIC_APP_URL`, Supabase (3), `SESSION_SECRET`, `ADMIN_WALLETS`, `INDEXER_SECRET` or `CRON_SECRET`. Recommended: `NEXT_PUBLIC_WALLETCONNECT_PROJECT_ID`, `NEXT_PUBLIC_X_URL`, `ELYSIUM_RPC_URL_SERVER` (private RPC).
4. `pnpm build && pnpm start`, or push to Vercel.
5. Replace the Genesis studio illustrations with real photography via **Admin → Images**, and publish documents as they become available.

Without Supabase, production still renders the Genesis catalog read-only. Watchlists, admin edits and indexing return a clear "requires a database" response, and nothing is faked.

---

## Security checklist

- [x] No private keys in the app. Deploy scripts take signer flags (`--account`/`--ledger`).
- [x] Service-role key and session secret are server-only (`server-only` imports + unit test).
- [x] Contributions go to the pool contract only. Funds leave only via `finalize()` to an immutable treasury or `claimRefund()` to the contributor.
- [x] ReentrancyGuard, Pausable (contributions only), AccessControl, caps, windows, settlement deadline, no upgradeability or delegatecall.
- [x] Simulate before sending. Bigint math everywhere (`parseUnits`/`formatUnits`). No floats for money.
- [x] SIWE (EIP-4361) with single-use nonce, domain and chain binding, ERC-1271/6492-aware verification, httpOnly cookies.
- [x] Admin APIs require an allowlisted wallet session. Same-origin checks on mutations. Zod validation and sanitisation. Rate limiting (in-memory; use a shared store such as Upstash on multi-instance deployments).
- [x] Uploads: magic-byte sniffing, 10MB limit, image types only.
- [x] CSP, HSTS, X-Frame-Options DENY, nosniff, Referrer-Policy, Permissions-Policy.
- [x] RLS on every table. The public view redacts locked drops in the database itself.
- [x] Locked drop data is redacted server-side, so it is never in page source.
- [ ] Independent smart-contract audit before mainnet funds.
- [ ] Safe multisigs for `FACTORY_ADMIN`, `POOL_ADMIN`, `TREASURY_ADDRESS`.

---

## Still required from the business (not fabricated here)

- **Legal / regulatory:** structure of the fractional interest, jurisdictional analysis, any registration or exemption, KYC/AML requirements, final Terms and Privacy Policy (current pages are marked as drafts). Eligibility controls exist but are disabled.
- **Custody:** custodian name, agreement, insurance (if any) and references. The UI says custody details will be published before settlement until you provide them.
- **Authentication & documents:** authentication and condition reports, invoices and custody records (with file hashes) for each asset.
- **Real asset photography** to replace the studio illustrations.
- **Pool economics:** target, minimum, wallet cap, window and settlement window per pool, plus exit/resale terms.
- **Safe multisig addresses** for treasury and admin roles, and a funded deployer.
- **Brand assets:** an official Elysium logo (only if you have the right to use it; a text badge is used meanwhile), the X handle, and the domain.
- **Optional:** WalletConnect project ID, private RPC, `$OASIS` token address (token UI stays hidden without it).
