import { connection, NextResponse } from "next/server";
import { serverEnv } from "@/lib/env";
import { emailProvider, MockEmailProvider } from "@/server/email";

/**
 * Local and test inbox of the mock e-mail provider (codes are never logged). 404 in staging and production.
 * GET /api/dev/email?email=moi@exemple.test          -> latest messages for that address (JSON)
 * GET /api/dev/email?email=moi@exemple.test&voir=1   -> the latest message rendered as the person would see it
 */
export async function GET(request: Request) {
  await connection(); // never prerendered: reads secrets and request data at runtime
  const env = serverEnv();
  const provider = emailProvider();
  if (!(env.APP_ENV === "local" || env.APP_ENV === "test") || !(provider instanceof MockEmailProvider)) {
    return new NextResponse(null, { status: 404 });
  }
  const params = new URL(request.url).searchParams;
  const list = provider.messagesFor(params.get("email") ?? "").slice(0, 5);
  if (params.get("voir") === "1") {
    const latest = list[0];
    if (!latest) return new NextResponse("Aucun e-mail pour cette adresse.", { status: 404 });
    return new NextResponse(latest.html, {
      headers: { "Content-Type": "text/html; charset=utf-8", "Cache-Control": "no-store" },
    });
  }
  return NextResponse.json(
    { messages: list.map(({ id, to, subject, text, at }) => ({ id, to, subject, text, at })) },
    { headers: { "Cache-Control": "no-store" } },
  );
}
