import { isLockedAt } from "./status";
import type { PoolDocument, PoolRecord, PublicPool } from "./types";

/**
 * Produces the browser-safe view of a pool. Locked drops keep only brand, category, name,
 * teaser and the cover image; target, minimum, contract, documents and the full thesis are
 * removed server-side so they never reach page source before `unlockAt`.
 * Restricted documents keep their title/state but lose their URL.
 */
export function toPublicPool(pool: PoolRecord, now: Date = new Date()): PublicPool {
  const { published: _published, ...rest } = pool;
  const locked = isLockedAt(pool, now);

  const documents: PoolDocument[] = pool.documents.map((d) =>
    d.visibility === "public" ? d : { ...d, url: undefined, documentHash: undefined },
  );

  if (!locked) return { ...rest, documents, locked: false };

  return {
    ...rest,
    locked: true,
    contractAddress: undefined,
    deploymentBlock: undefined,
    targetAmount: undefined,
    minimumContribution: undefined,
    maxContribution: undefined,
    startTime: undefined,
    endTime: undefined,
    documents: [],
    custody: { status: pool.custody.status },
    asset: {
      ...pool.asset,
      reference: undefined,
      description: "",
      condition: undefined,
      provenance: undefined,
      media: pool.asset.media.slice(0, 1),
    },
  };
}
