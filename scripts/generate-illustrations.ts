/**
 * Generates the Genesis studio illustrations in public/assets/genesis.
 * These are editorial artworks (clearly labelled "Studio illustration" in the UI), not photos
 * of the actual pool assets, and carry no brand marks. Replace with real photography in /admin.
 *
 *   pnpm tsx scripts/generate-illustrations.ts
 */
import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";

const out = join(import.meta.dirname, "..", "public", "assets", "genesis");
mkdirSync(out, { recursive: true });

const r2 = (n: number) => Math.round(n * 100) / 100;
const polar = (cx: number, cy: number, r: number, deg: number) => {
  const a = ((deg - 90) * Math.PI) / 180;
  return [r2(cx + r * Math.cos(a)), r2(cy + r * Math.sin(a))] as const;
};

function ticks(cx: number, cy: number, r1: number, r2_: number, count: number, attrs: string, skip?: (i: number) => boolean) {
  let s = "";
  for (let i = 0; i < count; i++) {
    if (skip?.(i)) continue;
    const deg = (360 / count) * i;
    const [x1, y1] = polar(cx, cy, r1, deg);
    const [x2, y2] = polar(cx, cy, r2_, deg);
    s += `<line x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}" ${attrs}/>`;
  }
  return s;
}

function baton(cx: number, cy: number, deg: number, rIn: number, len: number, w: number, fill: string, stroke: string, lume?: string) {
  return `<g transform="rotate(${deg} ${cx} ${cy})"><rect x="${cx - w / 2}" y="${cy - rIn - len}" width="${w}" height="${len}" rx="${w / 3}" fill="${fill}" stroke="${stroke}" stroke-width="1.6"/>${
    lume ? `<rect x="${cx - w / 4}" y="${cy - rIn - len + 4}" width="${w / 2}" height="${len - 8}" rx="${w / 6}" fill="${lume}"/>` : ""
  }</g>`;
}

function hand(cx: number, cy: number, deg: number, length: number, width: number, fill: string, stroke: string, lume?: string) {
  const tail = 18;
  return `<g transform="rotate(${deg} ${cx} ${cy})"><path d="M${cx - width / 2} ${cy + tail} L${cx - width / 2} ${cy - length + width} L${cx} ${cy - length} L${cx + width / 2} ${cy - length + width} L${cx + width / 2} ${cy + tail} Z" fill="${fill}" stroke="${stroke}" stroke-width="1.8" stroke-linejoin="round"/>${
    lume ? `<rect x="${cx - width / 4}" y="${cy - length + width + 6}" width="${width / 2}" height="${length * 0.55}" rx="${width / 6}" fill="${lume}"/>` : ""
  }</g>`;
}

function bracelet(cx: number, yFrom: number, yTo: number, wOuter: number, wCenter: number, rows: number, id: string) {
  let s = "";
  const h = (yTo - yFrom) / rows;
  for (let i = 0; i < rows; i++) {
    const y = yFrom + i * h;
    s += `<rect x="${cx - wOuter / 2}" y="${r2(y)}" width="${wOuter}" height="${r2(h - 2)}" rx="4" fill="url(#${id}-brushed)"/>`;
    s += `<rect x="${cx - wCenter / 2}" y="${r2(y + 1)}" width="${wCenter}" height="${r2(h - 4)}" rx="5" fill="url(#${id}-polished)"/>`;
  }
  return s;
}

/** Dark museum backdrop: a single overhead spotlight falling onto a plinth. */
const backdrop = (id: string, _a?: string, _b?: string) => `
  <radialGradient id="${id}-bg" cx="50%" cy="22%" r="85%">
    <stop offset="0" stop-color="#262a26"/><stop offset=".45" stop-color="#121512"/><stop offset="1" stop-color="#060706"/>
  </radialGradient>
  <filter id="${id}-shadow" x="-30%" y="-30%" width="160%" height="160%"><feGaussianBlur stdDeviation="22"/></filter>`;

