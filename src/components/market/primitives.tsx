import type { ReactNode } from "react";
import { cn } from "@/lib/cn";

/** Hairline progress — the canonical funding indicator. `bps` is 0–10000. */
export function PoolProgress({
  bps,
  label,
  size = "sm",
  live,
  className,
}: {
  bps: number | null;
  label: string;
  size?: "xs" | "sm" | "lg";
  live?: boolean;
  className?: string;
}) {
  const pct = bps === null ? 0 : Math.max(0, Math.min(100, bps / 100));
  const h = size === "xs" ? "h-[2px]" : size === "sm" ? "h-[3px]" : "h-[6px]";
  return (
    <div
      role="progressbar"
      aria-label={label}
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={bps === null ? undefined : Number(pct.toFixed(1))}
      aria-valuetext={bps === null ? "Not available" : undefined}
      className={cn("relative w-full overflow-hidden rounded-full bg-white/[0.08]", h, className)}
    >
      <div
        className={cn(
          "relative h-full overflow-hidden rounded-full bg-elysium transition-[width] duration-[1200ms] ease-[var(--ease-out)]",
          live && pct > 0 && pct < 100 && "progress-sheen",
        )}
        style={{ width: `${pct}%`, minWidth: pct > 0 ? 4 : 0 }}
      />
    </div>
  );
}

/** Editorial figure: tiny label over a serif number. */
export function Metric({
  label,
  value,
  hint,
  className,
  size = "md",
}: {
  label: ReactNode;
  value: ReactNode;
  hint?: ReactNode;
  className?: string;
  size?: "sm" | "md" | "lg";
}) {
  const valueSize = size === "lg" ? "text-[44px] sm:text-[56px]" : size === "md" ? "text-[30px] sm:text-[36px]" : "text-[22px]";
  return (
    <div className={cn("min-w-0", className)}>
      <dd className={cn("font-display leading-none tabular text-foreground", valueSize)}>{value}</dd>
      <dt className="eyebrow mt-3">{label}</dt>
      {hint && <dd className="mt-1.5 text-[11.5px] text-muted">{hint}</dd>}
    </div>
  );
}

/** Key/value row with a hairline — auction-lot style. */
export function KeyValue({ label, value, className }: { label: ReactNode; value: ReactNode; className?: string }) {
  return (
    <div className={cn("flex items-baseline justify-between gap-4 border-b border-line py-3", className)}>
      <dt className="text-[11px] tracking-[0.14em] text-muted uppercase">{label}</dt>
      <dd className="tabular text-right text-[14px] text-foreground">{value}</dd>
    </div>
  );
}

export function SectionIntro({
  index,
  eyebrow,
  title,
  description,
  aside,
  id,
  className,
}: {
  index?: string;
  eyebrow?: ReactNode;
  title: ReactNode;
  description?: ReactNode;
  aside?: ReactNode;
  id?: string;
  className?: string;
}) {
  return (
    <div className={cn("flex flex-col justify-between gap-6 md:flex-row md:items-end", className)}>
      <div className="max-w-2xl">
        {(index || eyebrow) && (
          <div className="eyebrow mb-4 flex items-center gap-3">
            {index && <span className="text-elysium">{index}</span>}
            {index && eyebrow && <span className="h-px w-6 bg-line-strong" aria-hidden />}
            {eyebrow}
          </div>
        )}
        <h2 id={id} className="font-display text-[38px] leading-[1.02] text-foreground sm:text-[52px]">
          {title}
        </h2>
        {description && <p className="mt-4 max-w-xl text-[14.5px] leading-relaxed text-muted-strong">{description}</p>}
      </div>
      {aside}
    </div>
  );
}
