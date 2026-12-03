import Link from "next/link";
import type { AnchorHTMLAttributes, ButtonHTMLAttributes, ReactNode } from "react";
import { cn } from "@/lib/cn";

type Variant = "primary" | "accent" | "dark" | "outline" | "ghost" | "light" | "darkOutline";
type Size = "sm" | "md" | "lg";

/**
 * primary  — ivory fill (main action on dark)
 * accent   — Elysium mint (live / onchain actions only)
 * outline  — hairline, fills on hover
 */
const variants: Record<Variant, string> = {
  primary: "bg-ink text-on-ink hover:bg-white",
  accent: "bg-elysium text-on-ink hover:bg-elysium-bright",
  dark: "bg-ink text-on-ink hover:bg-white",
  light: "bg-ink text-on-ink hover:bg-white",
  outline: "border border-line-strong text-foreground hover:border-foreground/50 hover:bg-white/[0.04]",
  darkOutline: "border border-line-strong text-foreground hover:border-foreground/50 hover:bg-white/[0.04]",
  ghost: "text-foreground hover:bg-white/[0.05]",
};

const sizes: Record<Size, string> = {
  sm: "h-8 px-3.5 text-[12.5px] gap-1.5",
  md: "h-10 px-4.5 text-[13.5px] gap-2",
  lg: "h-12 px-6 text-[14px] gap-2",
};

const shared =
  "inline-flex items-center justify-center rounded-full font-medium whitespace-nowrap transition-[background-color,color,border-color] duration-[var(--dur)] ease-[var(--ease-out)] disabled:cursor-not-allowed disabled:opacity-45";

export function buttonClass({ variant = "primary", size = "md", className }: { variant?: Variant; size?: Size; className?: string }) {
  return cn(shared, variants[variant], sizes[size], className);
}

export function Button({
  variant = "primary",
  size = "md",
  className,
  children,
  type = "button",
  ...props
}: ButtonHTMLAttributes<HTMLButtonElement> & { variant?: Variant; size?: Size; children: ReactNode }) {
  return (
    <button type={type} className={buttonClass({ variant, size, className })} {...props}>
      {children}
    </button>
  );
}

export function ButtonLink({
  href,
  variant = "primary",
  size = "md",
  className,
  children,
  external,
  ...props
}: AnchorHTMLAttributes<HTMLAnchorElement> & {
  href: string;
  variant?: Variant;
  size?: Size;
  external?: boolean;
  children: ReactNode;
}) {
  if (external) {
    return (
      <a href={href} target="_blank" rel="noopener noreferrer" className={buttonClass({ variant, size, className })} {...props}>
        {children}
      </a>
    );
  }
  return (
    <Link href={href} className={buttonClass({ variant, size, className })} {...props}>
      {children}
    </Link>
  );
}
