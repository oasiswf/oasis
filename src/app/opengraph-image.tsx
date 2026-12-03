import { ImageResponse } from "next/og";

export const alt = "Oasis — Fractional RWA Pools on Elysium";
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

export default function OpengraphImage() {
  return new ImageResponse(
    (
      <div
        style={{
          width: "100%",
          height: "100%",
          display: "flex",
          flexDirection: "column",
          justifyContent: "space-between",
          padding: 72,
          background: "linear-gradient(135deg, #f6f5ef 0%, #eef0e6 55%, #dff7e7 100%)",
          color: "#0b0c0b",
        }}
      >
        <div style={{ display: "flex", alignItems: "center", gap: 18 }}>
          <div style={{ width: 44, height: 44, borderRadius: 999, border: "6px solid #0b0c0b", display: "flex", alignItems: "center", justifyContent: "center" }}>
            <div style={{ width: 18, height: 18, borderRadius: 999, background: "#8ef0b5" }} />
          </div>
          <div style={{ fontSize: 26, letterSpacing: 12, fontWeight: 600 }}>OASIS</div>
        </div>
        <div style={{ display: "flex", flexDirection: "column" }}>
          <div style={{ fontSize: 84, lineHeight: 1, fontWeight: 600, letterSpacing: -3, maxWidth: 900 }}>Own rare assets fractionally.</div>
          <div style={{ marginTop: 24, fontSize: 30, color: "#55574f" }}>Rare assets. Clear pools. Onchain ownership.</div>
        </div>
        <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
          <div style={{ display: "flex", background: "#090a09", color: "#8ef0b5", padding: "10px 20px", borderRadius: 999, fontSize: 22, fontWeight: 600 }}>
            Built on Elysium
          </div>
        </div>
      </div>
    ),
    size,
  );
}
