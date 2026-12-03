import { parseUnits } from "viem";

/**
 * All onchain currency math uses bigint. Never use floating point for amounts.
 */

/** Percentage of numerator/denominator as a fixed-point string, floored. e.g. "12.5". */
export function formatPercent(numerator: bigint, denominator: bigint, decimals = 1): string {
  if (denominator <= 0n || numerator <= 0n) return "0";
  const scale = 10n ** BigInt(decimals);
  const scaled = (numerator * 100n * scale) / denominator;
  if (scaled === 0n) return `<${decimals > 0 ? `0.${"0".repeat(decimals - 1)}1` : "1"}`;
  const whole = scaled / scale;
  if (decimals === 0) return whole.toString();
  const frac = (scaled % scale).toString().padStart(decimals, "0");
  return `${whole}.${frac}`;
}

/** Funding progress in basis points (0–10000), safe for a progress bar width. */
export function progressBps(total: bigint, target: bigint): number {
  if (target <= 0n || total <= 0n) return 0;
  const bps = (total * 10_000n) / target;
  return Number(bps > 10_000n ? 10_000n : bps);
}

/** percentage = totalContributed * 100 / poolTarget */
export function fundingPercent(total: bigint, target: bigint, decimals = 1): string {
  return formatPercent(total, target, decimals);
}

/** Share of the pool scaled by 1e18 (1e18 = 100%). */
export function shareWad(contribution: bigint, poolTotal: bigint): bigint {
  if (poolTotal <= 0n) return 0n;
  return (contribution * 10n ** 18n) / poolTotal;
}

/** ownership % = user accepted contribution / total (finalized) pool contribution */
export function ownershipPercent(contribution: bigint, poolTotal: bigint, decimals = 2): string {
  return formatPercent(contribution, poolTotal, decimals);
}

export function remainingAmount(target: bigint, total: bigint): bigint {
  return target > total ? target - total : 0n;
}

export type ParseResult = { ok: true; value: bigint } | { ok: false; error: string };

const AMOUNT_PATTERN = /^(\d+)?(\.\d*)?$/;

/** Parses user input into base units without floating point. */
export function parseAmountInput(input: string, decimals: number): ParseResult {
  const trimmed = input.trim().replace(/,/g, "");
  if (trimmed === "" || trimmed === ".") return { ok: false, error: "Enter an amount." };
  if (!AMOUNT_PATTERN.test(trimmed)) return { ok: false, error: "Enter a valid number." };
  const [, fraction = ""] = trimmed.split(".");
  if (fraction.length > decimals) return { ok: false, error: `Use at most ${decimals} decimal places.` };
  try {
    const value = parseUnits(trimmed, decimals);
    if (value <= 0n) return { ok: false, error: "Amount must be greater than zero." };
    return { ok: true, value };
  } catch {
    return { ok: false, error: "Enter a valid number." };
  }
}

/** Sanitises keystrokes for an amount field (digits and one decimal point). */
export function sanitizeAmountKeystrokes(raw: string, decimals: number): string {
  let next = raw.replace(/[^\d.]/g, "");
  const firstDot = next.indexOf(".");
  if (firstDot !== -1) {
    next = next.slice(0, firstDot + 1) + next.slice(firstDot + 1).replace(/\./g, "");
    const [whole, frac] = next.split(".");
    next = `${whole}.${frac.slice(0, decimals)}`;
  }
  return next;
}

export interface ContributionLimits {
  amount: bigint;
  minimum: bigint;
  /** Per-wallet cap, 0 = none */
  walletCap: bigint;
  walletContributed: bigint;
  remaining: bigint;
  balance?: bigint;
}

/** Mirrors OasisPool._recordContribution so users see the same rule before signing. */
export function validateContribution(l: ContributionLimits): string | null {
  if (l.amount <= 0n) return "Enter an amount.";
  if (l.remaining === 0n) return "This pool is fully committed.";
  if (l.amount > l.remaining) return "Pool cap would be exceeded.";
  if (l.amount < l.minimum && l.amount !== l.remaining) return "Contribution is below the minimum.";
  if (l.walletCap > 0n && l.walletContributed + l.amount > l.walletCap) {
    return "This would exceed the per-wallet limit.";
  }
  if (l.balance !== undefined && l.amount > l.balance) return "Insufficient HYPE balance.";
  return null;
}
