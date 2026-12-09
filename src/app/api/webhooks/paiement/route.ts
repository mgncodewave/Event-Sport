import { connection, NextResponse } from "next/server";
import { notificationDeps } from "@/server/payments/context";
import { handleNotification } from "@/server/payments/flows";

/**
 * The aggregator's notification (doc 09 §8.2). Reads the RAW body (the signature covers its exact bytes), verifies it,
 * records it once whatever the number of times it arrives, and answers fast. A forged or stale one is refused (401),
 * logged, and alerts Finance from the third in ten minutes. No session here: the signature is the only credential.
 */
export async function POST(request: Request) {
  await connection();
  const rawBody = await request.text();
  const result = await handleNotification(notificationDeps(), rawBody, request.headers);
  return NextResponse.json(result.body, { status: result.status, headers: { "Cache-Control": "no-store" } });
}
