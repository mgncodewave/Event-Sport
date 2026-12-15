import { ImageResponse } from "next/og";
import { firstDayLabel } from "@/features/catalog/share";
import { findPublicEvent } from "@/server/catalog/find";
import { sec_event } from "@/messages/sections/event";
import { sec_app } from "@/messages/sections/app";

const messages = { event: sec_event, app: sec_app } as const;

export const alt = messages.event.shareImageAlt("Events Sporting");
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
        background: "linear-gradient(135deg, #050d0b 0%, #1b3a2e 100%)",
        color: "#ffffff",
      }}
    >
      <div style={{ display: "flex", flexDirection: "column", gap: 24 }}>
        <div style={{ display: "flex", gap: 8 }}>
          <div style={{ width: 72, height: 10, background: "#b8f23b" }} />
          <div style={{ width: 72, height: 10, background: "#ff704d" }} />
          <div style={{ width: 72, height: 10, background: "#1d6b3a" }} />
        </div>
        {event && <div style={{ display: "flex", fontSize: 34, fontWeight: 700, color: "#b8f23b" }}>{event.sport}</div>}
        <div style={{ display: "flex", fontSize: name.length > 40 ? 68 : 88, fontWeight: 700, lineHeight: 1.05 }}>
          {name}
        </div>
        <div style={{ display: "flex", fontSize: 36, color: "rgba(255,255,255,0.88)" }}>{clip(details, 110)}</div>
      </div>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-end" }}>
        <div style={{ display: "flex", fontSize: 40, fontWeight: 700, letterSpacing: 2, textTransform: "uppercase" }}>
          {messages.app.name}
        </div>
        <div
          style={{
            display: "flex",
            fontSize: 32,
            fontWeight: 700,
            color: "#050d0b",
            background: "#b8f23b",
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
