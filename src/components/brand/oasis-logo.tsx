import { cn } from "@/lib/cn";

/** Oasis mark: a horizon ring with a rising mint orb. */
export function OasisMark({ size = 22, className }: { size?: number; className?: string }) {
  return (
    <svg width={size} height={size} viewBox="0 0 32 32" aria-hidden className={className}>
      <circle cx="16" cy="16" r="13" fill="none" stroke="currentColor" strokeWidth="2.2" />
      <circle cx="16" cy="16" r="6.25" fill="var(--elysium)" />
      <path d="M6.5 19.5h19" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
    </svg>
  );
}

export function OasisLogo({ className, dark }: { className?: string; dark?: boolean }) {
  return (
    <span className={cn("inline-flex items-center gap-2.5", dark ? "text-white" : "text-foreground", className)}>
      <OasisMark />
      <span className="text-[12.5px] font-medium tracking-[0.46em] uppercase">Oasis</span>
    </span>
  );
}
