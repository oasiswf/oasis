import { cn } from "@/lib/cn";

/** Official Elysium logomarks, set at build time only if the real files exist in /public/brand/elysium. */
export const ELYSIUM_LOGO = process.env.NEXT_PUBLIC_ELYSIUM_LOGO || "";
export const ELYSIUM_LOGO_COLOR = process.env.NEXT_PUBLIC_ELYSIUM_LOGO_COLOR || "";

/**
 * Official Elysium logomark — rendered unmodified from Kinetiq's brand assets.
 * `light` (default) is the monochrome mark for dark surfaces; `color` is the colorized mark for
 * larger brand moments. Never redrawn or recoloured; renders nothing if the file is absent.
 */
export function ElysiumMark({
  size = 14,
  variant = "light",
  className,
  label,
}: {
  size?: number;
  variant?: "light" | "color";
  className?: string;
  /** Accessible name when the mark stands alone (otherwise decorative). */
  label?: string;
}) {
  const src = variant === "color" ? ELYSIUM_LOGO_COLOR || ELYSIUM_LOGO : ELYSIUM_LOGO;
  if (!src) return null;
  return (
    // eslint-disable-next-line @next/next/no-img-element -- tiny static SVG logo; next/image adds no value here
    <img
      src={src}
      alt={label ?? ""}
      aria-hidden={label ? undefined : true}
      width={size}
      height={size}
      className={cn("inline-block shrink-0 object-contain", className)}
    />
  );
}
