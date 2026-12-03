import type { Metadata } from "next";
import Link from "next/link";
import type { ReactNode } from "react";
import { AssetLifecycle } from "@/components/market/editorial-sections";
import { ELYSIUM_CHAIN_ID } from "@/lib/chains/elysium";

export const metadata: Metadata = {
  title: "Docs",
  description: "How Oasis pools, contributions, portfolios, wallets, custody and refunds work on Elysium.",
  alternates: { canonical: "/docs" },
};

const SECTIONS = [
  ["overview", "Overview"],
  ["pools", "Pools"],
  ["contributing", "Contributing"],
  ["portfolio", "Portfolio"],
  ["wallets", "Wallets"],
  ["elysium", "Elysium"],
  ["authentication", "Authentication"],
  ["custody", "Custody"],
  ["lifecycle", "Pool lifecycle"],
  ["refunds", "Refunds"],
  ["quantum", "Quantum Shield"],
  ["risks", "Risks"],
] as const;

function Doc({ id, title, children }: { id: string; title: string; children: ReactNode }) {
  return (
    <section id={id} aria-labelledby={`${id}-h`} className="scroll-mt-24 border-b border-line py-10 first:pt-0 last:border-0">
      <h2 id={`${id}-h`} className="font-display text-[28px] leading-tight font-[560]">
        {title}
      </h2>
      <div className="mt-4 space-y-4 text-[15px] leading-relaxed text-muted-strong">{children}</div>
    </section>
  );
}

function Facts({ items }: { items: [string, string][] }) {
  return (
    <dl className="grid gap-2 sm:grid-cols-2">
      {items.map(([k, v]) => (
        <div key={k} className="rounded-2xl border border-line bg-surface px-4 py-3">
          <dt className="text-[10.5px] font-semibold tracking-[0.12em] text-muted uppercase">{k}</dt>
          <dd className="mt-1 text-[14px] font-medium text-foreground">{v}</dd>
        </div>
      ))}
    </dl>
  );
}

function FlowDiagram() {
  const nodes = ["Your wallet", "Pool contract", "Settlement multisig"];
  return (
    <figure className="on-dark rounded-[24px] bg-elevated p-6 text-white">
      <div className="flex flex-col items-stretch gap-3 sm:flex-row sm:items-center">
        {nodes.map((n, i) => (
          <div key={n} className="flex flex-1 items-center gap-3">
            <div className="flex-1 rounded-2xl border border-dark-line bg-white/[0.04] px-4 py-3 text-center text-[14px] font-medium">{n}</div>
            {i < nodes.length - 1 && <span className="text-elysium" aria-hidden>→</span>}
          </div>
        ))}
      </div>
      <figcaption className="mt-4 text-[12.5px] text-dark-muted">
        Contributions are held by the pool contract. Funds move to the settlement multisig only when a fully funded pool
        is finalized; otherwise contributors can reclaim them.
      </figcaption>
    </figure>
  );
}

