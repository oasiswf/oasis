import type { ReactNode } from "react";
import { cn } from "@/lib/cn";
import { BoltIcon } from "./icons";
import { ELYSIUM_LOGO, ElysiumMark } from "@/components/brand/elysium-mark";

export function Chip({
  children,
  tone = "neutral",
  className,
}: {
  children: ReactNode;
  tone?: "neutral" | "mint" | "dark" | "outline" | "warn" | "danger" | "muted";
  className?: string;
}) {
  const tones = {
    neutral: "bg-white/[0.045] text-foreground-soft",
    mint: "bg-elysium text-dark",
    dark: "bg-ink text-on-ink",
    outline: "border border-line-strong text-foreground-soft bg-surface",
    warn: "bg-warn-soft text-warn",
    danger: "bg-danger-soft text-danger",
    muted: "bg-white/[0.06] text-muted-strong",
  } as const;
  return (
    <span
      className={cn(
        "inline-flex h-6 items-center gap-1.5 rounded-full px-2.5 text-[11px] font-semibold tracking-[0.06em] uppercase",
        tones[tone],
        className,
      )}
    >
      {children}
    </span>
  );
}

/** Text badge used until an official Elysium logo asset is supplied. Never a redrawn logo. */
export function ElysiumBadge({ label = "Built on Elysium", dark, className }: { label?: string; dark?: boolean; className?: string }) {
  return (
    <span
      className={cn(
        "inline-flex h-6 items-center gap-1.5 rounded-full border px-2.5 text-[10px] font-medium tracking-[0.16em] uppercase",
        dark ? "border-elysium/25 bg-elysium/[0.05] text-elysium" : "border-elysium/25 bg-elysium/[0.05] text-elysium",
        className,
      )}
    >
      {ELYSIUM_LOGO ? <ElysiumMark size={12} /> : <BoltIcon size={11} strokeWidth={2.2} />}
      {label}
    </span>
  );
}

export function ProgressBar({
  bps,
  label,
  dark,
  animate = true,
  className,
}: {
  /** basis points, 0–10000 */
  bps: number;
  label: string;
  dark?: boolean;
  animate?: boolean;
  className?: string;
}) {
  const pct = Math.max(0, Math.min(100, bps / 100));
  return (
    <div
      role="progressbar"
      aria-label={label}
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={Number(pct.toFixed(1))}
      className={cn("relative h-2 w-full overflow-hidden rounded-full", dark ? "bg-white/10" : "bg-white/[0.07]", className)}
    >
      <div
        className={cn(
          "relative h-full overflow-hidden rounded-full bg-elysium transition-[width] duration-700 ease-out",
          animate && pct > 0 && pct < 100 && "progress-sheen",
        )}
        style={{ width: `${pct}%`, minWidth: pct > 0 ? 6 : 0 }}
      />
    </div>
  );
}

export function Skeleton({ className }: { className?: string }) {
  return <span aria-hidden className={cn("skeleton inline-block", className)} />;
}

export function Stat({
  label,
  value,
  hint,
  dark,
  className,
}: {
  label: string;
  value: ReactNode;
  hint?: ReactNode;
  dark?: boolean;
  className?: string;
}) {
  return (
    <div className={className}>
      <dt className={cn("text-[10.5px] font-semibold tracking-[0.12em] uppercase", dark ? "text-dark-muted" : "text-muted")}>
        {label}
      </dt>
      <dd className={cn("tabular mt-1.5 text-[15px] font-semibold", dark ? "text-white" : "text-foreground")}>{value}</dd>
      {hint && <dd className={cn("mt-0.5 text-xs", dark ? "text-dark-muted" : "text-muted")}>{hint}</dd>}
    </div>
  );
}

export function SectionHeading({
  eyebrow,
  title,
  description,
  className,
  dark,
  as: Tag = "h2",
}: {
  eyebrow?: ReactNode;
  title: ReactNode;
  description?: ReactNode;
  className?: string;
  dark?: boolean;
  as?: "h1" | "h2";
}) {
  return (
    <div className={cn("max-w-2xl", className)}>
      {eyebrow && <div className={cn("eyebrow mb-3", dark && "text-dark-muted")}>{eyebrow}</div>}
      <Tag
        className={cn(
          "font-display text-[34px] leading-[1.04] font-[560] sm:text-[44px]",
          dark ? "text-white" : "text-foreground",
        )}
      >
        {title}
      </Tag>
      {description && (
        <p className={cn("mt-4 text-[15px] leading-relaxed sm:text-base", dark ? "text-dark-muted" : "text-muted-strong")}>
          {description}
        </p>
      )}
    </div>
  );
}

export function Notice({
  tone = "info",
  children,
  className,
}: {
  tone?: "info" | "warn" | "danger" | "success";
  children: ReactNode;
  className?: string;
}) {
  const tones = {
    info: "bg-white/[0.035] text-foreground-soft border-line",
    warn: "bg-warn-soft text-warn border-[rgba(138,90,0,0.18)]",
    danger: "bg-danger-soft text-danger border-[rgba(180,35,24,0.18)]",
    success: "bg-elysium-soft text-elysium-ink border-[rgba(15,107,59,0.18)]",
  } as const;
  return (
    <div role={tone === "danger" ? "alert" : "status"} className={cn("rounded-2xl border px-4 py-3 text-[13px] leading-relaxed", tones[tone], className)}>
      {children}
    </div>
  );
}
