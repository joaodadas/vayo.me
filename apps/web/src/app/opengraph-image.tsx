import { ImageResponse } from "next/og";

export const alt = "Acervo";
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";
export default function AcervoPreview() {
  return new ImageResponse(
    <div style={{ width: "100%", height: "100%", display: "flex", flexDirection: "column", justifyContent: "center", alignItems: "center", background: "#191919", color: "#fff" }}>
      <div style={{ fontSize: 90, letterSpacing: 8 }}>ACERVO</div>
      <div style={{ fontSize: 32, marginTop: 20, color: "#999" }}>A home for your most amazing finds.</div>
    </div>, size
  );
}
