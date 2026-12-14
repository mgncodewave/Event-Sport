import { connection, NextResponse } from "next/server";
import { publicEnv, serverEnv } from "@/lib/env";
import {
  emailKinds,
  notificationKinds,
  renderNotification,
  type NotificationKind,
  type NotificationVars,
} from "@/messages/notifications";

/** Sample values, clearly fictitious (seed data only). */
const sample: NotificationVars = {
  event: "Exemple Weekend Cup",
  venue: "Stade Exemple",
  startsAt: new Date(Date.now() + 3 * 86_400_000),
  person: "Exemple",
  amount: 5000,
  until: new Date(Date.now() + 86_400_000),
  cash: false,
  reason: "unreadable",
  docType: "identity",
  missing: "payment",
  count: 3,
  category: "Exemple seniors",
  percent: 80,
};
const kinds: readonly NotificationKind[] = [...notificationKinds, ...emailKinds];

/**
 * Local preview of the e-mail templates (lot E1). 404 in staging and production.
 * GET /api/dev/email/apercu                          -> list of kinds
 * GET /api/dev/email/apercu?type=payment.declared    -> the e-mail as the person sees it (&format=texte: plain text, &public=parent)
 */
export async function GET(request: Request) {
  await connection();
  const env = serverEnv();
  if (!(env.APP_ENV === "local" || env.APP_ENV === "test")) return new NextResponse(null, { status: 404 });
  const params = new URL(request.url).searchParams;
  const kind = kinds.find((k) => k === params.get("type"));
  if (!kind) return NextResponse.json({ kinds }, { headers: { "Cache-Control": "no-store" } });
  const message = renderNotification({
    kind,
    audience: params.get("public") === "parent" ? "guardian" : "self",
    vars: sample,
    baseUrl: publicEnv().NEXT_PUBLIC_APP_URL,
    now: new Date(),
    registrationId: "00000000-0000-4000-8000-000000000001",
    eventId: "00000000-0000-4000-8000-0000000e0001",
  });
  const asText = params.get("format") === "texte";
  return new NextResponse(asText ? `${message.email.subject}\n\n${message.email.text}` : message.email.html, {
    headers: { "Content-Type": `${asText ? "text/plain" : "text/html"}; charset=utf-8`, "Cache-Control": "no-store" },
  });
}