export default function DocsPage() {
  return (
    <div className="container-oasis pt-8 sm:pt-12">
      <div className="eyebrow">Documentation</div>
      <h1 className="mt-3 font-display text-[44px] leading-none font-[580] sm:text-[56px]">Oasis docs</h1>
      <p className="mt-4 max-w-2xl text-[16px] text-muted-strong">Short, practical answers. No walls of text.</p>

      <nav aria-label="Docs sections" className="-mx-4 mt-8 overflow-x-auto px-4 lg:hidden">
        <ul className="flex gap-1.5 pb-1">
          {SECTIONS.map(([id, label]) => (
            <li key={id}>
              <a href={`#${id}`} className="inline-flex h-8 items-center rounded-full bg-white/[0.05] px-3.5 text-[13px] font-medium whitespace-nowrap">
                {label}
              </a>
            </li>
          ))}
        </ul>
      </nav>

      <div className="mt-10 grid gap-12 lg:grid-cols-[220px_minmax(0,1fr)]">
        <nav aria-label="Docs sections" className="hidden lg:block">
          <ul className="sticky top-24 space-y-0.5 border-l border-line">
            {SECTIONS.map(([id, label]) => (
              <li key={id}>
                <a href={`#${id}`} className="-ml-px block border-l border-transparent py-1.5 pl-4 text-[14px] text-muted-strong hover:border-foreground hover:text-foreground">
                  {label}
                </a>
              </li>
            ))}
          </ul>
        </nav>

        <div className="max-w-3xl">
          <Doc id="overview" title="Overview">
            <p>
              Oasis turns curated physical assets — watches, sneakers, bags and collectibles — into fractional pools on
              Elysium. Each pool is its own smart contract with a fixed target.
            </p>
            <FlowDiagram />
          </Doc>
          <Doc id="pools" title="Pools">
            <Facts
              items={[
                ["Target", "Fixed amount the pool must reach to finalize"],
                ["Minimum entry", "Smallest single contribution accepted"],
                ["Per-wallet limit", "Optional cap per wallet"],
                ["Window", "Start and end time enforced by the contract"],
              ]}
            />
            <p>
              Pool figures on Oasis are read from the contract. Before a contract exists, a pool shows as{" "}
              <strong className="text-foreground">Upcoming</strong> and cannot accept contributions. Locked drops reveal
              their details automatically at their unlock time.
            </p>
          </Doc>
          <Doc id="contributing" title="Contributing">
            <ol className="list-decimal space-y-1.5 pl-5">
              <li>Connect a wallet and switch to Elysium (chain {ELYSIUM_CHAIN_ID}).</li>
              <li>Enter an amount in HYPE — at least the minimum, within the remaining capacity.</li>
              <li>Confirm the transaction in your wallet. You will see the transaction hash and an explorer link.</li>
              <li>Once confirmed, your position updates from the contract.</li>
            </ol>
            <p>Keep a little HYPE aside for gas.</p>
          </Doc>
          <Doc id="portfolio" title="Portfolio">
            <p>
              Your portfolio reads <code className="rounded bg-white/5 px-1">contributionOf(wallet)</code> from each pool
              contract. Before finalization you see an <em>estimated pool share</em> (your contribution ÷ total
              contributed). After finalization it becomes your <em>pool share</em> (your contribution ÷ finalized total).
            </p>
          </Doc>
          <Doc id="wallets" title="Wallets">
            <p>
              Any EVM wallet works: MetaMask, Rabby and other browser wallets, WalletConnect-compatible mobile wallets
              (when enabled) and Coinbase Wallet. If Elysium is not in your wallet, Oasis offers to add it.
            </p>
            <p>
              Saving a watchlist asks for a one-time signature (Sign-In With Ethereum). It costs no gas and cannot move
              funds.
            </p>
          </Doc>
          <Doc id="elysium" title="Elysium">
            <Facts
              items={[
                ["Chain ID", `${ELYSIUM_CHAIN_ID} (0x1863d)`],
                ["Gas token", "HYPE"],
                ["Explorer", "elysium.kinetiq.xyz"],
                ["Architecture", "EVM · Arbitrum Orbit, settles to HyperEVM"],
              ]}
            />
            <p>
              More on the <Link href="/elysium" className="underline">Elysium page</Link>.
            </p>
          </Doc>
          <Doc id="authentication" title="Authentication">
            <p>
              Each pool lists the authentication report, condition report, purchase invoice and custody record. Every
              document shows one of four states: <strong className="text-foreground">Available</strong>,{" "}
              <strong className="text-foreground">Pending publication</strong>,{" "}
              <strong className="text-foreground">Restricted</strong> or{" "}
              <strong className="text-foreground">Not provided</strong>. Where a file hash is published, you can verify
              the file you receive matches it.
            </p>
          </Doc>
          <Doc id="custody" title="Custody">
            <p>
              Custody status is shown per pool: pending, secured, in transit or released. If no custodian has been
              named yet, the pool says so — custody details are published before settlement.
            </p>
          </Doc>
          <Doc id="lifecycle" title="Pool lifecycle">
            <AssetLifecycle compact />
          </Doc>
          <Doc id="refunds" title="Refunds">
            <p>Refunds are claimed directly from the pool contract with one transaction when a pool is:</p>
            <ul className="list-disc space-y-1.5 pl-5">
              <li>cancelled by the operator,</li>
              <li>closed underfunded after its end time, or</li>
              <li>funded but not finalized before its settlement deadline.</li>
            </ul>
            <p>Refunds cannot be paused by the operator, and each contribution can only be refunded once.</p>
          </Doc>
          <Doc id="quantum" title="Quantum Shield">
            <p>
              Optional protection that binds a pool position to a book of hash-based (WOTS+, keccak-256) post-quantum
              keys as well as your wallet. Once shielded, refunding or moving the position requires a one-time signature
              from your offline recovery kit, bound to the exact action and destination. Each signature burns one of the
              book&apos;s 64 keys; your kit signs a rotation to a fresh book when it runs low.
            </p>
            <Facts
              items={[
                ["Enable", "Portfolio → Quantum Shield → save kit → one transaction per pool"],
                ["Use", "Quantum Shield page → Recovery console, from any wallet"],
                ["Lost kit", "Request unshield from your wallet; completes after 7 days"],
                ["Attacker unshields", "Veto it with your kit within the 7 days"],
                ["Keys", "64 one-time keys per book; rotate to a fresh book with your kit when it runs low"],
              ]}
            />
            <p>
              It protects Oasis positions only, not other assets in your wallet and not Elysium itself.{" "}
              <Link href="/quantum" className="underline">Learn more</Link>.
            </p>
          </Doc>
          <Doc id="risks" title="Risks">
            <p>
              Asset values can decrease. Liquidity and exit timing are not guaranteed. Nothing on Oasis constitutes
              guaranteed returns. Read the full <Link href="/risk" className="underline">risk disclosures</Link>.
            </p>
          </Doc>
        </div>
      </div>
    </div>
  );
}
