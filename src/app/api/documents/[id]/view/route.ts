import { connection, NextResponse } from "next/server";
import { z } from "zod";
import { toAppError } from "@/lib/errors";
import { log } from "@/lib/log";
import { getAuthContext } from "@/server/auth/guards";
import { documentDeps, documentLinkKey } from "@/server/documents/context";
import { openDocument } from "@/server/documents/review";
import { verifyViewLink } from "@/server/documents/view-link";

/** Never kept by the browser, a proxy or a service worker, never guessed, never framed by another site. */
const PRIVATE_HEADERS = {
  "Cache-Control": "no-store, max-age=0",
  Pragma: "no-cache",
  "X-Content-Type-Options": "nosniff",
  "X-Robots-Tag": "noindex, nofollow",
  "Referrer-Policy": "no-referrer",
  "Cross-Origin-Resource-Policy": "same-origin",
  Vary: "Cookie, Sec-Fetch-Dest",
} as const;

const refuse = (status: number) => new NextResponse(null, { status, headers: PRIVATE_HEADERS });

/**
 * Opens one document for a verifier (S14). The address carries a signed 5-minute link bound to this document and this
 * account; the database then checks the role for THIS event, the second factor and the hourly quota, and logs the
 * opening (or the refusal). The answer is the document with the reviewer's name burned in. No download name.
 */
export async function GET(request: Request, { params }: { params: Promise<{ id: string }> }) {
  await connection();
  const { id } = await params;
  if (!z.uuid().safeParse(id).success) return refuse(404);

  const context = await getAuthContext();
  if (!context) return refuse(401);

  // Opening the address by hand in a tab (to save it) is not what the viewer does: it asks for an image or an object.
  if (request.headers.get("sec-fetch-dest") === "document") return refuse(403);

  const deps = documentDeps(context);
  const link = new URL(request.url).searchParams.get("t") ?? "";
  const checked = verifyViewLink(documentLinkKey(), link, id, context.userId, Math.floor(Date.now() / 1000));
  if (!checked.ok) {
    const reason =
      checked.reason === "expired" ? "link_expired" : checked.reason === "mismatch" ? "link_mismatch" : "link_invalid";
    await deps.db.linkRefused({ documentId: id, actorId: context.userId, reason });
    log.warn("document_link_refused", { reason });
    return refuse(403);
  }

  try {
    const opened = await openDocument(deps, {
      documentId: id,
      device: request.headers.get("user-agent")?.slice(0, 200) ?? null,
    });
    const body = new Blob([opened.bytes as BlobPart], { type: opened.contentType });
    return new NextResponse(body, {
      status: 200,
      headers: {
        ...PRIVATE_HEADERS,
        "Content-Type": opened.contentType,
        "Content-Length": String(opened.bytes.length),
        "Content-Disposition": "inline",
        // A photo needs nothing from the page; a PDF viewer needs its own plug-in, so no sandbox for it.
        ...(opened.contentType === "image/jpeg" ? { "Content-Security-Policy": "default-src 'none'; sandbox" } : {}),
      },
    });
  } catch (error) {
    const appError = toAppError(error);
    return refuse(appError.status);
  }
}
