import { formatUnits, getAddress, isAddress } from "viem";

export function shortenAddress(address: string | undefined | null, chars = 4): string {
  if (!address) return "";
  const normalized = isAddress(address) ? getAddress(address) : address;
  if (normalized.length <= 2 + chars * 2) return normalized;
  return `${normalized.slice(0, 2 + chars)}...${normalized.slice(-chars)}`;
}

function groupThousands(whole: string): string {
  return whole.replace(/\B(?=(\d{3})+(?!\d))/g, ",");
}

/**
 * Formats base units for display. Truncates (never rounds up) so a holding is never overstated.
 */
export function formatTokenAmount(
  value: bigint | null | undefined,
  decimals = 18,
  opts: { maxFractionDigits?: number; minFractionDigits?: number; grouping?: boolean } = {},
): string {
  if (value === null || value === undefined) return "—";
  const { maxFractionDigits = 4, minFractionDigits = 0, grouping = true } = opts;
  const negative = value < 0n;
  const raw = formatUnits(negative ? -value : value, decimals);
  const [whole, fraction = ""] = raw.split(".");
  let frac = fraction.slice(0, maxFractionDigits).replace(/0+$/, "");
  if (frac.length < minFractionDigits) frac = frac.padEnd(minFractionDigits, "0");
  if (value !== 0n && whole === "0" && frac === "" && maxFractionDigits > 0) {
    return `<0.${"0".repeat(maxFractionDigits - 1)}1`;
  }
  const w = grouping ? groupThousands(whole) : whole;
  return `${negative ? "-" : ""}${w}${frac ? `.${frac}` : ""}`;
}

export function formatHype(value: bigint | null | undefined, maxFractionDigits = 4): string {
  if (value === null || value === undefined) return "—";
  return `${formatTokenAmount(value, 18, { maxFractionDigits })} HYPE`;
}

const usdFormatter = new Intl.NumberFormat("en-US", {
  style: "currency",
  currency: "USD",
  maximumFractionDigits: 2,
});

/**
 * Converts base units to an approximate USD string using a price fetched from a real source.
 * Display-only estimate; uses integer math scaled to cents before formatting.
 */
export function formatUsdEstimate(value: bigint, decimals: number, usdPrice: number): string | null {
  if (!Number.isFinite(usdPrice) || usdPrice <= 0) return null;
  const priceMicros = BigInt(Math.round(usdPrice * 1_000_000));
  const cents = (value * priceMicros) / 10n ** BigInt(decimals) / 10_000n;
  const dollars = Number(cents) / 100;
  return usdFormatter.format(dollars);
}

const dateFormatter = new Intl.DateTimeFormat("en-US", { month: "short", day: "numeric", year: "numeric" });
const dateTimeFormatter = new Intl.DateTimeFormat("en-US", {
  month: "short",
  day: "numeric",
  year: "numeric",
  hour: "2-digit",
  minute: "2-digit",
  timeZone: "UTC",
  timeZoneName: "short",
});

export function formatDate(value: string | number | Date | bigint | undefined | null): string {
  if (value === undefined || value === null) return "—";
  const date = toDate(value);
  return date ? dateFormatter.format(date) : "—";
}

export function formatDateTime(value: string | number | Date | bigint | undefined | null): string {
  if (value === undefined || value === null) return "—";
  const date = toDate(value);
  return date ? dateTimeFormatter.format(date) : "—";
}

/** bigint / number values are treated as unix seconds (contract timestamps). */
function toDate(value: string | number | Date | bigint): Date | null {
  const d =
    typeof value === "bigint"
      ? new Date(Number(value) * 1000)
      : typeof value === "number"
        ? new Date(value * 1000)
        : new Date(value);
  return Number.isNaN(d.getTime()) ? null : d;
}

export function formatCountdown(target: Date, now: Date = new Date()): string {
  const ms = target.getTime() - now.getTime();
  if (ms <= 0) return "now";
  const minutes = Math.floor(ms / 60_000);
  const days = Math.floor(minutes / 1440);
  const hours = Math.floor((minutes % 1440) / 60);
  const mins = minutes % 60;
  if (days > 0) return `${days}d ${hours}h`;
  if (hours > 0) return `${hours}h ${mins}m`;
  return `${Math.max(mins, 1)}m`;
}

export function capitalize(value: string): string {
  return value.charAt(0).toUpperCase() + value.slice(1);
}
