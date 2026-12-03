import "server-only";
import { getAddress, isAddress, parseUnits } from "viem";
import { z } from "zod";
import {
  CATEGORIES,
  CUSTODY_STATUSES,
  DOCUMENT_TYPES,
  DOCUMENT_VISIBILITIES,
  EDITORIAL_STATUSES,
  NATIVE_HYPE,
  type PoolRecord,
} from "@/lib/pools/types";
import { ELYSIUM_CHAIN_ID } from "@/lib/chains/elysium";
import { errorResponse } from "@/lib/server/http";
import { getAdminSession, type WalletSession } from "@/lib/server/session";
import type { PoolUpsert } from "@/lib/server/store";
import { assetIdForSlug, readPoolSnapshot } from "@/lib/server/onchain";

/** Removes control characters and trims. Content is rendered as escaped React text. */
const clean = (max: number) =>
  z
    .string()
    .max(max)
    .transform((v) => v.replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, "").trim());

const optionalClean = (max: number) =>
  clean(max)
    .optional()
    .transform((v) => (v ? v : undefined));

const slug = z.string().regex(/^[a-z0-9]+(-[a-z0-9]+)*$/, "Lowercase letters, numbers and dashes only").max(96);

const optionalAddress = z
  .string()
  .optional()
  .transform((v, ctx) => {
    if (!v) return undefined;
    if (!isAddress(v)) {
      ctx.addIssue({ code: "custom", message: "Invalid address" });
      return z.NEVER;
    }
    return getAddress(v);
  });

const hypeAmount = z
  .string()
  .optional()
  .transform((v, ctx) => {
    if (!v) return undefined;
    if (!/^\d+(\.\d{1,18})?$/.test(v)) {
      ctx.addIssue({ code: "custom", message: "Use a decimal HYPE amount, e.g. 1250.5" });
      return z.NEVER;
    }
    return parseUnits(v, 18).toString();
  });

const optionalDate = z
  .string()
  .optional()
  .transform((v, ctx) => {
    if (!v) return undefined;
    const d = new Date(v);
    if (Number.isNaN(d.getTime())) {
      ctx.addIssue({ code: "custom", message: "Invalid date" });
      return z.NEVER;
    }
    return d.toISOString();
  });

export const adminPoolSchema = z.object({
  id: z
    .string()
    .regex(/^pool_[a-z0-9_]{1,80}$/)
    .optional(),
  slug,
  published: z.boolean(),
  featured: z.boolean(),
  sortOrder: z.coerce.number().int().min(0).max(10_000),
  editorialStatus: z.enum(EDITORIAL_STATUSES),
  contractAddress: optionalAddress,
  deploymentBlock: z
    .string()
    .regex(/^\d*$/)
    .optional()
    .transform((v) => (v ? v : undefined)),
  targetAmount: hypeAmount,
  minimumContribution: hypeAmount,
  maxContribution: hypeAmount,
  startTime: optionalDate,
  endTime: optionalDate,
  unlockAt: optionalDate,
  custody: z.object({
    status: z.enum(CUSTODY_STATUSES),
    custodianName: optionalClean(160),
    custodyReference: optionalClean(160),
  }),
  asset: z.object({
    id: z
      .string()
      .regex(/^asset_[a-z0-9_]{1,80}$/)
      .optional(),
    name: clean(160).pipe(z.string().min(1)),
    brand: clean(120).pipe(z.string().min(1)),
    category: z.enum(CATEGORIES),
    type: clean(120).pipe(z.string().min(1)),
    reference: optionalClean(120),
    teaser: clean(280),
    description: clean(8000),
    condition: optionalClean(2000),
    provenance: optionalClean(4000),
  }),
});
export type AdminPoolInput = z.infer<typeof adminPoolSchema>;

const safeUrl = z
  .string()
  .max(2048)
  .refine((v) => /^(https:\/\/|ipfs:\/\/|\/(?!\/))/.test(v), "URL must be https://, ipfs:// or a site-relative path");