const steel = (id: string) => `
  <linearGradient id="${id}-steel" x1="0" y1="0" x2="1" y2="1">
    <stop offset="0" stop-color="#fbfbfa"/><stop offset=".35" stop-color="#c9cccb"/><stop offset=".6" stop-color="#f1f2f1"/><stop offset="1" stop-color="#8d9292"/>
  </linearGradient>
  <linearGradient id="${id}-brushed" x1="0" y1="0" x2="1" y2="0">
    <stop offset="0" stop-color="#8f9494"/><stop offset=".25" stop-color="#d4d7d6"/><stop offset=".5" stop-color="#b9bdbc"/><stop offset=".75" stop-color="#d9dcdb"/><stop offset="1" stop-color="#868b8b"/>
  </linearGradient>
  <linearGradient id="${id}-polished" x1="0" y1="0" x2="1" y2="0">
    <stop offset="0" stop-color="#e9ebea"/><stop offset=".5" stop-color="#ffffff"/><stop offset="1" stop-color="#c3c7c6"/>
  </linearGradient>`;

// ── Chronograph, white dial, black sub-dials ────────────────────────────────
function chronograph(viewBox: string) {
  const cx = 400;
  const cy = 400;
  const sub = (x: number, y: number) => `
    <circle cx="${x}" cy="${y}" r="41" fill="url(#c-sub)"/>
    <circle cx="${x}" cy="${y}" r="41" fill="none" stroke="#d9dcdb" stroke-width="3.5"/>
    <circle cx="${x}" cy="${y}" r="35.5" fill="none" stroke="#4a4d4d" stroke-width="0.8"/>
    ${ticks(x, y, 30, 35, 30, 'stroke="#f2f2f2" stroke-width="1.1"')}
    ${ticks(x, y, 27, 35, 6, 'stroke="#ffffff" stroke-width="2"')}
    <g transform="rotate(${x < cx ? -40 : y > cy ? 110 : 25} ${x} ${y})"><rect x="${x - 1.4}" y="${y - 29}" width="2.8" height="33" rx="1.4" fill="#f5f5f5"/></g>
    <circle cx="${x}" cy="${y}" r="3.2" fill="#e8e8e8"/>`;

  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${viewBox}" width="800" height="800">
  <defs>
    ${backdrop("c", "#fbfbf8", "#dfe6df")}
    ${steel("c")}
    <radialGradient id="c-bezel" cx="40%" cy="30%" r="80%"><stop offset="0" stop-color="#2c2f2f"/><stop offset="1" stop-color="#040505"/></radialGradient>
    <radialGradient id="c-dial" cx="42%" cy="35%" r="75%"><stop offset="0" stop-color="#ffffff"/><stop offset="1" stop-color="#eceae4"/></radialGradient>
    <radialGradient id="c-sub" cx="40%" cy="35%" r="80%"><stop offset="0" stop-color="#2a2d2d"/><stop offset="1" stop-color="#050606"/></radialGradient>
    <linearGradient id="c-glass" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#fff" stop-opacity=".55"/><stop offset=".45" stop-color="#fff" stop-opacity="0"/></linearGradient>
    <path id="c-tachy" d="M ${cx} ${cy - 178} a 178 178 0 1 1 -0.01 0"/>
  </defs>
  <rect x="-400" y="-400" width="1600" height="1600" fill="url(#c-bg)"/>
  <ellipse cx="${cx + 18}" cy="${cy + 40}" rx="240" ry="250" fill="#0d1a12" opacity=".7" filter="url(#c-shadow)"/>
  ${bracelet(cx, -20, 196, 232, 92, 4, "c")}
  ${bracelet(cx, 604, 820, 232, 92, 4, "c")}
  <rect x="${cx - 142}" y="${cy - 250}" width="284" height="500" rx="70" fill="url(#c-steel)"/>
  <rect x="${cx - 142}" y="${cy - 250}" width="284" height="500" rx="70" fill="none" stroke="#7d8282" stroke-opacity=".4"/>
  <g fill="url(#c-steel)" stroke="#6f7474" stroke-opacity=".5">
    <rect x="${cx + 196}" y="${cy - 128}" width="34" height="30" rx="6" transform="rotate(-28 ${cx + 205} ${cy - 113})"/>
    <rect x="${cx + 196}" y="${cy + 98}" width="34" height="30" rx="6" transform="rotate(28 ${cx + 205} ${cy + 113})"/>
    <rect x="${cx + 204}" y="${cy - 22}" width="34" height="44" rx="8"/>
  </g>
  ${ticks(cx + 236, cy, 0, 0, 1, "")}
  <circle cx="${cx}" cy="${cy}" r="214" fill="url(#c-steel)"/>
  <circle cx="${cx}" cy="${cy}" r="214" fill="none" stroke="#6f7474" stroke-opacity=".45" stroke-width="1.5"/>
  <circle cx="${cx}" cy="${cy}" r="199" fill="url(#c-bezel)"/>
  <circle cx="${cx}" cy="${cy}" r="160" fill="none" stroke="#9aa0a0" stroke-width="3"/>
  ${ticks(cx, cy, 186, 196, 60, 'stroke="#f2f2f2" stroke-width="1.2" stroke-opacity=".9"')}
  <text font-family="Helvetica, Arial, sans-serif" font-size="13" font-weight="600" letter-spacing="3.1" fill="#f4f4f4">
    <textPath href="#c-tachy" startOffset="1%">TACHYMETRE   400   300   240   200   180   150   135   120   110   100   90   80   70   65   60</textPath>
  </text>
  <circle cx="${cx}" cy="${cy}" r="158" fill="url(#c-dial)"/>
  ${ticks(cx, cy, 146, 154, 240, 'stroke="#2f3131" stroke-width=".5" stroke-opacity=".55"')}
  ${ticks(cx, cy, 143, 154, 60, 'stroke="#1b1d1d" stroke-width="1.1"')}
  ${[1, 2, 4, 5, 7, 8, 10, 11].map((h) => baton(cx, cy, h * 30, 104, 34, 9, "#f7f7f5", "#3a3c3c", "#ede7d2")).join("")}
  ${baton(cx - 7, cy, 0, 104, 36, 8, "#f7f7f5", "#3a3c3c", "#ede7d2")}${baton(cx + 7, cy, 0, 104, 36, 8, "#f7f7f5", "#3a3c3c", "#ede7d2")}
  ${sub(cx - 74, cy)}${sub(cx + 74, cy)}${sub(cx, cy + 76)}
  <rect x="${cx - 26}" y="${cy - 82}" width="52" height="3" rx="1.5" fill="#1d1f1f" opacity=".85"/>
  <rect x="${cx - 18}" y="${cy - 73}" width="36" height="2" rx="1" fill="#1d1f1f" opacity=".5"/>
  ${hand(cx, cy, -58, 86, 12, "#f8f8f6", "#262828", "#ece5cc")}
  ${hand(cx, cy, 58, 132, 10, "#f8f8f6", "#262828", "#ece5cc")}
  <g transform="rotate(0 ${cx} ${cy})"><rect x="${cx - 1}" y="${cy - 150}" width="2" height="176" fill="#1a1c1c"/></g>
  <circle cx="${cx}" cy="${cy}" r="8" fill="url(#c-steel)" stroke="#3a3c3c"/>
  <path d="M ${cx - 150} ${cy - 40} A 158 158 0 0 1 ${cx + 40} ${cy - 152} L ${cx + 10} ${cy - 120} A 128 128 0 0 0 ${cx - 120} ${cy - 30} Z" fill="url(#c-glass)" opacity=".7"/>
</svg>`;
}

// ── Integrated-bracelet sports watch, blue embossed dial ────────────────────
function sportsWatch() {
  const cx = 400;
  const cy = 400;
  let lines = "";
  for (let y = 250; y <= 550; y += 7) {
    lines += `<rect x="250" y="${y}" width="300" height="3.2" fill="#ffffff" opacity=".07"/>`;
  }
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 800 800" width="800" height="800">
  <defs>
    ${backdrop("n", "#fbfbf8", "#dde3e8")}
    ${steel("n")}
    <radialGradient id="n-dial" cx="40%" cy="30%" r="85%"><stop offset="0" stop-color="#2d5d93"/><stop offset=".6" stop-color="#163b66"/><stop offset="1" stop-color="#0b2140"/></radialGradient>
    <clipPath id="n-clip"><path d="M ${cx - 122} ${cy - 128} Q ${cx} ${cy - 160} ${cx + 122} ${cy - 128} Q ${cx + 156} ${cy} ${cx + 122} ${cy + 128} Q ${cx} ${cy + 160} ${cx - 122} ${cy + 128} Q ${cx - 156} ${cy} ${cx - 122} ${cy - 128} Z"/></clipPath>
  </defs>
  <rect width="800" height="800" fill="url(#n-bg)"/>
  <ellipse cx="${cx + 16}" cy="${cy + 40}" rx="230" ry="260" fill="#0b1a2c" opacity=".25" filter="url(#n-shadow)"/>
  ${bracelet(cx, -20, 200, 250, 70, 5, "n")}
  ${bracelet(cx, 600, 820, 250, 70, 5, "n")}
  <rect x="${cx - 236}" y="${cy - 52}" width="472" height="104" rx="40" fill="url(#n-steel)" stroke="#727777" stroke-opacity=".4"/>
  <path d="M ${cx - 176} ${cy - 190} Q ${cx} ${cy - 236} ${cx + 176} ${cy - 190} Q ${cx + 222} ${cy} ${cx + 176} ${cy + 190} Q ${cx} ${cy + 236} ${cx - 176} ${cy + 190} Q ${cx - 222} ${cy} ${cx - 176} ${cy - 190} Z" fill="url(#n-steel)" stroke="#6d7272" stroke-opacity=".5"/>
  <path d="M ${cx - 146} ${cy - 156} Q ${cx} ${cy - 192} ${cx + 146} ${cy - 156} Q ${cx + 184} ${cy} ${cx + 146} ${cy + 156} Q ${cx} ${cy + 192} ${cx - 146} ${cy + 156} Q ${cx - 184} ${cy} ${cx - 146} ${cy - 156} Z" fill="url(#n-brushed)" opacity=".9"/>
  <rect x="${cx + 214}" y="${cy - 20}" width="30" height="40" rx="8" fill="url(#n-steel)"/>
  <g clip-path="url(#n-clip)"><rect x="200" y="200" width="400" height="400" fill="url(#n-dial)"/>${lines}</g>
  ${[0, 1, 2, 4, 5, 6, 7, 8, 9, 10, 11].map((h) => baton(cx, cy, h * 30, 96, 30, 9, "#f2f3f2", "#c9cccb", "#e8f0e6")).join("")}
  <rect x="${cx + 104}" y="${cy - 11}" width="26" height="22" rx="3" fill="#ffffff" stroke="#c9cccb"/>
  ${hand(cx, cy, -58, 82, 12, "#f1f2f1", "#c3c6c5", "#e6efe4")}
  ${hand(cx, cy, 58, 124, 10, "#f1f2f1", "#c3c6c5", "#e6efe4")}
  <rect x="${cx - 1}" y="${cy - 136}" width="2" height="158" fill="#f4f4f4"/>
  <circle cx="${cx}" cy="${cy}" r="7" fill="url(#n-steel)"/>
</svg>`;
}

