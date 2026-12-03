import { getAddress, isAddress, type Address } from "viem";
import { z } from "zod";

/**
 * Jurisdiction / eligibility architecture.
 *
 * Fractional interests in real-world assets may be regulated differently across jurisdictions.
 * Oasis does NOT claim any registration, licensing or approval. This module provides the hook
 * (`eligibility check → contribution`) so controls can be switched on once counsel defines them.
 * Every control is disabled by default.
 *
 * NOTE: these checks run in the Oasis app. Binding enforcement additionally requires onchain
 * gating (e.g. an allowlist or signed-permit contribution path) — see README "Compliance".
 */

export const eligibilityConfigSchema = z.object({
  enabled: z.boolean().default(false),
  /** ISO-3166 alpha-2 codes. Matched against the hosting platform's geo header when present. */
  restrictedCountries: z.array(z.string().length(2)).default([]),
  requiresKyc: z.boolean().default(false),
  requiresAccreditation: z.boolean().default(false),
  /** When non-empty, only these wallets may contribute. */
  allowlistedWallets: z.array(z.string()).default([]),
  /** Per-pool overrides keyed by pool id. */
  poolEligibility: z
    .record(
      z.string(),
      z.object({
        allowlistedWallets: z.array(z.string()).optional(),
        restrictedCountries: z.array(z.string().length(2)).optional(),
        requiresKyc: z.boolean().optional(),
        requiresAccreditation: z.boolean().optional(),
      }),
    )
    .default({}),
});

export type EligibilityConfig = z.infer<typeof eligibilityConfigSchema>;

export const DISABLED_ELIGIBILITY: EligibilityConfig = eligibilityConfigSchema.parse({});

export function parseEligibilityConfig(raw: string | undefined): EligibilityConfig {
  if (!raw) return DISABLED_ELIGIBILITY;
  try {
    return eligibilityConfigSchema.parse(JSON.parse(raw));
  } catch (error) {
    // Misconfiguration must fail closed: block contributions rather than silently allow.
    console.error("[oasis:eligibility] invalid OASIS_ELIGIBILITY_CONFIG", error);
    return { ...DISABLED_ELIGIBILITY, enabled: true, allowlistedWallets: ["__invalid_config__"] };
  }
}

export interface EligibilityContext {
  wallet: Address;
  poolId: string;
  country?: string | null;
  /** Supplied by a KYC / accreditation provider integration once one exists. */
  kycVerified?: boolean;
  accredited?: boolean;
}

export interface EligibilityResult {
  eligible: boolean;
  reasons: string[];
}

const normalize = (list: string[]) => list.filter((w) => isAddress(w)).map((w) => getAddress(w));

export function checkEligibility(config: EligibilityConfig, ctx: EligibilityContext): EligibilityResult {
  if (!config.enabled) return { eligible: true, reasons: [] };

  const pool = config.poolEligibility[ctx.poolId] ?? {};
  const reasons: string[] = [];
  const wallet = getAddress(ctx.wallet);

  const allowlist = [...config.allowlistedWallets, ...(pool.allowlistedWallets ?? [])];
  if (allowlist.length > 0 && !normalize(allowlist).includes(wallet)) {
    reasons.push("This wallet is not on the allowlist for this pool.");
  }

  const restricted = new Set(
    [...config.restrictedCountries, ...(pool.restrictedCountries ?? [])].map((c) => c.toUpperCase()),
  );
  if (ctx.country && restricted.has(ctx.country.toUpperCase())) {
    reasons.push("Participation is not available in your region.");
  }

  if ((pool.requiresKyc ?? config.requiresKyc) && !ctx.kycVerified) {
    reasons.push("Identity verification is required for this pool.");
  }
  if ((pool.requiresAccreditation ?? config.requiresAccreditation) && !ctx.accredited) {
    reasons.push("Accredited-participant verification is required for this pool.");
  }

  return { eligible: reasons.length === 0, reasons };
}
