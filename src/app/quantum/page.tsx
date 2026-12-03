import type { Metadata } from "next";
import { ContentSection, PageHero } from "@/components/content/page-hero";
import { RecoveryConsole } from "@/components/quantum/recovery-console";
import { ButtonLink } from "@/components/ui/button";
import { AlertIcon, ArrowRight, CheckIcon, ShieldIcon } from "@/components/ui/icons";
import { getPublicPools } from "@/lib/server/catalog";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Quantum Shield",
  description:
    "Protect your Oasis pool positions with hash-based post-quantum keys. Even if a wallet's elliptic-curve key is broken, shielded positions can't be refunded or moved without your recovery kit.",
  alternates: { canonical: "/quantum" },
};

const STEPS = [
  {
    title: "Generate a recovery kit",
    body: "Your browser creates a random 256-bit seed. Oasis never sees it. You save it offline.",
  },
  {
    title: "Register a key book",
    body: "Your kit derives 64 one-time post-quantum keys per pool. One transaction stores only their Merkle root. Nothing secret goes onchain.",
  },
  {
    title: "Wallet key alone is no longer enough",
    body: "Refunding or moving a shielded position now needs a WOTS+ signature from your kit, bound to the exact action and destination.",
  },
  {
    title: "Every key is used once",
    body: "Each signature burns one key from the book, so it can never be replayed. When the book runs low, your kit signs a rotation to the next one.",
  },
];

export default async function QuantumPage({ searchParams }: PageProps<"/quantum">) {
  const pools = await getPublicPools();
  const params = await searchParams;
  const account = typeof params.account === "string" ? params.account : undefined;
  const pool = typeof params.pool === "string" ? params.pool : undefined;

  return (
    <>
      <PageHero
        dark
        eyebrow={
          <span className="inline-flex items-center gap-1.5 text-elysium">
            <ShieldIcon size={13} /> Quantum Shield
          </span>
        }
        title="Post-quantum protection for your pool positions."
        description="Wallets on EVM chains, Elysium included, sign with elliptic-curve keys that a large enough quantum computer could one day break. Quantum Shield binds your Oasis position to a hash-based key as well, so a broken wallet key alone can't take it."
      >
        <div className="flex flex-wrap gap-3">
          <ButtonLink href="/portfolio#quantum" size="lg">
            Shield my positions <ArrowRight size={16} />
          </ButtonLink>
          <ButtonLink href="#recovery" variant="darkOutline" size="lg">
            Recovery console
          </ButtonLink>
        </div>
      </PageHero>

      <ContentSection title="How it works">
        <ol className="grid gap-3 md:grid-cols-2 lg:grid-cols-4">
          {STEPS.map((s, i) => (
            <li key={s.title} className="card p-6">
              <span className="font-display text-[30px] leading-none text-white/15 tabular">{String(i + 1).padStart(2, "0")}</span>
              <h3 className="mt-4 text-[15.5px] font-semibold">{s.title}</h3>
              <p className="mt-1.5 text-[13.5px] leading-relaxed text-muted-strong">{s.body}</p>
            </li>
          ))}
        </ol>
      </ContentSection>

      <ContentSection title="What it does — and doesn't">
        <div className="grid gap-4 md:grid-cols-2">
          <div className="card p-6">
            <h3 className="flex items-center gap-2 text-[16px] font-semibold">
              <CheckIcon size={17} className="text-elysium-ink" /> Protects
            </h3>
            <ul className="mt-3 space-y-2 text-[14px] text-muted-strong">
              <li>Refunds and transfers of your Oasis pool positions, even if your wallet&apos;s ECDSA key is compromised.</li>
              <li>Against front-running: each signature is bound to its destination and next key.</li>
              <li>Against quiet takeovers: a wallet-only unshield takes 7 days and you can veto it with your kit.</li>
            </ul>
          </div>
          <div className="card p-6">
            <h3 className="flex items-center gap-2 text-[16px] font-semibold">
              <AlertIcon size={17} className="text-warn" /> Does not protect
            </h3>
            <ul className="mt-3 space-y-2 text-[14px] text-muted-strong">
              <li>Other tokens or HYPE held directly in your wallet.</li>
              <li>The Elysium network, its bridges or validators. Those depend on network-level upgrades.</li>
              <li>A position if both your wallet key and your recovery kit are compromised.</li>
            </ul>
          </div>
        </div>
        <div className="mt-4 grid gap-4 md:grid-cols-3">
          {[
            ["Cryptography", "WOTS+ one-time signatures (Winternitz, w = 16) over keccak-256, grouped into 64-key Merkle books. Security relies on hash preimage resistance, not elliptic curves, so Shor's algorithm doesn't apply."],
            ["Status", "Shipped as part of the Oasis pool contracts and covered by unit, fuzz and end-to-end tests. Not yet independently audited."],
            ["Cost", "A shielded action verifies a ~2.5 KB signature onchain, roughly 250–315k gas on Elysium. Rotating to a fresh book costs about 215k."],
          ].map(([t, b]) => (
            <div key={t} className="rounded-[22px] border border-line bg-surface-2 p-5">
              <h3 className="text-[14px] font-semibold">{t}</h3>
              <p className="mt-1.5 text-[13px] leading-relaxed text-muted-strong">{b}</p>
            </div>
          ))}
        </div>
      </ContentSection>

      <ContentSection>
        <RecoveryConsole pools={pools} initialAccount={account} initialPool={pool} />
      </ContentSection>
    </>
  );
}
