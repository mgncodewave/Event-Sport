import { connection, NextResponse } from "next/server";
import { z } from "zod";
import { getAuthContext } from "@/server/auth/guards";
import { proofLink } from "@/server/payments/manual";

const HEADERS = { "Cache-Control": "no-store", "Referrer-Policy": "no-referrer", "X-Robots-Tag": "noindex" } as const;

/**
 * E2: opens the screenshot of a transfer through a signed link valid 5 minutes. Row security decides who may: the
 * participant who sent it and the event's finance and managers. Not found and not yours look the same.
 */
export async function GET(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  await connection();
  const { id } = await params;
  if (!z.uuid().safeParse(id).success) return new NextResponse(null, { status: 404, headers: HEADERS });
  const context = await getAuthContext();
  if (!context) return new NextResponse(null, { status: 401, headers: HEADERS });
  const link = await proofLink(context.supabase, id);
  if (!link) return new NextResponse(null, { status: 404, headers: HEADERS });
  return NextResponse.redirect(link, { status: 303, headers: HEADERS });
}
