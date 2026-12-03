import { ImageResponse } from "next/og";
import { firstDayLabel } from "@/features/catalog/share";
import { findPublicEvent } from "@/server/catalog/find";
import { messages } from "@/messages/fr";

export const alt = messages.event.shareImageAlt("Event Sport");
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

const MAX_NAME = 80;
const clip = (text: string, max: number) => (text.length > max ? `${text.slice(0, max - 1).trimEnd()}…` : text);

/** Share image of an event (1200 x 630): what WhatsApp, Facebook and others show when the link is posted. */
export default async function Image({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const event = await findPublicEvent(slug);
  const name = event ? clip(event.name, MAX_NAME) : messages.app.name;
  const details = event
    ? [firstDayLabel(event), event.venue.trim()].filter(Boolean).join("  ·  ")
    : messages.app.tagline;

  return new ImageResponse(
    <div
      style={{
        width: "100%",
        height: "100%",
        display: "flex",
        flexDirection: "column",
        justifyContent: "space-between",
        padding: "64px 72px",
        background: "linear-gradient(135deg, #00061c 0%, #003a9b 100%)",
        color: "#ffffff",
      }}
    >
      <div style={{ display: "flex", flexDirection: "column", gap: 24 }}>
        <div style={{ display: "flex", gap: 8 }}>
          <div style={{ width: 72, height: 10, background: "#00c455" }} />
          <div style={{ width: 72, height: 10, background: "#fcab0a" }} />
          <div style={{ width: 72, height: 10, background: "#5b8def" }} />
        </div>
        {event && <div style={{ display: "flex", fontSize: 34, fontWeight: 700, color: "#ffc72c" }}>{event.sport}</div>}
        <div style={{ display: "flex", fontSize: name.length > 40 ? 68 : 88, fontWeight: 700, lineHeight: 1.05 }}>
          {name}
        </div>
        <div style={{ display: "flex", fontSize: 36, color: "rgba(255,255,255,0.88)" }}>{clip(details, 110)}</div>
      </div>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-end" }}>
        <div style={{ display: "flex", fontSize: 40, fontWeight: 700, letterSpacing: 2, textTransform: "uppercase" }}>
          {messages.app.name} · {messages.app.organization}
        </div>
        <div
          style={{
            display: "flex",
            fontSize: 32,
            fontWeight: 700,
            color: "#00061c",
            background: "#ffc72c",
            padding: "14px 32px",
            borderRadius: 999,
          }}
        >
          {messages.event.cta.register}
        </div>
      </div>
    </div>,
    size,
  );
}
