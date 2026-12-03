import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { PoolDetail } from "@/components/pools/pool-detail";
import { ArrowRight } from "@/components/ui/icons";
import { parseEligibilityConfig } from "@/lib/eligibility";
import { getPublicPool } from "@/lib/server/catalog";
import { serverEnv } from "@/lib/server/env";

export const dynamic = "force-dynamic";

export async function generateMetadata({ params }: PageProps<"/drops/[slug]">): Promise<Metadata> {
  const { slug } = await params;
  const pool = await getPublicPool(slug);
  if (!pool) return { title: "Pool not found" };
  const title = `${pool.asset.name} Pool`;
  const description = pool.locked
    ? `${pool.asset.teaser} Locked Genesis drop on Oasis — details unlock at launch.`
    : `${pool.asset.teaser} Fractional RWA pool on Elysium.`;
  return {
    title,
    description,
    alternates: { canonical: `/drops/${pool.slug}` },
    openGraph: { title: `${title} | Oasis`, description, url: `/drops/${pool.slug}` },
    twitter: { card: "summary_large_image", title: `${title} | Oasis`, description },
  };
}

export default async function PoolPage({ params }: PageProps<"/drops/[slug]">) {
  const { slug } = await params;
  const pool = await getPublicPool(slug);
  if (!pool) notFound();

  const eligibilityEnabled = parseEligibilityConfig(serverEnv.eligibilityConfig).enabled;

  return (
    <div className="container-oasis pt-8 pb-10 sm:pt-10">
      <nav aria-label="Breadcrumb" className="terminal mb-8 text-muted">
        <ol className="flex items-center gap-1.5">
          <li>
            <Link href="/pools" className="hover:text-foreground">
              MARKET
            </Link>
          </li>
          <li aria-hidden>
            <ArrowRight size={12} />
          </li>
          <li aria-current="page" className="truncate text-foreground-soft uppercase">
            {pool.asset.name}
          </li>
        </ol>
      </nav>
      <PoolDetail pool={pool} eligibilityEnabled={eligibilityEnabled} />
    </div>
  );
}
