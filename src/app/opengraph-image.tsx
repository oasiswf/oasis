import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { ImageResponse } from "next/og";

export const alt = "Oasis — Fractional RWA Pools on Elysium";
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

// Official Oasis lockup (cream + mint on transparent). Read once at module scope.
const logoSrc = `data:image/png;base64,${await readFile(join(process.cwd(), "public/brand/oasis-logo.png"), "base64")}`;

export default function OpengraphImage() {
  return new ImageResponse(
    (
      <div
        style={{
          width: "100%",
          height: "100%",
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
          padding: "0 88px",
          background: "radial-gradient(ellipse at 22% 45%, #14201a 0%, #070807 62%)",
          color: "#f4ecdd",
        }}
      >
        <img src={logoSrc} width={438} height={301} alt="" />
        <div style={{ display: "flex", flexDirection: "column", alignItems: "flex-end", maxWidth: 520 }}>
          <div style={{ fontSize: 58, lineHeight: 1.05, letterSpacing: -1.5, textAlign: "right" }}>Own rare assets fractionally.</div>
          <div style={{ marginTop: 22, fontSize: 26, color: "#a9ab9f", textAlign: "right" }}>Rare assets. Clear pools. Onchain ownership.</div>
          <div
            style={{
              display: "flex",
              marginTop: 36,
              border: "1.5px solid #2c3a31",
              color: "#8ef0b5",
              padding: "10px 22px",
              borderRadius: 999,
              fontSize: 22,
            }}
          >
            Built on Elysium
          </div>
        </div>
      </div>
    ),
    size,
  );
}