// ── High-top sneaker, grey / white ──────────────────────────────────────────
function sneaker() {
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 800 800" width="800" height="800">
  <defs>
    ${backdrop("s", "#fbfbf8", "#e4e4e0")}
    <linearGradient id="s-grey" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#c9ced3"/><stop offset="1" stop-color="#9aa2aa"/></linearGradient>
    <linearGradient id="s-white" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#ffffff"/><stop offset="1" stop-color="#e7e7e3"/></linearGradient>
    <pattern id="s-oblique" width="22" height="12" patternUnits="userSpaceOnUse" patternTransform="rotate(-18)">
      <rect width="22" height="12" fill="#eef0f2"/><path d="M1 3h8M12 9h8" stroke="#8d96a0" stroke-width="2.2" stroke-linecap="round"/>
    </pattern>
  </defs>
  <rect width="800" height="800" fill="url(#s-bg)"/>
  <ellipse cx="410" cy="600" rx="300" ry="34" fill="#20262c" opacity=".22" filter="url(#s-shadow)"/>
  <path d="M120 560 Q118 520 160 512 L640 512 Q700 516 704 556 Q706 590 660 596 L170 600 Q122 598 120 560 Z" fill="#a8b0b8"/>
  <path d="M128 545 Q128 505 170 500 L630 500 Q690 504 694 540 Q692 566 650 570 L170 574 Q130 572 128 545 Z" fill="url(#s-white)" stroke="#d2d4d0"/>
  <path d="M170 500 L190 330 Q200 210 270 190 L370 176 Q408 172 410 210 L414 330 Q470 350 560 380 Q650 410 680 460 Q700 500 640 500 Z" fill="url(#s-white)" stroke="#cfd2d0"/>
  <path d="M186 360 Q196 250 262 222 L340 210 Q372 208 372 240 L376 330 L300 360 Z" fill="url(#s-grey)"/>
  <path d="M520 372 Q610 400 662 446 Q690 480 650 498 L520 498 Q470 470 480 420 Z" fill="url(#s-grey)"/>
  <path d="M170 498 L186 380 L300 360 L330 440 L300 498 Z" fill="url(#s-grey)"/>
  <path d="M210 470 Q340 430 470 400 Q560 382 640 360 Q560 410 470 440 Q360 470 230 486 Z" fill="url(#s-oblique)" stroke="#9aa2aa" stroke-width="1.5"/>
  <path d="M378 214 L414 330" stroke="#b9bfc5" stroke-width="16" stroke-linecap="round"/>
  ${[0, 1, 2, 3, 4, 5].map((i) => `<path d="M${382 + i * 22} ${236 + i * 22} l40 -12" stroke="#ffffff" stroke-width="7" stroke-linecap="round"/><path d="M${382 + i * 22} ${236 + i * 22} l40 -12" stroke="#d4d6d3" stroke-width="1"/>`).join("")}
  <path d="M190 330 Q196 220 268 196" fill="none" stroke="#ffffff" stroke-width="2" stroke-dasharray="5 5" opacity=".9"/>
  <circle cx="232" cy="290" r="15" fill="#eef0f2" stroke="#9aa2aa"/>
</svg>`;
}

// ── Structured top-handle bag ───────────────────────────────────────────────
function bag() {
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 800 800" width="800" height="800">
  <defs>
    ${backdrop("b", "#fbfbf8", "#e8e4dc")}
    <linearGradient id="b-leather" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#c99a62"/><stop offset=".55" stop-color="#ad7944"/><stop offset="1" stop-color="#8a5c31"/></linearGradient>
    <linearGradient id="b-flap" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#b98650"/><stop offset="1" stop-color="#9c6a3a"/></linearGradient>
    <linearGradient id="b-metal" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#f7f7f6"/><stop offset=".5" stop-color="#bfc3c4"/><stop offset="1" stop-color="#eceeee"/></linearGradient>
  </defs>
  <rect width="800" height="800" fill="url(#b-bg)"/>
  <ellipse cx="410" cy="640" rx="270" ry="30" fill="#3a2a18" opacity=".25" filter="url(#b-shadow)"/>
  <path d="M290 330 Q290 170 400 170 Q510 170 510 330" fill="none" stroke="#8f5f33" stroke-width="26" stroke-linecap="round"/>
  <path d="M290 330 Q290 170 400 170 Q510 170 510 330" fill="none" stroke="#c99a62" stroke-width="18" stroke-linecap="round"/>
  <path d="M250 320 L550 320 Q600 320 610 370 L650 600 Q656 640 616 640 L184 640 Q144 640 150 600 L190 370 Q200 320 250 320 Z" fill="url(#b-leather)"/>
  <path d="M250 320 L550 320 Q600 320 610 370 L650 600 Q656 640 616 640 L184 640 Q144 640 150 600 L190 370 Q200 320 250 320 Z" fill="none" stroke="#f1dcc0" stroke-width="2" stroke-dasharray="6 6" opacity=".55" transform="translate(0 0) scale(1)"/>
  <path d="M206 330 L594 330 L578 448 Q400 470 222 448 Z" fill="url(#b-flap)"/>
  <path d="M222 440 Q400 462 578 440" fill="none" stroke="#f1dcc0" stroke-width="2" stroke-dasharray="6 6" opacity=".6"/>
  <rect x="280" y="404" width="240" height="30" rx="6" fill="#9c6a3a" stroke="#f1dcc0" stroke-opacity=".5" stroke-dasharray="5 5"/>
  <rect x="372" y="398" width="56" height="44" rx="8" fill="url(#b-metal)" stroke="#8f9496"/>
  <rect x="390" y="406" width="20" height="28" rx="4" fill="url(#b-metal)" stroke="#8f9496"/>
  <path d="M528 430 q0 40 10 60" stroke="#8a5c31" stroke-width="6" fill="none"/>
  <rect x="516" y="488" width="46" height="40" rx="8" fill="url(#b-metal)" stroke="#8f9496"/>
  <path d="M526 490 v-14 a13 13 0 0 1 26 0 v14" fill="none" stroke="#a9adae" stroke-width="6"/>
</svg>`;
}

writeFileSync(join(out, "rolex-daytona-panda.svg"), chronograph("0 0 800 800"));
writeFileSync(join(out, "rolex-daytona-panda-detail.svg"), chronograph("220 220 360 360"));
writeFileSync(join(out, "patek-nautilus-5711.svg"), sportsWatch());
writeFileSync(join(out, "air-jordan-1-dior.svg"), sneaker());
writeFileSync(join(out, "hermes-birkin-25.svg"), bag());
console.log("Wrote illustrations to public/assets/genesis");
