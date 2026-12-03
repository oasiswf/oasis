import type { MetadataRoute } from "next";
import { publicEnv } from "@/lib/env";
import { getPublicPools } from "@/lib/server/catalog";

export const dynamic = "force-dynamic";

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const base = publicEnv.appUrl;
  const pools = await getPublicPools();
  const staticRoutes = ["", "/drops", "/about", "/how-it-works", "/docs", "/elysium", "/risk", "/terms", "/privacy"];
  return [
    ...staticRoutes.map((path) => ({
      url: `${base}${path}`,
      changeFrequency: path === "" || path === "/drops" ? ("daily" as const) : ("monthly" as const),
      priority: path === "" ? 1 : path === "/drops" ? 0.9 : 0.5,
    })),
    ...pools.map((p) => ({
      url: `${base}/drops/${p.slug}`,
      lastModified: new Date(p.updatedAt),
      changeFrequency: "daily" as const,
      priority: 0.8,
    })),
  ];
}
