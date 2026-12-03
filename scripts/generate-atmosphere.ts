/**
 * Original Oasis atmosphere art (vault gallery, exhibition colonnade). Pure SVG, a few KB each.
 *   pnpm exec tsx scripts/generate-atmosphere.ts
 */
import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";

const out = join(process.cwd(), "public", "assets", "atmosphere");
mkdirSync(out, { recursive: true });

// Vault gallery: recessed arches, an overhead spotlight cone, a stone floor, low mist.
function vault() {
  const W = 1600;
  const H = 900;
  const arches = [260, 560, 860, 1160, 1460]
    .map((x, i) => {
      const w = 210;
      const top = 150 + Math.abs(i - 2) * 26;
      const bottom = 640;
      const o = 0.5 - Math.abs(i - 2) * 0.1;
      return `<path d="M${x - w / 2} ${bottom} V${top + w / 2} A${w / 2} ${w / 2} 0 0 1 ${x + w / 2} ${top + w / 2} V${bottom} Z" fill="url(#archFill)" opacity="${o.toFixed(2)}"/>
      <path d="M${x - w / 2} ${bottom} V${top + w / 2} A${w / 2} ${w / 2} 0 0 1 ${x + w / 2} ${top + w / 2} V${bottom}" fill="none" stroke="#f4f2ea" stroke-opacity="${(0.05 + o * 0.08).toFixed(3)}"/>`;
    })
    .join("");
  const floorLines = Array.from({ length: 14 }, (_, i) => {
    const x = (i / 13) * W;
    return `<line x1="${W / 2}" y1="640" x2="${(x * 2 - W / 2).toFixed(1)}" y2="${H}" stroke="#f4f2ea" stroke-opacity="0.025"/>`;
  }).join("");
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" preserveAspectRatio="xMidYMid slice">
  <defs>
    <linearGradient id="wall" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#0b0d0b"/><stop offset="1" stop-color="#121512"/></linearGradient>
    <linearGradient id="archFill" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#050605"/><stop offset="1" stop-color="#0d100d"/></linearGradient>
    <linearGradient id="floor" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#161a16"/><stop offset="1" stop-color="#070807"/></linearGradient>
    <radialGradient id="spot" cx="50%" cy="0%" r="70%"><stop offset="0" stop-color="#f4f2ea" stop-opacity="0.16"/><stop offset="1" stop-color="#f4f2ea" stop-opacity="0"/></radialGradient>
    <radialGradient id="mint" cx="50%" cy="50%" r="50%"><stop offset="0" stop-color="#8ff0b4" stop-opacity="0.09"/><stop offset="1" stop-color="#8ff0b4" stop-opacity="0"/></radialGradient>
    <linearGradient id="mist" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#c8d2c8" stop-opacity="0"/><stop offset="1" stop-color="#c8d2c8" stop-opacity="0.07"/></linearGradient>
    <filter id="blur"><feGaussianBlur stdDeviation="30"/></filter>
  </defs>
  <rect width="${W}" height="640" fill="url(#wall)"/>
  ${arches}
  <rect y="640" width="${W}" height="${H - 640}" fill="url(#floor)"/>
  ${floorLines}
  <line x1="0" y1="640" x2="${W}" y2="640" stroke="#f4f2ea" stroke-opacity="0.06"/>
  <path d="M${W * 0.62} 0 L${W * 0.5} 720 L${W * 0.86} 720 L${W * 0.7} 0 Z" fill="url(#spot)" filter="url(#blur)"/>
  <ellipse cx="${W * 0.68}" cy="720" rx="260" ry="40" fill="url(#mint)"/>
  <rect y="${H - 260}" width="${W}" height="260" fill="url(#mist)"/>
</svg>`;
}

// Exhibition colonnade receding into mist — footer environment.
function colonnade() {
  const W = 1600;
  const H = 520;
  const cols = Array.from({ length: 11 }, (_, i) => {
    const t = i / 10;
    const x = 80 + t * (W - 160);
    const depth = 1 - Math.abs(t - 0.5) * 2;
    const h = 300 - depth * 120;
    const w = 46 - depth * 22;
    const o = 0.55 - depth * 0.35;
    return `<rect x="${(x - w / 2).toFixed(1)}" y="${(H - 80 - h).toFixed(1)}" width="${w.toFixed(1)}" height="${h.toFixed(1)}" fill="url(#col)" opacity="${o.toFixed(2)}"/>
    <rect x="${(x - w / 2 - 6).toFixed(1)}" y="${(H - 80 - h - 10).toFixed(1)}" width="${(w + 12).toFixed(1)}" height="10" fill="#1c201c" opacity="${o.toFixed(2)}"/>`;
  }).join("");
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" preserveAspectRatio="xMidYMax slice">
  <defs>
    <linearGradient id="sky" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#070807"/><stop offset="1" stop-color="#101310"/></linearGradient>
    <linearGradient id="col" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#0d0f0d"/><stop offset=".5" stop-color="#1d211d"/><stop offset="1" stop-color="#0a0c0a"/></linearGradient>
    <linearGradient id="mist" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#cfd8cf" stop-opacity="0"/><stop offset="1" stop-color="#cfd8cf" stop-opacity="0.08"/></linearGradient>
    <radialGradient id="glow" cx="50%" cy="100%" r="50%"><stop offset="0" stop-color="#8ff0b4" stop-opacity="0.07"/><stop offset="1" stop-color="#8ff0b4" stop-opacity="0"/></radialGradient>
  </defs>
  <rect width="${W}" height="${H}" fill="url(#sky)"/>
  <rect width="${W}" height="${H}" fill="url(#glow)"/>
  ${cols}
  <rect y="${H - 80}" width="${W}" height="80" fill="#080908"/>
  <rect y="${H - 240}" width="${W}" height="240" fill="url(#mist)"/>
</svg>`;
}

writeFileSync(join(out, "vault.svg"), vault());
writeFileSync(join(out, "colonnade.svg"), colonnade());
console.log("Wrote atmosphere art");
