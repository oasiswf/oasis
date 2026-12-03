import type { Metadata } from "next";
import { PortfolioView } from "@/components/portfolio/portfolio-view";
import { getPublicPools } from "@/lib/server/catalog";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Portfolio",
  description: "Your Oasis pool positions, watchlist and onchain activity on Elysium.",
  robots: { index: false, follow: true },
};

export default async function PortfolioPage() {
  const pools = await getPublicPools();
  return <PortfolioView pools={pools} />;
}