export const adminDocumentSchema = z
  .object({
    poolId: z.string().regex(/^pool_[a-z0-9_]{1,80}$/),
    documentType: z.enum(DOCUMENT_TYPES),
    title: clean(200).pipe(z.string().min(1)),
    url: safeUrl.optional().or(z.literal("").transform(() => undefined)),
    documentHash: z
      .string()
      .regex(/^(0x)?[0-9a-fA-F]{64}$/, "Expected a 32-byte hex hash")
      .optional()
      .or(z.literal("").transform(() => undefined)),
    visibility: z.enum(DOCUMENT_VISIBILITIES),
  })
  .refine((d) => d.visibility !== "public" || Boolean(d.url), {
    message: "A public document needs a URL to the actual file.",
    path: ["url"],
  });

export const adminMediaSchema = z.object({
  assetId: z.string().regex(/^asset_[a-z0-9_]{1,80}$/),
  url: safeUrl.refine((v) => !v.startsWith("ipfs://"), "Use an https URL or upload a file"),
  kind: z.enum(["photo", "illustration"]),
  alt: clean(300),
  sortOrder: z.coerce.number().int().min(0).max(1000),
});

const CONTRACT_REQUIRED = new Set(["LIVE", "FUNDED", "SETTLING", "ACTIVE", "EXITED"]);
const FINALIZED_REQUIRED = new Set(["SETTLING", "ACTIVE", "EXITED"]);

/**
 * Validates editorial changes against the chain. The admin UI can never make a pool appear in a
 * state its contract contradicts, and can only attach a contract created for this asset.
 */
export async function validateAgainstChain(input: AdminPoolInput): Promise<string | null> {
  if (CONTRACT_REQUIRED.has(input.editorialStatus) && !input.contractAddress) {
    return `Status ${input.editorialStatus} requires an attached pool contract.`;
  }
  if (!input.contractAddress) return null;

  let snapshot;
  try {
    snapshot = await readPoolSnapshot(input.contractAddress);
  } catch {
    return "Could not reach Elysium to verify the pool contract. Try again shortly.";
  }
  if (!snapshot) return "No contract found at that address on Elysium.";
  if (snapshot.assetId.toLowerCase() !== assetIdForSlug(input.slug).toLowerCase()) {
    return "This contract was created for a different asset (assetId ≠ keccak256(slug)).";
  }
  if (FINALIZED_REQUIRED.has(input.editorialStatus) && snapshot.state !== "Finalized") {
    return `Status ${input.editorialStatus} is only valid after the pool contract is finalized (currently ${snapshot.phase}).`;
  }
  return null;
}

export function toPoolUpsert(input: AdminPoolInput, existing: PoolRecord | null): PoolUpsert {
  const assetId = existing?.asset.id ?? input.asset.id ?? `asset_${input.slug.replace(/-/g, "_")}`;
  return {
    id: existing?.id ?? input.id ?? `pool_${input.slug.replace(/-/g, "_")}`,
    slug: input.slug,
    editorialStatus: input.editorialStatus,
    published: input.published,
    featured: input.featured,
    sortOrder: input.sortOrder,
    chainId: ELYSIUM_CHAIN_ID,
    contractAddress: input.contractAddress,
    deploymentBlock: input.deploymentBlock,
    contributionAsset: existing?.contributionAsset ?? NATIVE_HYPE,
    targetAmount: input.targetAmount,
    minimumContribution: input.minimumContribution,
    maxContribution: input.maxContribution,
    startTime: input.startTime,
    endTime: input.endTime,
    unlockAt: input.unlockAt,
    custody: input.custody,
    asset: {
      id: assetId,
      slug: input.slug,
      name: input.asset.name,
      brand: input.asset.brand,
      category: input.asset.category,
      type: input.asset.type,
      reference: input.asset.reference,
      teaser: input.asset.teaser,
      description: input.asset.description,
      condition: input.asset.condition,
      provenance: input.asset.provenance,
    },
  };
}

/** Returns the admin session or a 401/403 response. */
export async function requireAdmin(): Promise<WalletSession | Response> {
  const session = await getAdminSession();
  if (!session) return errorResponse(403, "Admin wallet session required.");
  return session;
}
