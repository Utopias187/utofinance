import { ImageResponse } from "next/og";
import { SITE } from "@/lib/site";

export const alt = `${SITE.name} - ${SITE.tagline}`;
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

export default function OpengraphImage() {
  return new ImageResponse(
    (
      <div style={{ display: "flex", flexDirection: "column", justifyContent: "space-between", width: "100%", height: "100%", padding: 72, background: "#0f1419", color: "#eef2f6", fontFamily: "sans-serif" }}>
        <div style={{ display: "flex", alignItems: "center", gap: 20 }}>
          <div style={{ display: "flex", alignItems: "center", justifyContent: "center", width: 72, height: 72, borderRadius: 18, background: "#0d6b66", fontSize: 44, fontWeight: 700 }}>U</div>
          <div style={{ fontSize: 44, fontWeight: 700 }}>{SITE.name}</div>
        </div>
        <div style={{ display: "flex", flexDirection: "column", gap: 20 }}>
          <div style={{ fontSize: 64, fontWeight: 700, lineHeight: 1.1, maxWidth: 960 }}>{SITE.tagline}</div>
          <div style={{ fontSize: 30, color: "#9fb0c0", maxWidth: 960 }}>Income, budgets, goals and investments, calculated to the cent by a Rust engine running in your browser.</div>
        </div>
        <div style={{ display: "flex", gap: 16, fontSize: 24, color: "#7fe0cf" }}>Local-first · Exact decimal math · Open source</div>
      </div>
    ),
    size,
  );
}
