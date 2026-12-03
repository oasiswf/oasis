import type { Metadata } from "next";
import { ContentSection, PageHero } from "@/components/content/page-hero";
import { Notice } from "@/components/ui/primitives";

export const metadata: Metadata = {
  title: "Terms",
  description: "Oasis terms of use.",
  alternates: { canonical: "/terms" },
};

const CLAUSES = [
  ["Nature of the service", "Oasis provides an interface to independent pool smart contracts on Elysium. Contributions are made by you, from your own wallet, directly to a pool contract."],
  ["No advice", "Nothing on Oasis is investment, legal, tax or financial advice. You are responsible for your own decisions."],
  ["Eligibility", "You are responsible for ensuring participation is lawful where you live. Oasis may restrict access in some jurisdictions."],
  ["Pool terms", "Each pool's specific terms — target, window, settlement and any exit arrangements — govern that pool. Read them before contributing."],
  ["Risk", "Participation involves risk, including total loss of value. See the risk disclosures."],
  ["Smart contracts", "Onchain transactions are generally irreversible. Oasis cannot reverse, cancel or refund a transaction outside the refund paths built into a pool contract."],
  ["Changes", "These terms may be updated. Material changes will be indicated on this page."],
];

export default function TermsPage() {
  return (
    <>
      <PageHero eyebrow="Legal" title="Terms of use" />
      <ContentSection>
        <Notice tone="warn" className="mb-8 max-w-3xl">
          Draft framework pending legal review. These terms must be finalised by qualified counsel for the operating entity
          and the jurisdictions served before public launch.
        </Notice>
        <ol className="max-w-3xl space-y-6">
          {CLAUSES.map(([t, b], i) => (
            <li key={t}>
              <h2 className="text-[17px] font-semibold">
                {i + 1}. {t}
              </h2>
              <p className="mt-1.5 text-[15px] leading-relaxed text-muted-strong">{b}</p>
            </li>
          ))}
        </ol>
      </ContentSection>
    </>
  );
}
