import Image from "next/image";
import type { ReactNode } from "react";
import { AlertIcon, CheckIcon, ClockIcon, LockIcon, RefundIcon } from "@/components/ui/icons";
import { cn } from "@/lib/cn";
import { formatDate } from "@/lib/formatters";
import { STATUS_META, type DerivedStatus } from "@/lib/pools/status";
import type { AssetMedia, PoolStatus } from "@/lib/pools/types";

/**
 * Status system — conveyed by label + glyph, never colour alone.
 *  LIVE mint (pulsing dot) · LOCKED neutral · UPCOMING bronze · FUNDED soft mint ·
 *  SETTLING blue-grey · ACTIVE mint · EXITED ivory · CANCELLED / CLOSED subtle red
 */
const STATUS_STYLE: Record<PoolStatus, { cls: string; glyph: ReactNode }> = {
  LIVE: { cls: "text-elysium border-elysium/35 bg-elysium/[0.07]", glyph: <span className="live-dot size-1.5 rounded-full bg-elysium" /> },
  LOCKED: { cls: "text-muted-strong border-line-strong bg-white/[0.03]", glyph: <LockIcon size={10} strokeWidth={2.2} /> },
  UPCOMING: { cls: "text-luxury border-luxury/40 bg-luxury/[0.08]", glyph: <ClockIcon size={10} strokeWidth={2.2} /> },
  FUNDED: { cls: "text-elysium-bright/85 border-elysium/20 bg-elysium/[0.04]", glyph: <CheckIcon size={10} strokeWidth={2.4} /> },
  SETTLING: { cls: "text-settling border-settling/35 bg-settling/[0.06]", glyph: <ClockIcon size={10} strokeWidth={2.2} /> },
  ACTIVE: { cls: "text-elysium border-elysium/25 bg-elysium/[0.04]", glyph: <CheckIcon size={10} strokeWidth={2.4} /> },
  EXITED: { cls: "text-exited border-exited/30 bg-exited/[0.05]", glyph: <CheckIcon size={10} strokeWidth={2.4} /> },
  CANCELLED: { cls: "text-danger border-danger/35 bg-danger-soft", glyph: <AlertIcon size={10} strokeWidth={2.2} /> },
  EXPIRED: { cls: "text-danger border-danger/35 bg-danger-soft", glyph: <RefundIcon size={10} strokeWidth={2.2} /> },
};

export function StatusBadge({ derived, className }: { derived: DerivedStatus; className?: string }) {
  if (derived.source === "loading") {
    return (
      <span className={cn("inline-flex h-[22px] w-16 items-center rounded-full border border-line px-2", className)}>
        <span className="skeleton h-1.5 w-full" />
        <span className="sr-only">Loading status</span>
      </span>
    );
  }
  const style = STATUS_STYLE[derived.status];
  return (
    <span
      className={cn(
        "inline-flex h-[22px] items-center gap-1.5 rounded-full border px-2 text-[10px] font-medium tracking-[0.14em] whitespace-nowrap uppercase",
        style.cls,
        className,
      )}
    >
      <span aria-hidden className="grid place-items-center">
        {style.glyph}
      </span>
      {STATUS_META[derived.status].label}
    </span>
  );
}

/**
 * next/image only optimises same-origin raster files and Supabase Storage (the configured
 * remote pattern). Anything else — SVGs, admin-supplied external URLs — renders unoptimised
 * instead of throwing.
 */
const SUPABASE_HOST = (() => {
  try {
    return process.env.NEXT_PUBLIC_SUPABASE_URL ? new URL(process.env.NEXT_PUBLIC_SUPABASE_URL).host : null;
  } catch {
    return null;
  }
})();
function isOptimizable(url: string): boolean {
  if (url.endsWith(".svg")) return false;
  if (url.startsWith("/")) return true;
  try {
    return SUPABASE_HOST !== null && new URL(url).host === SUPABASE_HOST;
  } catch {
    return false;
  }
}

export function categoryLabel(category: string) {
  return category.charAt(0).toUpperCase() + category.slice(1);
}

/**
 * Asset imagery on a dark plinth. Locked drops are veiled deliberately — a dark silhouette
 * under frosted glass with a lock glyph — rather than a blurred placeholder.
 */
export function AssetImage({
  media,
  locked,
  priority,
  sizes,
  className,
  imageClassName,
  showIllustrationNote = false,
  unlockAt,
  compactVeil,
  hideVeilGlyph,
}: {
  media?: AssetMedia;
  locked?: boolean;
  priority?: boolean;
  sizes: string;
  className?: string;
  imageClassName?: string;
  showIllustrationNote?: boolean;
  unlockAt?: string;
  compactVeil?: boolean;
  /** Veil without the centred lock (when a status badge already shows it). */
  hideVeilGlyph?: boolean;
}) {
  return (
    <div className={cn("relative overflow-hidden bg-[radial-gradient(120%_90%_at_50%_15%,#1e221e,#070807_75%)]", className)}>
      {media ? (
        <Image
          src={media.url}
          alt={locked ? "" : media.alt}
          fill
          sizes={sizes}
          loading={priority ? "eager" : undefined}
          fetchPriority={priority ? "high" : undefined}
          unoptimized={!isOptimizable(media.url)}
          className={cn(
            "object-cover transition-transform duration-[900ms] ease-[var(--ease-out)]",
            locked && "scale-105 blur-[6px] brightness-[0.28] contrast-125 grayscale",
            imageClassName,
          )}
        />
      ) : (
        <div className="absolute inset-0 grid place-items-center text-[11px] tracking-[0.14em] text-muted uppercase">
          Imagery at launch
        </div>
      )}
      {locked && <LockedVeil unlockAt={unlockAt} compact={compactVeil} hideGlyph={hideVeilGlyph} />}
      {!locked && showIllustrationNote && media?.kind === "illustration" && (
        <span className="absolute right-3 bottom-3 rounded-full border border-line bg-black/50 px-2.5 py-1 text-[10px] tracking-[0.08em] text-muted-strong uppercase backdrop-blur">
          Studio illustration
        </span>
      )}
    </div>
  );
}

export function LockedVeil({ unlockAt, compact, hideGlyph }: { unlockAt?: string; compact?: boolean; hideGlyph?: boolean }) {
  return (
    <div className="absolute inset-0 bg-[linear-gradient(180deg,rgba(7,8,7,0.15),rgba(7,8,7,0.65))] backdrop-blur-[2px]">
      <div aria-hidden className="absolute inset-x-[18%] top-[22%] bottom-[22%] rounded-[50%] bg-[radial-gradient(closest-side,rgba(244,242,234,0.06),transparent)]" />
      <div className={cn("absolute inset-0 grid place-items-center", hideGlyph && "hidden")}>
        <div className="flex flex-col items-center text-center">
          <span
            className={cn(
              "grid place-items-center rounded-full border border-line-strong bg-black/40 text-foreground-soft",
              compact ? "size-8" : "size-11",
            )}
          >
            <LockIcon size={compact ? 13 : 16} strokeWidth={1.8} />
          </span>
          {!compact && (
            <>
              <span className="mt-3 text-[10.5px] tracking-[0.2em] text-foreground-soft uppercase">Locked lot</span>
              <span className="mt-1 text-[11px] text-muted">{unlockAt ? `Reveals ${formatDate(unlockAt)}` : "Reveals at launch"}</span>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
