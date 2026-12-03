import type { Metadata } from "next";
import { ContentSection, PageHero } from "@/components/content/page-hero";
import { Notice } from "@/components/ui/primitives";

export const metadata: Metadata = {
  title: "Privacy",
  description: "How Oasis handles data.",
  alternates: { canonical: "/privacy" },
};

const ITEMS = [
  ["No account required", "Oasis does not ask for your name, email or password. Your wallet address is your identifier."],
  ["What we store", "If you use the watchlist, we store your wallet address and the pools you saved. A signed-in session is kept in an httpOnly cookie for up to 7 days."],
  ["Public blockchain data", "Contributions, refunds and pool events are public on Elysium by design and are indexed to show your activity."],
  ["Third parties", "Your browser connects to the Elysium RPC, and — when you choose them — to WalletConnect or Coinbase Wallet services. The HYPE/USD estimate is fetched server-side."],
  ["Your choices", "Disconnect at any time. Remove watchlist entries at any time. Onchain records cannot be deleted by anyone."],
];

export default function PrivacyPage() {
  return (
    <>
      <PageHero eyebrow="Legal" title="Privacy" />
      <ContentSection>
        <Notice tone="warn" className="mb-8 max-w-3xl">
          Draft summary pending legal review. A complete privacy policy for the operating entity is required before launch.
        </Notice>
        <div className="grid max-w-4xl gap-4 md:grid-cols-2">
          {ITEMS.map(([t, b]) => (
            <div key={t} className="card p-6">
              <h2 className="text-[16px] font-semibold">{t}</h2>
              <p className="mt-2 text-[14px] leading-relaxed text-muted-strong">{b}</p>
            </div>
          ))}
        </div>
      </ContentSection>
    </>
  );
}
