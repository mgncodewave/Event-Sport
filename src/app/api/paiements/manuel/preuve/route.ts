import { NextResponse } from "next/server";
import { z } from "zod";
import { PROOF_MAX_BYTES } from "@/features/payments/manual";
import { AppError, toAppError } from "@/lib/errors";
import { log } from "@/lib/log";
import { requireUser } from "@/server/auth/guards";
import { storeProof } from "@/server/payments/manual";

const NO_STORE = { "Cache-Control": "no-store" } as const;

/**
 * E2: the optional screenshot of the operator's SMS (compressed by the phone to 1 MB at most). Multipart, so outside
 * the JSON route helper; same answers. The size is checked before the bytes are read in full.
 */
export async function POST(request: Request) {
  try {
    const context = await requireUser();
    const length = Number(request.headers.get("content-length") ?? "0");
    if (length > PROOF_MAX_BYTES + 4096)
      return NextResponse.json({ ok: false, code: "TROP_LOURD" }, { headers: NO_STORE });
    const form = await request.formData().catch(() => null);
    const paymentId = form?.get("paymentId");
    const file = form?.get("file");
    if (typeof paymentId !== "string" || !z.uuid().safeParse(paymentId).success || !(file instanceof Blob)) {
      throw new AppError("VALIDATION");
    }
    const result = await storeProof(context.supabase, {
      userId: context.userId,
      paymentId,
      bytes: new Uint8Array(await file.arrayBuffer()),
    });
    return NextResponse.json(result.ok ? { ok: true, code: "OK" } : result, { headers: NO_STORE });
  } catch (error) {
    const appError = toAppError(error);
    if (appError.status >= 500) log.error("route_failed", { route: "payments_manual_proof", code: appError.code });
    return NextResponse.json(appError.toBody(), { status: appError.status, headers: NO_STORE });
  }
}
