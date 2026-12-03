import type { Metadata } from "next";
import { ContentSection, PageHero } from "@/components/content/page-hero";
import { AlertIcon } from "@/components/ui/icons";
import { RISKS } from "@/content/copy";

export const metadata: Metadata = {
  title: "Risk disclosures",
  description: "The risks of participating in fractional real-world-asset pools on Oasis.",
  alternates: { canonical: "/risk" },
};

export default function RiskPage() {
  return (
    <>
      <PageHero
        eyebrow="Risk"
        title="Understand the risks before you participate."
        description="Fractional participation in real-world assets carries real risk. Read this page in full."
      />
      <ContentSection>
        <div className="rounded-[24px] border border-[rgba(138,90,0,0.2)] bg-warn-soft p-6 sm:p-8">
          <h2 className="flex items-center gap-2 text-[17px] font-semibold text-warn">
            <AlertIcon size={18} /> In plain terms
          </h2>
          <ul className="mt-4 grid gap-2 text-[15px] font-medium text-foreground sm:grid-cols-2">
            <li>• Asset values can decrease.</li>
            <li>• Liquidity is not guaranteed.</li>
            <li>• Exit timing is not guaranteed.</li>
            <li>• Nothing on Oasis constitutes guaranteed returns.</li>
          </ul>
        </div>
      </ContentSection>
      <ContentSection title="Risk factors">
        <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
          {RISKS.map((r) => (
            <div key={r.title} className="card p-6">
              <h3 className="text-[16px] font-semibold">{r.title}</h3>
              <p className="mt-2 text-[14px] leading-relaxed text-muted-strong">{r.body}</p>
            </div>
          ))}
        </div>
        <p className="mt-8 max-w-3xl text-[13px] leading-relaxed text-muted">
          Oasis has not completed any securities registration, licensing or regulatory approval unless explicitly stated
          for a specific pool. Participation may be restricted in some jurisdictions. Nothing on Oasis is investment, legal
          or tax advice.
        </p>
      </ContentSection>
    </>
  );
}
