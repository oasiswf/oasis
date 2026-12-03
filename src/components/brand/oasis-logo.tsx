import Image from "next/image";
import { cn } from "@/lib/cn";

/** Oasis compass emblem (official artwork, public/brand/oasis-emblem.png). Cream + mint, for dark surfaces. */
export function OasisMark({ size = 26, className }: { size?: number; className?: string }) {
  return <Image src="/brand/oasis-emblem.png" alt="" width={size} height={size} priority className={cn("shrink-0", className)} />;
}

/** Compact header lockup: emblem + serif wordmark set to match the official logo. */
export function OasisLogo({ className }: { className?: string; dark?: boolean }) {
  return (
    <span className={cn("inline-flex items-center gap-2.5 text-[#f4ecdd]", className)}>
      <OasisMark />
      <span className="font-display text-[17px] leading-none tracking-[0.42em] uppercase">Oasis</span>
    </span>
  );
}

/** Full stacked lockup (official artwork, public/brand/oasis-logo.png). */
export function OasisLockup({ width = 150, className }: { width?: number; className?: string }) {
  return (
    <Image
      src="/brand/oasis-logo.png"
      alt="Oasis"
      width={width}
      height={Math.round((width * 501) / 730)}
      className={cn("h-auto", className)}
    />
  );
}
