"use client";

import { useState } from "react";
import { cn } from "@/lib/cn";
import type { AssetMedia } from "@/lib/pools/types";
import { AssetImage } from "./pool-visuals";

/** Museum-lit gallery: one large plate, quiet thumbnails. */
export function PoolGallery({ media, locked, name, unlockAt }: { media: AssetMedia[]; locked: boolean; name: string; unlockAt?: string }) {
  const [active, setActive] = useState(0);
  const current = media[active] ?? media[0];

  return (
    <div className="lg:sticky lg:top-28 lg:self-start">
      <AssetImage
        media={current}
        locked={locked}
        unlockAt={unlockAt}
        priority
        sizes="(min-width:1024px) 640px, 100vw"
        className="aspect-square rounded-[var(--radius-xl)] border border-line"
        showIllustrationNote
      />
      {!locked && media.length > 1 && (
        <div className="mt-3 flex gap-2" role="group" aria-label={`${name} images`}>
          {media.map((m, i) => (
            <button
              key={m.id}
              type="button"
              onClick={() => setActive(i)}
              aria-label={`Show image ${i + 1} of ${media.length}`}
              aria-pressed={i === active}
              className={cn(
                "relative size-16 overflow-hidden rounded-lg border transition-colors",
                i === active ? "border-elysium/60" : "border-line opacity-70 hover:opacity-100",
              )}
            >
              <AssetImage media={m} sizes="64px" className="size-full" />
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
