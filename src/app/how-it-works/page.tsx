import type { Metadata } from "next";
import { ContentSection, PageHero } from "@/components/content/page-hero";
import { AssetLifecycle } from "@/components/market/editorial-sections";
import { ButtonLink } from "@/components/ui/button";
import { ArrowRight } from "@/components/ui/icons";

export const metadata: Metadata = {
  title: "How it works",
  description: "How an Oasis pool works — from sourcing and authentication to contribution, custody and a possible exit.",
  alternates: { canonical: "/how-it-works" },
};

const STEPS = [
  { title: "Sourcing", body: "Oasis selects a rare, collectible-grade asset — one drop at a time, never a bulk listing." },
  { title: "Authentication", body: "Provenance, condition and authenticity are assessed. Reports are attached to the pool page when published." },
  { title: "Pool creation", body: "A dedicated pool contract is deployed on Elysium with a fixed target, minimum entry and contribution window." },
  { title: "Contribution", body: "You connect a wallet and contribute HYPE. Funds go to the pool contract — never to an individual's wallet." },
  { title: "Finalization", body: "If the pool reaches its target, the operator finalizes it and the contract releases funds to the settlement multisig." },
  { title: "Custody", body: "The asset is held in documented custody. Custody details are published before settlement." },
  { title: "Ownership tracking", body: "Your proportional pool share is your accepted contribution divided by the finalized pool total — visible in your portfolio." },
  { title: "Possible exit", body: "A future sale may occur under the pool terms. Timing and price are never guaranteed, and an exit may not happen." },
];

export default function HowItWorksPage() {
  return (
    <>
      <PageHero
        eyebrow="How it works"
        title="Discover the drop. Join the pool. Track your position."
        description="A clear process with onchain checkpoints. No crypto jargon required — just a wallet."
      />
      <ContentSection title="The process">
        <ol className="grid gap-3 md:grid-cols-2">
          {STEPS.map((s, i) => (
            <li key={s.title} className="card flex gap-5 p-6">
              <span className="font-display text-[32px] leading-none text-white/15 tabular">{String(i + 1).padStart(2, "0")}</span>
              <div>
                <h3 className="text-[16px] font-semibold">{s.title}</h3>
                <p className="mt-1.5 text-[14px] leading-relaxed text-muted-strong">{s.body}</p>
              </div>
            </li>
          ))}
        </ol>
      </ContentSection>

      <ContentSection title="If a pool does not complete">
        <div className="grid gap-4 md:grid-cols-3">
          {[
            ["Cancelled", "The operator can cancel a pool (for example if authentication fails). Every contributor can then claim a full refund from the contract."],
            ["Underfunded", "If the window closes before the target is reached, refunds open automatically — no operator action needed."],
            ["Not finalized in time", "A funded pool that is not finalized before its settlement deadline also becomes refundable."],
          ].map(([t, b]) => (
            <div key={t} className="card p-6">
              <h3 className="text-[16px] font-semibold">{t}</h3>
              <p className="mt-2 text-[14px] leading-relaxed text-muted-strong">{b}</p>
            </div>
          ))}
        </div>
      </ContentSection>

      <ContentSection title="Lifecycle at a glance">
        <AssetLifecycle compact />
        <div className="mt-10 flex flex-wrap gap-3">
          <ButtonLink href="/drops" size="lg">
            Explore Drops <ArrowRight size={16} />
          </ButtonLink>
          <ButtonLink href="/risk" variant="outline" size="lg">
            Read the risks
          </ButtonLink>
        </div>
      </ContentSection>
    </>
  );
}
