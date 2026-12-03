# Official Elysium logo files

Place the OFFICIAL Elysium logomark here, unmodified (never redrawn or recoloured):

    elysium-logomark.svg

Source: Kinetiq brand kit — https://kinetiq.xyz/brand
(integrations reference https://elysium.kinetiq.xyz/assets/brand/elysium/elysium-logomark-colorized.svg).
Follow Kinetiq's brand guidelines (clear space, no recolouring, no distortion).

When the file exists at build time, `next.config.ts` sets NEXT_PUBLIC_ELYSIUM_LOGO and every
Elysium badge, network indicator and panel renders the official mark. Without it, Oasis falls
back to a plain "Built on Elysium" text badge.
